// Authoritative 60 Hz server room simulation powered directly by mochi-kernel.
// Runs deterministic character collision resolution, movement batch reconciliation,
// 60 Hz rigid-body physics stepping, and server-side raycasting.

use crate::luau_vm::{apply_vm_commands, RoomLuauVm, VmSnapshot};
use crate::protocol::BodyDeltaEntry;
use crate::rigidbody::RigidBodyPool;
use mochi_kernel::physics_primitives::resolve_character_box_collision;
use mochi_kernel::physics_raycast::ray_intersect_aabb_normal;
use mochi_kernel::replication::reconcile_movement_batch;
use serde_json::Value as JsonValue;
use std::collections::HashMap;

pub const FIXED_TICK_HZ: u32 = 60;
pub const FIXED_DT_SEC: f32 = 1.0 / (FIXED_TICK_HZ as f32);
pub const PLAYER_RADIUS: f32 = 0.42;
pub const PLAYER_HALF_HEIGHT: f32 = 0.90;

#[derive(Clone, Debug)]
pub struct SolidBox {
    pub id: String,
    pub min: [f32; 3],
    pub max: [f32; 3],
}

#[derive(Clone, Debug)]
pub struct PlayerBody {
    pub id: String,
    pub username: String,
    pub pos: [f32; 3],
    pub vel: [f32; 3],
    pub rotation: f32,
    pub pending_target: Option<[f32; 3]>,
    pub pending_dt_ms: f32,
    pub last_move_ms: u64,
    pub violations: u32,
    pub last_corrected: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub struct RayHit {
    pub object_id: String,
    pub distance: f32,
    pub position: [f32; 3],
    pub normal: [f32; 3],
}

pub struct TickOutcome {
    pub accepted_moves: u32,
    pub body_deltas: Vec<BodyDeltaEntry>,
}

pub struct AuthoritativeRoom {
    pub room_id: String,
    pub game_id: Option<String>,
    pub manifest_loaded: bool,
    pub spawn_point: [f32; 3],
    pub tick: u64,
    pub colliders: Vec<SolidBox>,
    pub bodies: RigidBodyPool,
    pub players: HashMap<String, PlayerBody>,
    pub luau_vm: Option<RoomLuauVm>,
    pub pending_vm_events: Vec<String>,
    pub max_speed: f32,
    pub max_vertical_step: f32,
    pub max_teleport: f32,
}

impl AuthoritativeRoom {
    pub fn new(room_id: impl Into<String>) -> Self {
        Self {
            room_id: room_id.into(),
            game_id: None,
            manifest_loaded: false,
            spawn_point: [0.0, 1.0, 0.0],
            tick: 0,
            colliders: Vec::new(),
            bodies: RigidBodyPool::default(),
            players: HashMap::new(),
            luau_vm: RoomLuauVm::new().ok(),
            pending_vm_events: Vec::new(),
            max_speed: 18.0,
            max_vertical_step: 40.0,
            max_teleport: 25.0,
        }
    }

    pub fn add_box(&mut self, id: impl Into<String>, min: [f32; 3], max: [f32; 3]) {
        let key = id.into();
        self.colliders.retain(|c| c.id != key);
        self.colliders.push(SolidBox { id: key, min, max });
    }

    pub fn remove_box(&mut self, id: &str) {
        self.colliders.retain(|c| c.id != id);
    }

    pub fn join_player(&mut self, id: impl Into<String>, spawn: [f32; 3]) {
        let key = id.into();
        let name = format!("Player_{}", &key[..key.len().min(6)]);
        self.join_player_named(key, name, spawn);
    }

    pub fn scripts_loaded(&self) -> usize {
        self.luau_vm.as_ref().map_or(0, |vm| vm.scripts_loaded())
    }

    pub fn drain_vm_events(&mut self) -> Vec<String> {
        std::mem::take(&mut self.pending_vm_events)
    }

