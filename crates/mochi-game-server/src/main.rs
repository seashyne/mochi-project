// Mochi Dedicated 60 Hz Authoritative Rust Game Server.
// Serves real RFC 6455 WebSockets (JSON + binary frames), low-latency UDP
// datagrams, 60 Hz rigid-body physics snapshots, and HTTP /health & /rooms.

mod luau_bindings;
mod luau_vm;
mod manifest;
mod protocol;
mod rigidbody;
mod session;
mod session_events;
mod udp;
mod world;
mod ws;
#[cfg(test)]
mod luau_tests;

use protocol::{encode_rigidbody_delta_frame, now_ms};
use serde_json::json;
use session::{get_or_create_bus, run_ws_session, BusMap, OutboundMsg, RoomMap};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use world::{AuthoritativeRoom, FIXED_TICK_HZ};
use ws::{percent_decode, write_ws_handshake};

fn parse_query_param(query: &str, key: &str) -> Option<String> {
    for pair in query.split('&') {
        let mut it = pair.splitn(2, '=');
        if it.next() == Some(key) {
            if let Some(val) = it.next() {
                if !val.is_empty() {
                    return Some(percent_decode(val));
                }
            }
        }
    }
    None
}

fn extract_room_id(path: &str) -> String {
    let trimmed = path.trim_matches('/');
    let parts: Vec<&str> = trimmed.split('/').collect();
    // Supports /api/v1/rooms/:id/ws AND /rooms/:id
    if parts.len() >= 4 && parts[0] == "api" && parts[2] == "rooms" {
        return percent_decode(parts[3]);
    }
    if parts.len() >= 2 && parts[0] == "rooms" {
        return percent_decode(parts[1]);
    }
    "lobby#0".to_string()
}

async fn handle_tcp(mut stream: TcpStream, region: String, api_base: String, started_at: Instant, rooms: RoomMap, buses: BusMap) {
    let mut buf = [0u8; 4096];
    let Ok(n) = stream.read(&mut buf).await else { return };
    if n == 0 {
        return;
    }
    let req = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req.lines();
    let req_line = lines.next().unwrap_or("");
    let target = req_line.split_whitespace().nth(1).unwrap_or("/");
    let (path, query) = target.split_once('?').unwrap_or((target, ""));

    let mut ws_key: Option<String> = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.eq_ignore_ascii_case("sec-websocket-key") {
                ws_key = Some(v.trim().to_string());
            }
        }
    }

    if let Some(key) = ws_key {
        if write_ws_handshake(&mut stream, &key).await.is_ok() {
            let room_id = extract_room_id(path);
            let game_id = parse_query_param(query, "gameId");
            let player_id = parse_query_param(query, "playerId").unwrap_or_else(|| format!("p_{}", now_ms() % 100_000));
            let username = parse_query_param(query, "username").unwrap_or_else(|| player_id.clone());
            let binary = parse_query_param(query, "binary").as_deref() == Some("1");
            run_ws_session(stream, room_id, game_id, api_base, region, player_id, username, binary, rooms, buses).await;
        }
        return;
    }

    let (status, body) = {
        let guard = rooms.lock().expect("rooms lock");
        let total_players: usize = guard.values().map(|r| r.players.len()).sum();
        let total_bodies: usize = guard.values().map(|r| r.bodies.len()).sum();
        let total_colliders: usize = guard.values().map(|r| r.colliders.len()).sum();
        let total_ticks: u64 = guard.values().map(|r| r.tick).sum();
        match path {
            "/health" | "/" => (
                "200 OK",
                json!({
                    "status": "ok",
                    "engine": "mochi-game-server",
                    "tickRate": FIXED_TICK_HZ,
                    "transports": ["ws", "udp-binary"],
                    "authority": "rust-kernel-60hz",
                    "luauVm": true,
                    "region": region,
                    "uptimeSec": started_at.elapsed().as_secs(),
                    "rooms": guard.len(),
                    "players": total_players,
                    "colliders": total_colliders,
                    "dynamicBodies": total_bodies,
                    "ticks": total_ticks
                })
                .to_string(),
            ),
            "/rooms" => {
                let items: Vec<serde_json::Value> = guard
                    .values()
                    .map(|r| json!({ "roomId": r.room_id, "gameId": r.game_id, "tick": r.tick, "players": r.players.len(), "colliders": r.colliders.len(), "bodies": r.bodies.len(), "scriptsLoaded": r.scripts_loaded() }))
                    .collect();
                ("200 OK", json!({ "rooms": items }).to_string())
            }
            _ => ("404 Not Found", "{\"error\":\"Not Found\"}".to_string()),
        }
    };

    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes()).await;
}

