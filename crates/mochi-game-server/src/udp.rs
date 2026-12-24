// Low-latency UDP binary state relay (unreliable datagram channel) for
// native/desktop/mobile clients. Eliminates TCP Head-of-Line blocking on
// high-frequency 60 Hz movement updates.

use crate::protocol::{decode_player_state_frame, encode_player_state_frame};
use crate::world::{AuthoritativeRoom, FIXED_DT_SEC};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tokio::net::UdpSocket;

pub async fn run_udp_relay(
    socket: Arc<UdpSocket>,
    rooms: Arc<Mutex<HashMap<String, AuthoritativeRoom>>>,
) {
    let mut peers: HashMap<String, SocketAddr> = HashMap::new();
    let mut buf = [0u8; 512];

    while let Ok((len, addr)) = socket.recv_from(&mut buf).await {
        let Some((player_id, _client_tick, pos, rot)) = decode_player_state_frame(&buf[..len]) else {
            continue;
        };
        peers.insert(player_id.clone(), addr);

        // Route into the default/active room and reconcile immediately against mochi-kernel
        let (auth_pos, auth_tick) = {
            let mut map = rooms.lock().expect("rooms lock");
            let room = map
                .entry("lobby#0".to_string())
                .or_insert_with(|| AuthoritativeRoom::new("lobby#0"));
            if !room.players.contains_key(&player_id) {
                room.join_player(player_id.clone(), pos);
            }
            room.submit_move(&player_id, pos, FIXED_DT_SEC * 1000.0);
            room.step_tick();
            let final_pos = room.players.get(&player_id).map(|p| p.pos).unwrap_or(pos);
            (final_pos, room.tick as u32)
        };

        let frame = encode_player_state_frame(&player_id, auth_tick, auth_pos, rot);
        for (peer_id, peer_addr) in &peers {
            if peer_id != &player_id || auth_pos != pos {
                let _ = socket.send_to(&frame, peer_addr).await;
            }
        }
    }
}