    fn snapshot_for_vm(&self) -> VmSnapshot {
        VmSnapshot {
            colliders: self.colliders.iter().map(|c| (c.id.clone(), c.min, c.max)).collect(),
            body_count: self.bodies.len(),
            players: self.players.iter().map(|(id, p)| (id.clone(), (p.pos, p.username.clone()))).collect(),
        }
    }

    pub fn load_luau_script(&mut self, name: &str, source: &str) -> Result<(), String> {
        let snap = self.snapshot_for_vm();
        let Some(mut vm) = self.luau_vm.take() else { return Err("Luau VM unavailable".into()) };
        let res = vm.load_script(name, source, snap);
        self.luau_vm = Some(vm);
        match res {
            Ok(cmds) => { apply_vm_commands(self, cmds); Ok(()) }
            Err(e) => Err(e),
        }
    }

    pub fn dispatch_client_rpc(&mut self, player_id: &str, event_name: &str, data: &JsonValue) {
        let snap = self.snapshot_for_vm();
        if let Some(mut vm) = self.luau_vm.take() {
            let cmds = vm.on_client_event(player_id, event_name, data, snap);
            self.luau_vm = Some(vm);
            apply_vm_commands(self, cmds);
        }
    }

    pub fn join_player_named(&mut self, id: impl Into<String>, username: impl Into<String>, spawn: [f32; 3]) {
        let key = id.into();
        let uname = username.into();
        self.players.insert(
            key.clone(),
            PlayerBody {
                id: key.clone(),
                username: uname.clone(),
                pos: spawn,
                vel: [0.0; 3],
                rotation: 0.0,
                pending_target: None,
                pending_dt_ms: FIXED_DT_SEC * 1000.0,
                last_move_ms: 0,
                violations: 0,
                last_corrected: false,
            },
        );
        let snap = self.snapshot_for_vm();
        if let Some(mut vm) = self.luau_vm.take() {
            let cmds = vm.on_player_added(&key, &uname, snap);
            self.luau_vm = Some(vm);
            apply_vm_commands(self, cmds);
        }
    }

    pub fn leave_player(&mut self, id: &str) {
        self.players.remove(id);
        let snap = self.snapshot_for_vm();
        if let Some(mut vm) = self.luau_vm.take() {
            let cmds = vm.on_player_removing(id, snap);
            self.luau_vm = Some(vm);
            apply_vm_commands(self, cmds);
        }
    }

    pub fn submit_move(&mut self, player_id: &str, reported: [f32; 3], elapsed_ms: f32) {
        if let Some(body) = self.players.get_mut(player_id) {
            body.pending_target = Some(reported);
            body.pending_dt_ms = elapsed_ms.max(FIXED_DT_SEC * 1000.0);
        }
    }