pub fn spawn_60hz_ticker(rooms: RoomMap, buses: BusMap) {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_micros(1_000_000 / u64::from(FIXED_TICK_HZ)));
        loop {
            ticker.tick().await;
            let snapshots: Vec<(String, u32, Vec<protocol::BodyDeltaEntry>, Vec<String>)> = {
                let mut map = rooms.lock().expect("rooms lock");
                let mut out = Vec::new();
                for (id, room) in map.iter_mut() {
                    let res = room.step_tick();
                    let vm_events = room.drain_vm_events();
                    if !res.body_deltas.is_empty() || !vm_events.is_empty() {
                        out.push((id.clone(), room.tick as u32, res.body_deltas, vm_events));
                    }
                }
                out
            };
            for (room_id, tick, deltas, vm_events) in snapshots {
                let tx = get_or_create_bus(&buses, &room_id);
                if !deltas.is_empty() {
                    let bin = encode_rigidbody_delta_frame(tick, &deltas);
                    let _ = tx.send(OutboundMsg::Binary { sender: "server".into(), bytes: bin });
                    let text = json!({
                        "type": "transform_delta", "senderId": "server", "timestamp": now_ms(),
                        "data": { "tick": tick, "entries": deltas, "removed": [] }
                    })
                    .to_string();
                    let _ = tx.send(OutboundMsg::TextNonBinary { exclude: None, text });
                }
                for ev_text in vm_events {
                    let _ = tx.send(OutboundMsg::Text { exclude: None, only: None, text: ev_text });
                }
            }
        }
    });
}

