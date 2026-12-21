// Wire protocol compatible 1:1 with mochi/src/api/roomBinary.ts and GameRoomDO.
// Frame 1: Compact 40-byte-class player state (x, y, z, rot f32 LE).
// Frame 2: Compact 60 Hz rigid-body delta snapshot for unanchored parts/vehicles.

use serde::{Deserialize, Serialize};

pub const MAGIC: u8 = 0x4D;
pub const VERSION: u8 = 1;
pub const FRAME_PLAYER_STATE: u8 = 1;
pub const FRAME_RIGIDBODY_DELTA: u8 = 2;

#[derive(Debug, Clone, Deserialize)]
pub struct IncomingEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(default)]
    pub data: serde_json::Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct OutgoingEvent<T: Serialize> {
    #[serde(rename = "type")]
    pub event_type: &'static str,
    #[serde(rename = "senderId")]
    pub sender_id: String,
    pub timestamp: u64,
    pub data: T,
}

#[derive(Debug, Clone, Serialize)]
pub struct BodyDeltaEntry {
    pub id: String,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub ry: f32,
}

/// Encodes Frame 1 (byte-for-byte identical to mochi-cloud/src/do/roomBinary.ts).
pub fn encode_player_state_frame(player_id: &str, tick: u32, pos: [f32; 3], rot: f32) -> Vec<u8> {
    let id_bytes = player_id.as_bytes();
    let id_len = id_bytes.len().min(255);
    let mut buf = Vec::with_capacity(9 + id_len + 16);
    buf.push(MAGIC);
    buf.push(VERSION);
    buf.push(FRAME_PLAYER_STATE);
    buf.push(0);
    buf.extend_from_slice(&tick.to_le_bytes());
    buf.push(id_len as u8);
    buf.extend_from_slice(&id_bytes[..id_len]);
    buf.extend_from_slice(&pos[0].to_le_bytes());
    buf.extend_from_slice(&pos[1].to_le_bytes());
    buf.extend_from_slice(&pos[2].to_le_bytes());
    buf.extend_from_slice(&rot.to_le_bytes());
    buf
}

/// Decodes Frame 1 (used by the UDP low-latency channel for direct binary input).
pub fn decode_player_state_frame(buf: &[u8]) -> Option<(String, u32, [f32; 3], f32)> {
    if buf.len() < 9 + 16 || buf[0] != MAGIC || buf[1] != VERSION || buf[2] != FRAME_PLAYER_STATE {
        return None;
    }
    let tick = u32::from_le_bytes([buf[4], buf[5], buf[6], buf[7]]);
    let id_len = buf[8] as usize;
    let off = 9 + id_len;
    if id_len == 0 || buf.len() < off + 16 {
        return None;
    }
    let id = String::from_utf8(buf[9..off].to_vec()).ok()?;
    let x = f32::from_le_bytes([buf[off], buf[off + 1], buf[off + 2], buf[off + 3]]);
    let y = f32::from_le_bytes([buf[off + 4], buf[off + 5], buf[off + 6], buf[off + 7]]);
    let z = f32::from_le_bytes([buf[off + 8], buf[off + 9], buf[off + 10], buf[off + 11]]);
    let rot = f32::from_le_bytes([buf[off + 12], buf[off + 13], buf[off + 14], buf[off + 15]]);
    if !x.is_finite() || !y.is_finite() || !z.is_finite() || !rot.is_finite() {
        return None;
    }
    Some((id, tick, [x, y, z], rot))
}

/// Encodes Frame 2: compact 60 Hz rigid-body delta batch.
pub fn encode_rigidbody_delta_frame(tick: u32, entries: &[BodyDeltaEntry]) -> Vec<u8> {
    let count = entries.len().min(u16::MAX as usize);
    let mut buf = Vec::with_capacity(10 + count * 28);
    buf.push(MAGIC);
    buf.push(VERSION);
    buf.push(FRAME_RIGIDBODY_DELTA);
    buf.push(0);
    buf.extend_from_slice(&tick.to_le_bytes());
    buf.extend_from_slice(&(count as u16).to_le_bytes());
    for entry in entries.iter().take(count) {
        let idb = entry.id.as_bytes();
        let len = idb.len().min(255);
        buf.push(len as u8);
        buf.extend_from_slice(&idb[..len]);
        buf.extend_from_slice(&entry.x.to_le_bytes());
        buf.extend_from_slice(&entry.y.to_le_bytes());
        buf.extend_from_slice(&entry.z.to_le_bytes());
        buf.extend_from_slice(&entry.ry.to_le_bytes());
    }
    buf
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
