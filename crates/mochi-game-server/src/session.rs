// Live WebSocket room session lifecycle for mochi-game-server.
// Speaks the exact Mochi Realtime v1 JSON + compact binary protocol so
// browsers and native apps connect interchangeably with GameRoomDO.

use crate::manifest::{apply_manifest_json, fetch_published_manifest};
use crate::protocol::{decode_player_state_frame, now_ms, IncomingEvent, OutgoingEvent};
use crate::session_events::handle_client_event;
use crate::world::AuthoritativeRoom;
use crate::ws::{read_ws_frame, write_ws_binary, write_ws_text, WsFrame};
use serde_json::json;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tokio::net::TcpStream;
use tokio::sync::broadcast;

#[derive(Clone, Debug)]
pub enum OutboundMsg {
    Text { exclude: Option<String>, only: Option<String>, text: String },
    TextNonBinary { exclude: Option<String>, text: String },
    Binary { sender: String, bytes: Vec<u8> },
}

pub type RoomMap = Arc<Mutex<HashMap<String, AuthoritativeRoom>>>;
pub type BusMap = Arc<Mutex<HashMap<String, broadcast::Sender<OutboundMsg>>>>;

pub fn get_or_create_bus(buses: &BusMap, room_id: &str) -> broadcast::Sender<OutboundMsg> {
    let mut map = buses.lock().expect("buses lock");
    map.entry(room_id.to_string()).or_insert_with(|| broadcast::channel(1024).0).clone()
}

pub fn send_text_all(tx: &broadcast::Sender<OutboundMsg>, text: String) {
    let _ = tx.send(OutboundMsg::Text { exclude: None, only: None, text });
}

pub fn send_text_except(tx: &broadcast::Sender<OutboundMsg>, exclude: &str, text: String) {
    let _ = tx.send(OutboundMsg::Text { exclude: Some(exclude.into()), only: None, text });
}

pub fn send_text_only(tx: &broadcast::Sender<OutboundMsg>, target: &str, text: String) {
    let _ = tx.send(OutboundMsg::Text { exclude: None, only: Some(target.into()), text });
}

pub fn flush_room_vm_events(rooms: &RoomMap, room_id: &str, tx: &broadcast::Sender<OutboundMsg>) {
    let events = {
        let mut map = rooms.lock().expect("rooms lock");
        map.get_mut(room_id).map(|r| r.drain_vm_events()).unwrap_or_default()
    };
    for text in events {
        send_text_all(tx, text);
    }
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
    let lookup_id = game_id.clone().filter(|s| !s.is_empty()).or_else(|| {
        room_id.split('#').next().unwrap_or("").strip_prefix("room_").map(|s| s.to_string())
    });
    let needs_manifest = {
        let mut map = rooms.lock().expect("rooms lock");
        let room = map.entry(room_id.clone()).or_insert_with(|| AuthoritativeRoom::new(room_id.clone()));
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
        let room = map.entry(room_id.clone()).or_insert_with(|| AuthoritativeRoom::new(room_id.clone()));
        let spawn = room.spawn_point;
        room.join_player_named(player_id.clone(), username.clone(), spawn);
        let shard_num: u32 = room_id.rsplit_once('#').and_then(|(_, s)| s.parse::<u32>().ok()).unwrap_or(0);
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
        (serde_json::to_string(&state_ev).unwrap_or_default(), serde_json::to_string(&join_ev).unwrap_or_default())
    };

    let (mut reader, mut writer) = stream.into_split();
    if write_ws_text(&mut writer, &room_state_json).await.is_err() {
        return;
    }
    send_text_except(&tx, &player_id, join_json);
    flush_room_vm_events(&rooms, &room_id, &tx);

    let writer_pid = player_id.clone();
    let writer_task = tokio::spawn(async move {
        loop {
            let msg = match rx.recv().await {
                Ok(m) => m,
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => break,
            };
            let res = match msg {
                OutboundMsg::Text { exclude, only, text } => {
                    let allow = only.as_deref().map_or(true, |t| t == writer_pid)
                        && exclude.as_deref().map_or(true, |ex| ex != writer_pid);
                    if allow { write_ws_text(&mut writer, &text).await } else { Ok(()) }
                }
                OutboundMsg::TextNonBinary { exclude, text } => {
                    if !binary && exclude.as_deref().map_or(true, |ex| ex != writer_pid) {
                        write_ws_text(&mut writer, &text).await
                    } else {
                        Ok(())
                    }
                }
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
                send_text_only(
                    &tx,
                    &player_id,
                    json!({ "type": "pong", "senderId": "server", "timestamp": now_ms(), "len": payload.len() }).to_string(),
                );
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
            WsFrame::Pong(payload) => { let _ = payload.len(); }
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
    send_text_except(&tx, &player_id, serde_json::to_string(&left).unwrap_or_default());
    flush_room_vm_events(&rooms, &room_id, &tx);
}