#[tokio::main]
async fn main() {
    let bind_addr = std::env::var("MOCHI_SERVER_BIND").unwrap_or_else(|_| "0.0.0.0:7777".to_string());
    let udp_addr = std::env::var("MOCHI_UDP_BIND").unwrap_or_else(|_| "0.0.0.0:7778".to_string());
    let region = std::env::var("MOCHI_SERVER_REGION").unwrap_or_else(|_| "sin".to_string());
    let api_base = std::env::var("MOCHI_API_URL").unwrap_or_else(|_| "https://api.tonnam.online".to_string());
    let started_at = Instant::now();

    let rooms: RoomMap = Arc::new(Mutex::new(HashMap::from([(
        "lobby#0".to_string(),
        AuthoritativeRoom::new("lobby#0"),
    )])));
    let buses: BusMap = Arc::new(Mutex::new(HashMap::new()));

    spawn_60hz_ticker(Arc::clone(&rooms), Arc::clone(&buses));

    if let Ok(udp_sock) = UdpSocket::bind(&udp_addr).await {
        println!("[mochi-game-server] UDP low-latency channel bound on {udp_addr}");
        tokio::spawn(udp::run_udp_relay(Arc::new(udp_sock), Arc::clone(&rooms)));
    }

    let listener = TcpListener::bind(&bind_addr).await.expect("bind TCP/WS listener");
    println!("[mochi-game-server] 60 Hz Rust server (WS + HTTP) listening on {bind_addr} (region={region})");

    loop {
        if let Ok((stream, _)) = listener.accept().await {
            let (r, b, reg, api) = (Arc::clone(&rooms), Arc::clone(&buses), region.clone(), api_base.clone());
            tokio::spawn(handle_tcp(stream, reg, api, started_at, r, b));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{decode_player_state_frame, encode_player_state_frame};
    use crate::ws::{compute_ws_accept, read_ws_frame, write_ws_frame, WsFrame};

    #[test]
    fn rfc6455_websocket_accept_key_matches_standard_vector() {
        // RFC 6455 Section 1.3 official test vector
        assert_eq!(compute_ws_accept("dGhlIHNhbXBsZSBub25jZQ=="), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
    }

    #[test]
    fn blocks_noclip_and_simulates_60hz_rigidbody_gravity_and_floor_bounce() {
        let mut room = AuthoritativeRoom::new("arena#0");
        room.add_box("floor", [-20.0, -1.0, -20.0], [20.0, 0.0, 20.0]);
        room.add_box("wall", [4.5, 0.0, -5.0], [5.5, 6.0, 5.0]);
        room.join_player("p1", [2.0, 0.0, 0.0]);
        room.bodies.spawn("crate_1", [0.0, 5.0, 0.0], [0.5, 0.5, 0.5], 1.0);

        room.submit_move("p1", [8.0, 0.0, 0.0], 500.0);
        let first = room.step_tick();
        assert!(room.players["p1"].pos[0] < 4.5);
        assert_eq!(room.players["p1"].violations, 1);
        assert_eq!(first.body_deltas.len(), 1);

        // Step 120 ticks (2 seconds at 60 Hz) so the crate falls and rests cleanly on y = 0.5
        for _ in 0..120 {
            room.step_tick();
        }
        let crate_body = room.bodies.get("crate_1").expect("crate exists");
        assert!(crate_body.pos[1] >= 0.45 && crate_body.pos[1] <= 0.65, "crate landed at y={}", crate_body.pos[1]);
    }

    #[tokio::test]
    async fn live_websocket_handshake_and_anti_noclip_over_tcp() {
        let rooms: RoomMap = Arc::new(Mutex::new(HashMap::new()));
        {
            let mut m = rooms.lock().unwrap();
            let mut r = AuthoritativeRoom::new("testroom");
            r.manifest_loaded = true;
            r.add_box("barrier", [4.5, 0.0, -5.0], [5.5, 6.0, 5.0]);
            m.insert("testroom".into(), r);
        }
        let buses: BusMap = Arc::new(Mutex::new(HashMap::new()));
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        let (r_srv, b_srv) = (Arc::clone(&rooms), Arc::clone(&buses));
        tokio::spawn(async move {
            let (sock, _) = listener.accept().await.unwrap();
            handle_tcp(sock, "sin".into(), "http://127.0.0.1:1".into(), Instant::now(), r_srv, b_srv).await;
        });

        let mut client = TcpStream::connect(addr).await.unwrap();
        let req = "GET /api/v1/rooms/testroom/ws?playerId=alice&username=Alice HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n";
        client.write_all(req.as_bytes()).await.unwrap();

        let (read_half, mut write_half) = client.into_split();
        let mut reader = tokio::io::BufReader::new(read_half);
        let mut hdr_str = String::new();
        loop {
            let mut line = String::new();
            tokio::io::AsyncBufReadExt::read_line(&mut reader, &mut line).await.unwrap();
            hdr_str.push_str(&line);
            if line == "\r\n" || line.is_empty() {
                break;
            }
        }
        assert!(hdr_str.contains("101 Switching Protocols"));
        assert!(hdr_str.contains("s3pPLMBiTxaQ9kYGzzhZRbK+xOo="));

        // Server immediately sends room_state
        let frame = read_ws_frame(&mut reader).await.unwrap().expect("room_state frame");
        let WsFrame::Text(txt) = frame else { panic!("expected text frame") };
        assert!(txt.contains("\"type\":\"room_state\""));
        assert!(txt.contains("\"authority\":\"rust-kernel-60hz\""));

        // Send a noclip attempt through barrier at x=5 -> server corrects x < 4.5
        let move_msg = json!({ "type": "player_state", "data": { "x": 8.0, "y": 1.0, "z": 0.0, "rotation": 0.0 } }).to_string();
        write_ws_frame(&mut write_half, 0x1, move_msg.as_bytes()).await.unwrap();

        let mut saw_correction = false;
        for _ in 0..4 {
            if let Ok(Some(WsFrame::Text(reply))) = read_ws_frame(&mut reader).await {
                if reply.contains("\"type\":\"player_state\"") && reply.contains("\"corrected\":\"physics\"") {
                    saw_correction = true;
                    break;
                }
            }
        }
        assert!(saw_correction, "expected server physics noclip correction over live WebSocket");
        let _ = write_ws_frame(&mut write_half, 0x8, &[]).await;
    }

    #[tokio::test]
    async fn live_udp_binary_channel_reconciles_player_frame() {
        let rooms: RoomMap = Arc::new(Mutex::new(HashMap::new()));
        let sock = Arc::new(UdpSocket::bind("127.0.0.1:0").await.unwrap());
        let addr = sock.local_addr().unwrap();
        tokio::spawn(udp::run_udp_relay(Arc::clone(&sock), Arc::clone(&rooms)));

        let client = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        // Send an impossible teleport over UDP -> server clamps & echoes correction
        let init = encode_player_state_frame("bob", 1, [0.0, 1.0, 0.0], 0.0);
        client.send_to(&init, addr).await.unwrap();
        tokio::time::sleep(Duration::from_millis(20)).await;

        let tele = encode_player_state_frame("bob", 2, [95.0, 1.0, 0.0], 1.2);
        client.send_to(&tele, addr).await.unwrap();

        let mut reply = [0u8; 256];
        let (len, _) = tokio::time::timeout(Duration::from_secs(2), client.recv_from(&mut reply)).await.unwrap().unwrap();
        let (pid, _tick, pos, _rot) = decode_player_state_frame(&reply[..len]).expect("valid binary frame");
        assert_eq!(pid, "bob");
        assert!(pos[0] < 5.0, "teleport must be clamped over UDP, got x={}", pos[0]);
    }

    #[test]
    fn hydrates_published_manifest_colliders_dynamic_bodies_and_spawn() {
        let mut room = AuthoritativeRoom::new("room_obby#0");
        let manifest = r#"{
          "objects": [
            { "id": "sp1", "type": "spawn", "position": { "x": 1, "y": 2, "z": 3 }, "scale": { "x": 4, "y": 0.4, "z": 4 } },
            { "id": "wall1", "type": "block", "position": { "x": 5, "y": 2, "z": 0 }, "scale": { "x": 1, "y": 5, "z": 8 }, "canCollide": true },
            { "id": "crate1", "type": "block", "position": { "x": 0, "y": 4, "z": 0 }, "scale": { "x": 1, "y": 1, "z": 1 }, "anchored": false },
            { "id": "coin1", "type": "coin", "position": { "x": 2, "y": 1, "z": 0 }, "scale": { "x": 1, "y": 1, "z": 1 } }
          ]
        }"#;
        let stats = manifest::apply_manifest_json(&mut room, manifest);
        assert_eq!(stats.spawns, 1);
        assert_eq!(stats.static_colliders, 1);
        assert_eq!(stats.dynamic_bodies, 1);
        assert!((room.spawn_point[0] - 1.0).abs() < 1e-3);
    }
}
