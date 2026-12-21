// Mochi Dedicated 60 Hz Authoritative Game Server binary.
// Runs deterministic mochi-kernel physics ticks at 60 Hz and exposes lightweight
// HTTP health & room telemetry endpoints for regional fleet orchestration.

mod world;

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use world::{AuthoritativeRoom, FIXED_TICK_HZ};

struct ServerState {
    region: String,
    started_at: Instant,
    rooms: Vec<AuthoritativeRoom>,
}

fn handle_http(mut stream: TcpStream, state: &Arc<Mutex<ServerState>>) {
    let mut buf = [0u8; 1024];
    let n = stream.read(&mut buf).unwrap_or(0);
    let req = String::from_utf8_lossy(&buf[..n]);
    let path = req.split_whitespace().nth(1).unwrap_or("/");

    let (status, body) = {
        let guard = state.lock().expect("server state lock");
        let total_players: usize = guard.rooms.iter().map(|r| r.players.len()).sum();
        let total_ticks: u64 = guard.rooms.iter().map(|r| r.tick).sum();
        match path {
            "/health" | "/" => (
                "200 OK",
                format!(
                    "{{\"status\":\"ok\",\"engine\":\"mochi-game-server\",\"tickRate\":{},\"authority\":\"rust-kernel-60hz\",\"region\":\"{}\",\"uptimeSec\":{},\"rooms\":{},\"players\":{},\"ticks\":{}}}",
                    FIXED_TICK_HZ,
                    guard.region,
                    guard.started_at.elapsed().as_secs(),
                    guard.rooms.len(),
                    total_players,
                    total_ticks
                ),
            ),
            "/rooms" => {
                let items: Vec<String> = guard
                    .rooms
                    .iter()
                    .map(|r| {
                        let pids: Vec<String> = r.players.values().map(|p| format!("\"{}\"", p.id)).collect();
                        format!("{{\"roomId\":\"{}\",\"tick\":{},\"players\":[{}]}}", r.room_id, r.tick, pids.join(","))
                    })
                    .collect();
                ("200 OK", format!("{{\"rooms\":[{}]}}", items.join(",")))
            }
            _ => ("404 Not Found", "{\"error\":\"Not Found\"}".to_string()),
        }
    };

    let response = format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        body.len(),
        body
    );
    let _ = stream.write_all(response.as_bytes());
}

fn main() {
    let bind_addr = std::env::var("MOCHI_SERVER_BIND").unwrap_or_else(|_| "0.0.0.0:7777".to_string());
    let region = std::env::var("MOCHI_SERVER_REGION").unwrap_or_else(|_| "sg".to_string());

    let state = Arc::new(Mutex::new(ServerState {
        region: region.clone(),
        started_at: Instant::now(),
        rooms: vec![AuthoritativeRoom::new("lobby#0")],
    }));

    // Fixed 60 Hz physics & reconciliation simulation thread
    let sim_state = Arc::clone(&state);
    thread::spawn(move || {
        let frame = Duration::from_secs_f64(1.0 / f64::from(FIXED_TICK_HZ));
        loop {
            let t0 = Instant::now();
            if let Ok(mut guard) = sim_state.lock() {
                for room in &mut guard.rooms {
                    room.step_tick();
                }
            }
            if let Some(remaining) = frame.checked_sub(t0.elapsed()) {
                thread::sleep(remaining);
            }
        }
    });

    let listener = TcpListener::bind(&bind_addr).expect("failed to bind dedicated server address");
    println!("[mochi-game-server] 60 Hz Rust authoritative server listening on {bind_addr} (region={region})");
    for stream in listener.incoming().flatten() {
        let cloned = Arc::clone(&state);
        thread::spawn(move || handle_http(stream, &cloned));
    }
}

#[cfg(test)]
mod tests {
    use super::world::AuthoritativeRoom;

    #[test]
    fn blocks_noclip_through_solid_wall_at_60hz() {
        let mut room = AuthoritativeRoom::new("arena#0");
        // Solid wall across x in [4.5, 5.5], y in [0, 6], z in [-5, 5]
        room.add_box("wall_center", [4.5, 0.0, -5.0], [5.5, 6.0, 5.0]);
        room.join_player("p1", [2.0, 0.0, 0.0]);

        // Attempt to walk straight through the wall to x = 8.0 in 500ms
        room.submit_move("p1", [8.0, 0.0, 0.0], 500.0);
        room.step_tick();

        let p = &room.players["p1"];
        assert!(p.pos[0] < 4.5, "player must be stopped before the wall, got x={}", p.pos[0]);
        assert_eq!(p.violations, 1);
    }

    #[test]
    fn authoritative_raycast_hits_nearest_wall_with_exact_normal() {
        let mut room = AuthoritativeRoom::new("fps#0");
        room.add_box("cover_near", [5.0, 0.0, -2.0], [6.0, 4.0, 2.0]);
        room.add_box("cover_far", [12.0, 0.0, -2.0], [13.0, 4.0, 2.0]);

        let hit = room.raycast([0.0, 2.0, 0.0], [1.0, 0.0, 0.0], 100.0).expect("should hit near wall");
        assert_eq!(hit.object_id, "cover_near");
        assert!((hit.distance - 5.0).abs() < 1e-3);
        assert!((hit.normal[0] + 1.0).abs() < 1e-3);
    }

    #[test]
    fn rejects_teleport_cheater_via_kernel_batch_reconciler() {
        let mut room = AuthoritativeRoom::new("obby#0");
        room.join_player("cheater", [0.0, 0.0, 0.0]);
        room.submit_move("cheater", [90.0, 0.0, 0.0], 50.0);
        room.step_tick();

        let p = &room.players["cheater"];
        assert!((p.pos[0] - 0.0).abs() < 1e-3);
        assert_eq!(p.violations, 1);
    }
}
