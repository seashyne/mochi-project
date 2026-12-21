// Live WebSocket room session handler for mochi-game-server.
// Speaks the exact Mochi Realtime v1 JSON + compact binary protocol so
// browsers and native apps connect interchangeably with GameRoomDO.

use crate::manifest::{apply_manifest_json, fetch_published_manifest};
use crate::protocol::{
    decode_player_state_frame, encode_player_state_frame, now_ms, IncomingEvent, OutgoingEvent,
};
use crate::world::AuthoritativeRoom;
use crate::ws::{read_ws_frame, write_ws_binary, write_ws_text, WsFrame};
use serde_json::json;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tokio::net::TcpStream;
use tokio::sync::broadcast;

#[derive(Clone, Debug)]
pub enum OutboundMsg {
    Text(String),
    Binary { sender: String, bytes: Vec<u8> },
}

pub type RoomMap = Arc<Mutex<HashMap<String, AuthoritativeRoom>>>;
pub type BusMap = Arc<Mutex<HashMap<String, broadcast::Sender<OutboundMsg>>>>;

pub fn get_or_create_bus(buses: &BusMap, room_id: &str) -> broadcast::Sender<OutboundMsg> {
    let mut map = buses.lock().expect("buses lock");
    map.entry(room_id.to_string())
        .or_insert_with(|| broadcast::channel(256).0)
        .clone()
}

pub async fn run_ws_session(
    stream: TcpStream,
    room_id: String,
    game_id: Option<String>,
    api_base: String,
    region: String,
    player_id: String,
    username: String,
    binary: bool,
    rooms: RoomMap,
    buses: BusMap,
) {
    let tx = get_or_create_bus(&buses, &room_id);
    let mut rx = tx.subscribe();

    // Hydrate published map colliders + dynamic bodies once per room from control plane
    let lookup_id = game_id
        .clone()
        .filter(|s| !s.is_empty())
        .or_else(|| {
            let base = room_id.split('#').next().unwrap_or("");
            base.strip_prefix("room_").map(|s| s.to_string())
        });
    let needs_manifest = {
        let mut map = rooms.lock().expect("rooms lock");
        let room = map
            .entry(room_id.clone())
            .or_insert_with(|| AuthoritativeRoom::new(room_id.clone()));
        if room.manifest_loaded {
            false
        } else {
            room.manifest_loaded = true;
            room.game_id = lookup_id.clone();
            true
        }
    };
    if needs_manifest {
        if let Some(target_id) = lookup_id.as_deref() {
            if let Some(manifest_json) = fetch_published_manifest(&api_base, target_id).await {
                let mut map = rooms.lock().expect("rooms lock");
                if let Some(room) = map.get_mut(&room_id) {
                    apply_manifest_json(room, &manifest_json);
                }
            }
        }
    }

    let (room_state_json, join_json) = {
        let mut map = rooms.lock().expect("rooms lock");
        let room = map
            .entry(room_id.clone())
            .or_insert_with(|| AuthoritativeRoom::new(room_id.clone()));
        let spawn = room.spawn_point;
        room.join_player_named(player_id.clone(), username.clone(), spawn);
        let shard_num: u32 = room_id
            .rsplit_once('#')
            .and_then(|(_, s)| s.parse::<u32>().ok())
            .unwrap_or(0);
        let players_json: Vec<serde_json::Value> = room
            .players
            .values()
            .map(|p| json!({ "id": p.id, "username": p.username, "x": p.pos[0], "y": p.pos[1], "z": p.pos[2], "rotation": p.rotation, "joinedAt": now_ms() }))
            .collect();
        let state_ev = OutgoingEvent {
            event_type: "room_state",
            sender_id: "server".into(),
            timestamp: now_ms(),
            data: json!({
                "playerId": player_id,
                "players": players_json,
                "tick": room.tick,
                "shard": shard_num,
                "colliders": room.colliders.len(),
                "dynamicBodies": room.bodies.len(),
                "luauVm": room.luau_vm.is_some(),
                "scriptsLoaded": room.scripts_loaded(),
                "authority": "rust-kernel-60hz",
                "tickRate": 60,
                "region": region
            }),
        };
        let join_ev = OutgoingEvent {
            event_type: "player_joined",
            sender_id: player_id.clone(),
            timestamp: now_ms(),
            data: json!({ "id": player_id, "username": username, "x": spawn[0], "y": spawn[1], "z": spawn[2], "rotation": 0.0, "joinedAt": now_ms() }),
        };
        (
            serde_json::to_string(&state_ev).unwrap_or_default(),
            serde_json::to_string(&join_ev).unwrap_or_default(),
        )
    };

    let (mut reader, mut writer) = stream.into_split();
    if write_ws_text(&mut writer, &room_state_json).await.is_err() {
        return;
    }
    let _ = tx.send(OutboundMsg::Text(join_json));
    flush_room_vm_events(&rooms, &room_id, &tx);

    let writer_pid = player_id.clone();
    let writer_task = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            let res = match msg {
                OutboundMsg::Text(text) => write_ws_text(&mut writer, &text).await,
                OutboundMsg::Binary { sender, bytes } => {
                    if binary && sender != writer_pid {
                        write_ws_binary(&mut writer, &bytes).await
                    } else {
                        Ok(())
                    }
                }
            };
            if res.is_err() {
                break;
            }
        }
    });

    while let Ok(Some(frame)) = read_ws_frame(&mut reader).await {
        match frame {
            WsFrame::Close => break,
            WsFrame::Ping(payload) => {
                let _ = tx.send(OutboundMsg::Text(
                    json!({ "type": "pong", "senderId": "server", "timestamp": now_ms(), "len": payload.len() }).to_string(),
                ));
            }
            WsFrame::Text(raw) => {
                let Ok(ev) = serde_json::from_str::<IncomingEvent>(&raw) else { continue };
                handle_client_event(&ev, &room_id, &player_id, &username, &rooms, &tx);
            }
            WsFrame::Binary(bytes) => {
                if let Some((_pid, _tick, pos, rot)) = decode_player_state_frame(&bytes) {
                    let synth = IncomingEvent {
                        event_type: "player_state".into(),
                        data: json!({ "x": pos[0], "y": pos[1], "z": pos[2], "rotation": rot }),
                    };
                    handle_client_event(&synth, &room_id, &player_id, &username, &rooms, &tx);
                }
            }
            WsFrame::Pong(payload) => {
                let _ = payload.len();
            }
        }
    }

    writer_task.abort();
    {
        let mut map = rooms.lock().expect("rooms lock");
        if let Some(room) = map.get_mut(&room_id) {
            room.leave_player(&player_id);
        }
    }
    let left = OutgoingEvent {
        event_type: "player_left",
        sender_id: player_id.clone(),
        timestamp: now_ms(),
        data: json!({ "playerId": player_id }),
    };
    let _ = tx.send(OutboundMsg::Text(serde_json::to_string(&left).unwrap_or_default()));
    flush_room_vm_events(&rooms, &room_id, &tx);
}