    /// Runs one authoritative 60 Hz physics + anti-cheat + rigid-body tick.
    pub fn step_tick(&mut self) -> TickOutcome {
        self.tick += 1;
        let body_deltas = self.bodies.step(FIXED_DT_SEC, &self.colliders);
        if self.luau_vm.is_some() {
            let snap = self.snapshot_for_vm();
            if let Some(mut vm) = self.luau_vm.take() {
                let cmds = vm.on_heartbeat(FIXED_DT_SEC, self.tick, snap);
                self.luau_vm = Some(vm);
                apply_vm_commands(self, cmds);
            }
        }

        let ids: Vec<String> = self
            .players
            .iter()
            .filter(|(_, p)| p.pending_target.is_some())
            .map(|(k, _)| k.clone())
            .collect();
        if ids.is_empty() {
            return TickOutcome { accepted_moves: 0, body_deltas };
        }

        let count = ids.len();
        let mut prev_buf = Vec::with_capacity(count * 3);
        let mut rep_buf = Vec::with_capacity(count * 3);
        let mut dt_buf = Vec::with_capacity(count);
        for id in &ids {
            let p = &self.players[id];
            prev_buf.extend_from_slice(&p.pos);
            rep_buf.extend_from_slice(&p.pending_target.unwrap_or(p.pos));
            dt_buf.push(p.pending_dt_ms);
        }

        let limits = [self.max_speed, self.max_vertical_step, self.max_teleport, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        let mut out_pos = vec![0.0f32; count * 3];
        let mut out_status = vec![0u8; count];

        let accepted_moves = reconcile_movement_batch(
            prev_buf.as_ptr(),
            rep_buf.as_ptr(),
            dt_buf.as_ptr(),
            count,
            limits.as_ptr(),
            out_pos.as_mut_ptr(),
            out_status.as_mut_ptr(),
        );

        for (i, id) in ids.iter().enumerate() {
            let mut next = [out_pos[i * 3], out_pos[i * 3 + 1], out_pos[i * 3 + 2]];
            let mut blocked = out_status[i] != 0;

            let prev = self.players[id].pos;
            if let Some(hit) = self.sweep_segment(prev, next) {
                let dx = next[0] - prev[0];
                let dy = next[1] - prev[1];
                let dz = next[2] - prev[2];
                let len = (dx * dx + dy * dy + dz * dz).sqrt().max(1e-5);
                let safe = (hit.distance - 0.05).max(0.0);
                next = [prev[0] + dx / len * safe, prev[1] + dy / len * safe, prev[2] + dz / len * safe];
                blocked = true;
            }

            for col in &self.colliders {
                let mut resolved = next;
                let hit = resolve_character_box_collision(
                    next[0], next[1], next[2],
                    PLAYER_RADIUS, PLAYER_HALF_HEIGHT,
                    col.min[0], col.min[1], col.min[2],
                    col.max[0], col.max[1], col.max[2],
                    resolved.as_mut_ptr(),
                );
                if hit != 0 {
                    next = resolved;
                    blocked = true;
                }
            }

            if let Some(body) = self.players.get_mut(id) {
                let dt_s = (body.pending_dt_ms * 0.001).max(FIXED_DT_SEC);
                body.vel = [
                    (next[0] - body.pos[0]) / dt_s,
                    (next[1] - body.pos[1]) / dt_s,
                    (next[2] - body.pos[2]) / dt_s,
                ];
                body.pos = next;
                body.pending_target = None;
                body.last_corrected = blocked;
                if blocked {
                    body.violations += 1;
                }
            }
        }
        TickOutcome { accepted_moves, body_deltas }
    }

    fn sweep_segment(&self, start: [f32; 3], end: [f32; 3]) -> Option<RayHit> {
        let dx = end[0] - start[0];
        let dy = end[1] - start[1];
        let dz = end[2] - start[2];
        let dist = (dx * dx + dy * dy + dz * dz).sqrt();
        if dist < 1e-4 {
            return None;
        }
        let dir = [dx / dist, dy / dist, dz / dist];
        self.raycast([start[0], start[1] + 0.5, start[2]], dir, dist)
    }

    /// Authoritative server raycast backed directly by mochi-kernel.
    pub fn raycast(&self, origin: [f32; 3], dir: [f32; 3], max_dist: f32) -> Option<RayHit> {
        let len = (dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]).sqrt();
        if len < 1e-6 {
            return None;
        }
        let (dx, dy, dz) = (dir[0] / len, dir[1] / len, dir[2] / len);
        let mut best: Option<RayHit> = None;

        for col in &self.colliders {
            let mut normal = [0.0f32; 3];
            let t = ray_intersect_aabb_normal(
                origin[0], origin[1], origin[2],
                dx, dy, dz,
                col.min[0], col.min[1], col.min[2],
                col.max[0], col.max[1], col.max[2],
                max_dist,
                normal.as_mut_ptr(),
            );
            if t >= 0.0 && best.as_ref().map_or(true, |b| t < b.distance) {
                best = Some(RayHit {
                    object_id: col.id.clone(),
                    distance: t,
                    position: [origin[0] + dx * t, origin[1] + dy * t, origin[2] + dz * t],
                    normal,
                });
            }
        }
        best
    }
}
