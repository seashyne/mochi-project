// Automatic published-game manifest hydrator for mochi-game-server.
// Fetches a game's latest published manifest from api.tonnam.online on first
// room join and populates static OBB/AABB colliders, dynamic 60 Hz rigid bodies,
// and the room's authored SpawnLocation.

use crate::world::AuthoritativeRoom;
use serde_json::Value;
use std::time::Duration;

const NON_COLLIDABLE_TYPES: &[&str] = &[
    "spawn", "coin", "jump", "hazard", "particle", "light", "pointlight", "spotlight",
    "sound", "folder", "script", "localscript", "modulescript", "remoteevent",
    "remotefunction", "bindableevent", "billboardgui", "surfacegui", "proximityprompt",
    "highlight", "constraint", "weld", "hinge", "spring", "rope", "rod",
];

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct ManifestLoadStats {
    pub static_colliders: usize,
    pub dynamic_bodies: usize,
    pub spawns: usize,
    pub scripts: usize,
}

fn f32_at(val: &Value, ptr: &str, fallback: f32) -> f32 {
    val.pointer(ptr)
        .and_then(|v| v.as_f64())
        .map(|n| n as f32)
        .filter(|n| n.is_finite())
        .unwrap_or(fallback)
}

fn rotated_half_extents(hx: f32, hy: f32, hz: f32, rx: f32, ry: f32, rz: f32) -> [f32; 3] {
    let (cx, sx) = (rx.cos(), rx.sin());
    let (cy, sy) = (ry.cos(), ry.sin());
    let (cz, sz) = (rz.cos(), rz.sin());
    let (ae, af, be, bf) = (cx * cz, cx * sz, sx * cz, sx * sz);
    let m = [
        cy * cz, -cy * sz, sy,
        af + be * sy, ae - bf * sy, -sx * cy,
        bf - ae * sy, be + af * sy, cx * cy,
    ];
    [
        m[0].abs() * hx + m[1].abs() * hy + m[2].abs() * hz,
        m[3].abs() * hx + m[4].abs() * hy + m[5].abs() * hz,
        m[6].abs() * hx + m[7].abs() * hy + m[8].abs() * hz,
    ]
}

/// Parses a published manifest JSON string and populates `room` with solid
/// colliders, unanchored dynamic rigid bodies, and spawn coordinates.
pub fn apply_manifest_json(room: &mut AuthoritativeRoom, manifest_json: &str) -> ManifestLoadStats {
    let Ok(root) = serde_json::from_str::<Value>(manifest_json) else {
        return ManifestLoadStats::default();
    };
    let Some(objects) = root.get("objects").and_then(|v| v.as_array()) else {
        return ManifestLoadStats::default();
    };

    let mut stats = ManifestLoadStats::default();
    let mut server_scripts: Vec<(String, String)> = Vec::new();
    for (idx, obj) in objects.iter().enumerate() {
        let obj_type = obj
            .get("type")
            .and_then(|v| v.as_str())
            .unwrap_or("block")
            .to_ascii_lowercase();
        let id = obj
            .get("id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("obj_{idx}"));

        if obj_type == "script" {
            let enabled = obj.get("visible").and_then(|v| v.as_bool()).unwrap_or(true);
            let code = obj
                .get("luaScript")
                .or_else(|| obj.get("source"))
                .or_else(|| obj.get("code"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if enabled && !code.trim().is_empty() {
                let name = obj.get("name").and_then(|v| v.as_str()).unwrap_or(&id);
                server_scripts.push((name.to_string(), code.to_string()));
            }
            continue;
        }

        let px = f32_at(obj, "/position/x", 0.0);
        let py = f32_at(obj, "/position/y", 0.0);
        let pz = f32_at(obj, "/position/z", 0.0);
        let hx = f32_at(obj, "/scale/x", 1.0).abs().max(0.1) * 0.5;
        let hy = f32_at(obj, "/scale/y", 1.0).abs().max(0.1) * 0.5;
        let hz = f32_at(obj, "/scale/z", 1.0).abs().max(0.1) * 0.5;

        if obj_type == "spawn" {
            if stats.spawns == 0 {
                room.spawn_point = [px, py + hy + 1.0, pz];
            }
            stats.spawns += 1;
            continue;
        }

        if NON_COLLIDABLE_TYPES.contains(&obj_type.as_str()) {
            continue;
        }
        if obj.get("canCollide").and_then(|v| v.as_bool()) == Some(false)
            || obj.get("collidable").and_then(|v| v.as_bool()) == Some(false)
        {
            continue;
        }

        let is_dynamic = obj.get("anchored").and_then(|v| v.as_bool()) == Some(false);
        if is_dynamic {
            let mass = obj.get("mass").and_then(|v| v.as_f64()).unwrap_or(1.0) as f32;
            room.bodies.spawn(id, [px, py, pz], [hx, hy, hz], mass);
            stats.dynamic_bodies += 1;
        } else {
            let rx = f32_at(obj, "/rotation/x", 0.0);
            let ry = f32_at(obj, "/rotation/y", 0.0);
            let rz = f32_at(obj, "/rotation/z", 0.0);
            let ext = rotated_half_extents(hx, hy, hz, rx, ry, rz);
            room.add_box(id, [px - ext[0], py - ext[1], pz - ext[2]], [px + ext[0], py + ext[1], pz + ext[2]]);
            stats.static_colliders += 1;
        }
    }

    if stats.spawns == 0 {
        if let Some(sp) = root.get("spawn") {
            let sx = sp.get("x").and_then(|v| v.as_f64()).map(|n| n as f32);
            let sy = sp.get("y").and_then(|v| v.as_f64()).map(|n| n as f32);
            let sz = sp.get("z").and_then(|v| v.as_f64()).map(|n| n as f32);
            if let (Some(x), Some(y), Some(z)) = (sx, sy, sz) {
                room.spawn_point = [x, y, z];
                stats.spawns = 1;
            }
        }
    }
    if let Some(top_script) = root.get("serverScript").and_then(|v| v.as_str()) {
        if !top_script.trim().is_empty() {
            server_scripts.push(("ServerMain".to_string(), top_script.to_string()));
        }
    }
    for (name, source) in server_scripts {
        if room.load_luau_script(&name, &source).is_ok() {
            stats.scripts += 1;
        }
    }
    stats
}

/// Fetches the latest published manifest JSON for `game_id_or_slug` from the control plane.
pub async fn fetch_published_manifest(api_base: &str, game_id_or_slug: &str) -> Option<String> {
    let clean = game_id_or_slug.trim();
    if clean.is_empty() || clean == "lobby" || clean == "lobby_default" {
        return None;
    }
    let url = format!("{}/api/v1/games/{}", api_base.trim_end_matches('/'), clean);
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
        .ok()?;
    let resp = client.get(&url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let body = resp.json::<Value>().await.ok()?;
    let versions = body.get("versions").and_then(|v| v.as_array())?;
    let latest = versions.first()?;
    latest
        .get("manifestJson")
        .or_else(|| latest.get("manifest_json"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
}