fn flush_room_vm_events(rooms: &RoomMap, room_id: &str, tx: &broadcast::Sender<OutboundMsg>) {
    let events = {
        let mut map = rooms.lock().expect("rooms lock");
        map.get_mut(room_id).map(|r| r.drain_vm_events()).unwrap_or_default()
    };
    for text in events {
        let _ = tx.send(OutboundMsg::Text(text));
    }
}

fn handle_client_event(
    ev: &IncomingEvent,
    room_id: &str,
    player_id: &str,
    username: &str,
    rooms: &RoomMap,
    tx: &broadcast::Sender<OutboundMsg>,
) {
    match ev.event_type.as_str() {
        "ping" => {
            let pong = json!({ "type": "pong", "senderId": "server", "timestamp": now_ms() }).to_string();
            let _ = tx.send(OutboundMsg::Text(pong));
        }
        "chat" => {
            let msg = ev.data.get("message").and_then(|v| v.as_str())
                .or_else(|| ev.data.as_str())
                .unwrap_or("");
            let out = json!({
                "type": "chat", "senderId": player_id, "timestamp": now_ms(),
                "data": { "username": username, "message": &msg[..msg.len().min(300)] }
            });
            let _ = tx.send(OutboundMsg::Text(out.to_string()));
        }
        "player_respawn" => {
            let x = ev.data.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let y = ev.data.get("y").and_then(|v| v.as_f64()).unwrap_or(1.0) as f32;
            let z = ev.data.get("z").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let rot = ev.data.get("rotation").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let mut map = rooms.lock().expect("rooms lock");
            if let Some(p) = map.get_mut(room_id).and_then(|r| r.players.get_mut(player_id)) {
                p.pos = [x, y, z]; p.vel = [0.0; 3]; p.rotation = rot;
                p.pending_target = None; p.last_move_ms = now_ms(); p.last_corrected = false;
            }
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
            let bin = encode_player_state_frame(player_id, tick, pos, rot);
            let _ = tx.send(OutboundMsg::Binary { sender: player_id.into(), bytes: bin });
            let out = json!({
                "type": "player_state",
                "senderId": if corrected { "server" } else { player_id },
                "timestamp": now_ms(),
                "data": {
                    "id": player_id, "username": username,
                    "x": pos[0], "y": pos[1], "z": pos[2], "rotation": rot,
                    "corrected": if corrected { serde_json::Value::String("physics".into()) } else { serde_json::Value::Null }
                }
            });
            let _ = tx.send(OutboundMsg::Text(out.to_string()));
        }
        "player_emote" => {
            let emote_id = ev.data.get("emoteId").and_then(|v| v.as_str()).unwrap_or("");
            if !emote_id.is_empty() && emote_id.len() <= 64 {
                let out = json!({
                    "type": "player_emote", "senderId": player_id, "timestamp": now_ms(),
                    "data": { "playerId": player_id, "emoteId": emote_id }
                });
                let _ = tx.send(OutboundMsg::Text(out.to_string()));
            }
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
                    let dynamic = obj.get("anchored").and_then(|v| v.as_bool()) == Some(false);
                    if dynamic {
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
            let _ = tx.send(OutboundMsg::Text(
                json!({ "type": "world_op", "senderId": player_id, "timestamp": now_ms(), "data": ev.data }).to_string(),
            ));
        }
        _ => {}
    }
}
