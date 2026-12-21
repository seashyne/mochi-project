// Client WebSocket event handlers for mochi-game-server rooms.
// Kept separate from session.rs so connection lifecycle and event dispatch stay modular.

use crate::protocol::{encode_player_state_frame, now_ms, IncomingEvent};
use crate::session::{
    flush_room_vm_events, send_text_all, send_text_except, send_text_only, OutboundMsg, RoomMap,
};
use serde_json::json;
use tokio::sync::broadcast;

pub fn broadcast_peer_state(
    tx: &broadcast::Sender<OutboundMsg>,
    player_id: &str,
    username: &str,
    tick: u32,
    pos: [f32; 3],
    rot: f32,
) {
    let bin = encode_player_state_frame(player_id, tick, pos, rot);
    let _ = tx.send(OutboundMsg::Binary { sender: player_id.into(), bytes: bin });
    let state_json = json!({
        "type": "player_state", "senderId": player_id, "timestamp": now_ms(),
        "data": { "id": player_id, "username": username, "x": pos[0], "y": pos[1], "z": pos[2], "rotation": rot }
    })
    .to_string();
    let _ = tx.send(OutboundMsg::TextNonBinary { exclude: Some(player_id.into()), text: state_json });
}

pub fn handle_client_event(
    ev: &IncomingEvent,
    room_id: &str,
    player_id: &str,
    username: &str,
    rooms: &RoomMap,
    tx: &broadcast::Sender<OutboundMsg>,
) {
    match ev.event_type.as_str() {
        "ping" => {
            send_text_only(tx, player_id, json!({ "type": "pong", "senderId": "server", "timestamp": now_ms() }).to_string());
        }
        "chat" => {
            let msg = ev.data.get("message").and_then(|v| v.as_str()).or_else(|| ev.data.as_str()).unwrap_or("");
            let trimmed: String = msg.chars().take(300).collect();
            let out = json!({
                "type": "chat", "senderId": player_id, "timestamp": now_ms(),
                "data": { "username": username, "message": trimmed }
            });
            send_text_all(tx, out.to_string());
        }
        "player_respawn" => {
            let x = ev.data.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let y = ev.data.get("y").and_then(|v| v.as_f64()).unwrap_or(1.0) as f32;
            let z = ev.data.get("z").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let rot = ev.data.get("rotation").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let tick = {
                let mut map = rooms.lock().expect("rooms lock");
                let Some(room) = map.get_mut(room_id) else { return };
                if let Some(p) = room.players.get_mut(player_id) {
                    p.pos = [x, y, z]; p.vel = [0.0; 3]; p.rotation = rot;
                    p.pending_target = None; p.last_move_ms = now_ms(); p.last_corrected = false;
                }
                room.tick as u32
            };
            broadcast_peer_state(tx, player_id, username, tick, [x, y, z], rot);
        }
        "player_state" => {
            let x = ev.data.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let y = ev.data.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let z = ev.data.get("z").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let rot = ev.data.get("rotation").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let now = now_ms();
            let (pos, tick, corrected) = {
                let mut map = rooms.lock().expect("rooms lock");
                let Some(room) = map.get_mut(room_id) else { return };
                let elapsed_ms = room.players.get_mut(player_id).map(|p| {
                    p.rotation = rot;
                    let dt = if p.last_move_ms == 0 { 50.0 } else { now.saturating_sub(p.last_move_ms).clamp(16, 250) as f32 };
                    p.last_move_ms = now;
                    dt
                }).unwrap_or(50.0);
                room.submit_move(player_id, [x, y, z], elapsed_ms);
                room.step_tick();
                let p = &room.players[player_id];
                (p.pos, room.tick as u32, p.last_corrected)
            };
            broadcast_peer_state(tx, player_id, username, tick, pos, rot);
            if corrected {
                let corr = json!({
                    "type": "player_state", "senderId": "server", "timestamp": now_ms(),
                    "data": { "id": player_id, "username": username, "x": pos[0], "y": pos[1], "z": pos[2], "rotation": rot, "corrected": "physics" }
                });
                send_text_only(tx, player_id, corr.to_string());
            }
        }
        "player_emote" => {
            let emote_id = ev.data.get("emoteId").and_then(|v| v.as_str()).unwrap_or("");
            if !emote_id.is_empty() && emote_id.len() <= 64 {
                let out = json!({
                    "type": "player_emote", "senderId": player_id, "timestamp": now_ms(),
                    "data": { "playerId": player_id, "emoteId": emote_id }
                });
                send_text_except(tx, player_id, out.to_string());
            }
        }
        "leaderstats" => {
            if let Some(stats) = ev.data.get("stats") {
                let out = json!({
                    "type": "leaderstats", "senderId": player_id, "timestamp": now_ms(),
                    "data": { "playerId": player_id, "stats": stats }
                });
                send_text_all(tx, out.to_string());
            }
        }
        "voice_state" => {
            let out = json!({
                "type": "voice_state", "senderId": player_id, "timestamp": now_ms(),
                "data": {
                    "playerId": player_id,
                    "muted": ev.data.get("muted").and_then(|v| v.as_bool()).unwrap_or(false),
                    "speaking": ev.data.get("speaking").and_then(|v| v.as_bool()).unwrap_or(false),
                    "enabled": ev.data.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false)
                }
            });
            send_text_except(tx, player_id, out.to_string());
        }
        "script_rpc" => {
            let event_name = ev.data.get("eventName").and_then(|v| v.as_str()).unwrap_or("");
            if !event_name.is_empty() {
                let payload = ev.data.get("data").cloned().unwrap_or(serde_json::Value::Null);
                let mut map = rooms.lock().expect("rooms lock");
                if let Some(room) = map.get_mut(room_id) {
                    room.dispatch_client_rpc(player_id, event_name, &payload);
                }
                drop(map);
                flush_room_vm_events(rooms, room_id, tx);
            }
        }
        "body_impulse" => {
            let Some(id) = ev.data.get("id").and_then(|v| v.as_str()) else { return };
            let ix = ev.data.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let iy = ev.data.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let iz = ev.data.get("z").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let mut map = rooms.lock().expect("rooms lock");
            if let Some(room) = map.get_mut(room_id) {
                room.bodies.apply_impulse(id, [ix, iy, iz]);
            }
        }
        "world_op" => {
            let kind = ev.data.get("kind").and_then(|v| v.as_str()).unwrap_or("");
            let mut map = rooms.lock().expect("rooms lock");
            let Some(room) = map.get_mut(room_id) else { return };
            if kind == "spawn" {
                if let Some(obj) = ev.data.get("object") {
                    let id = obj.get("id").and_then(|v| v.as_str()).unwrap_or("part").to_string();
                    let px = obj.pointer("/position/x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                    let py = obj.pointer("/position/y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                    let pz = obj.pointer("/position/z").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                    let sx = obj.pointer("/scale/x").and_then(|v| v.as_f64()).unwrap_or(1.0).abs() as f32 * 0.5;
                    let sy = obj.pointer("/scale/y").and_then(|v| v.as_f64()).unwrap_or(1.0).abs() as f32 * 0.5;
                    let sz = obj.pointer("/scale/z").and_then(|v| v.as_f64()).unwrap_or(1.0).abs() as f32 * 0.5;
                    if obj.get("anchored").and_then(|v| v.as_bool()) == Some(false) {
                        room.bodies.spawn(id, [px, py, pz], [sx, sy, sz], 1.0);
                    } else {
                        room.add_box(id, [px - sx, py - sy, pz - sz], [px + sx, py + sy, pz + sz]);
                    }
                }
            } else if kind == "destroy" {
                if let Some(id) = ev.data.get("id").and_then(|v| v.as_str()) {
                    room.remove_box(id);
                    room.bodies.remove(id);
                }
            }
            send_text_except(tx, player_id, json!({ "type": "world_op", "senderId": player_id, "timestamp": now_ms(), "data": ev.data }).to_string());
        }
        _ => {}
    }
}
