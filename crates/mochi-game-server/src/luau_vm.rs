// Sandboxed compiled Luau VM (Roblox Luau 0.663 via mlua) embedded inside each
// 60 Hz authoritative room with 8 MB memory cap and instruction interrupt budget.

use crate::luau_bindings::register_globals;
use crate::protocol::now_ms;
use crate::world::AuthoritativeRoom;
use mlua::{Function, Lua, LuaSerdeExt, RegistryKey, Value as LuaValue, VmState};
use serde_json::{json, Value as JsonValue};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

const MAX_VM_MEMORY_BYTES: usize = 8 * 1024 * 1024;
const DEFAULT_INTERRUPT_BUDGET: u32 = 25_000;
pub(crate) const MAX_LOGS: usize = 64;

#[derive(Clone, Debug)]
pub enum VmCommand {
    SpawnPart {
        id: String,
        pos: [f32; 3],
        scale: [f32; 3],
        anchored: bool,
        color: String,
    },
    DestroyPart {
        id: String,
    },
    ApplyImpulse {
        id: String,
        impulse: [f32; 3],
    },
    TeleportPlayer {
        player_id: String,
        pos: [f32; 3],
    },
    FireAllClients {
        event_name: String,
        data: JsonValue,
    },
    FireClient {
        player_id: String,
        event_name: String,
        data: JsonValue,
    },
}

#[derive(Clone, Debug, Default)]
pub struct VmSnapshot {
    pub colliders: Vec<(String, [f32; 3], [f32; 3])>,
    pub body_count: usize,
    pub players: HashMap<String, ([f32; 3], String)>,
}

#[derive(Default)]
pub(crate) struct VmShared {
    pub snapshot: VmSnapshot,
    pub commands: Vec<VmCommand>,
    pub logs: Vec<String>,
}

#[derive(Default)]
pub(crate) struct HandlerBuckets {
    pub player_added: Vec<RegistryKey>,
    pub player_removing: Vec<RegistryKey>,
    pub heartbeat: Vec<RegistryKey>,
    pub client_events: HashMap<String, Vec<RegistryKey>>,
}

pub struct RoomLuauVm {
    lua: Lua,
    shared: Arc<Mutex<VmShared>>,
    handlers: Arc<Mutex<HandlerBuckets>>,
    budget: Arc<AtomicU32>,
    scripts_loaded: usize,
}

impl RoomLuauVm {
    pub fn new() -> Result<Self, String> {
        let lua = Lua::new();
        let _ = lua.set_memory_limit(MAX_VM_MEMORY_BYTES);
        let shared = Arc::new(Mutex::new(VmShared::default()));
        let handlers = Arc::new(Mutex::new(HandlerBuckets::default()));
        let budget = Arc::new(AtomicU32::new(DEFAULT_INTERRUPT_BUDGET));

        let b_clone = Arc::clone(&budget);
        lua.set_interrupt(move |_| {
            let prev = b_clone.fetch_sub(1, Ordering::Relaxed);
            if prev <= 1 {
                return Err(mlua::Error::RuntimeError("Luau execution budget exceeded".into()));
            }
            Ok(VmState::Continue)
        });

        register_globals(&lua, &shared, &handlers).map_err(|e| e.to_string())?;
        lua.sandbox(true).map_err(|e| e.to_string())?;

        Ok(Self { lua, shared, handlers, budget, scripts_loaded: 0 })
    }

    pub fn scripts_loaded(&self) -> usize {
        self.scripts_loaded
    }

    #[allow(dead_code)]
    pub fn logs(&self) -> Vec<String> {
        self.shared.lock().expect("vm shared").logs.clone()
    }

    fn prepare_call(&self, snap: VmSnapshot) {
        self.budget.store(DEFAULT_INTERRUPT_BUDGET, Ordering::Relaxed);
        let mut s = self.shared.lock().expect("vm shared");
        s.snapshot = snap;
        s.commands.clear();
    }

    fn drain_commands(&self) -> Vec<VmCommand> {
        let mut s = self.shared.lock().expect("vm shared");
        std::mem::take(&mut s.commands)
    }

    pub fn load_script(&mut self, name: &str, source: &str, snap: VmSnapshot) -> Result<Vec<VmCommand>, String> {
        if source.trim().is_empty() {
            return Ok(Vec::new());
        }
        self.prepare_call(snap);
        let res = self.lua.load(source).set_name(name).exec();
        let cmds = self.drain_commands();
        match res {
            Ok(()) => {
                self.scripts_loaded += 1;
                Ok(cmds)
            }
            Err(err) => {
                self.push_log(format!("[Luau Error:{name}] {err}"));
                Err(err.to_string())
            }
        }
    }

    pub fn on_player_added(&mut self, player_id: &str, username: &str, snap: VmSnapshot) -> Vec<VmCommand> {
        self.prepare_call(snap);
        let count = self.handlers.lock().expect("handlers").player_added.len();
        for idx in 0..count {
            let key_fn: Option<Function> = {
                let h = self.handlers.lock().expect("handlers");
                h.player_added.get(idx).and_then(|k| self.lua.registry_value(k).ok())
            };
            if let Some(f) = key_fn {
                if let Err(e) = f.call::<()>((player_id.to_string(), username.to_string())) {
                    self.push_log(format!("[Luau OnPlayerAdded] {e}"));
                }
            }
        }
        self.drain_commands()
    }

    pub fn on_player_removing(&mut self, player_id: &str, snap: VmSnapshot) -> Vec<VmCommand> {
        self.prepare_call(snap);
        let count = self.handlers.lock().expect("handlers").player_removing.len();
        for idx in 0..count {
            let key_fn: Option<Function> = {
                let h = self.handlers.lock().expect("handlers");
                h.player_removing.get(idx).and_then(|k| self.lua.registry_value(k).ok())
            };
            if let Some(f) = key_fn {
                if let Err(e) = f.call::<()>(player_id.to_string()) {
                    self.push_log(format!("[Luau OnPlayerRemoving] {e}"));
                }
            }
        }
        self.drain_commands()
    }

    pub fn on_client_event(
        &mut self,
        player_id: &str,
        event_name: &str,
        data: &JsonValue,
        snap: VmSnapshot,
    ) -> Vec<VmCommand> {
        self.prepare_call(snap);
        let count = self
            .handlers
            .lock()
            .expect("handlers")
            .client_events
            .get(event_name)
            .map_or(0, |v| v.len());
        let lua_payload = self.lua.to_value(data).unwrap_or(LuaValue::Nil);
        for idx in 0..count {
            let key_fn: Option<Function> = {
                let h = self.handlers.lock().expect("handlers");
                h.client_events
                    .get(event_name)
                    .and_then(|v| v.get(idx))
                    .and_then(|k| self.lua.registry_value(k).ok())
            };
            if let Some(f) = key_fn {
                if let Err(e) = f.call::<()>((player_id.to_string(), lua_payload.clone())) {
                    self.push_log(format!("[Luau OnClientEvent:{event_name}] {e}"));
                }
            }
        }
        self.drain_commands()
    }

    pub fn on_heartbeat(&mut self, dt: f32, tick: u64, snap: VmSnapshot) -> Vec<VmCommand> {
        let count = self.handlers.lock().expect("handlers").heartbeat.len();
        if count == 0 {
            return Vec::new();
        }
        self.prepare_call(snap);
        for idx in 0..count {
            let key_fn: Option<Function> = {
                let h = self.handlers.lock().expect("handlers");
                h.heartbeat.get(idx).and_then(|k| self.lua.registry_value(k).ok())
            };
            if let Some(f) = key_fn {
                if let Err(e) = f.call::<()>((dt, tick)) {
                    self.push_log(format!("[Luau Heartbeat] {e}"));
                }
            }
        }
        self.drain_commands()
    }

    fn push_log(&self, line: String) {
        let mut s = self.shared.lock().expect("vm shared");
        if s.logs.len() >= MAX_LOGS {
            s.logs.remove(0);
        }
        s.logs.push(line);
    }
}

pub fn apply_vm_commands(room: &mut AuthoritativeRoom, cmds: Vec<VmCommand>) {
    for cmd in cmds {
        match cmd {
            VmCommand::SpawnPart { id, pos, scale, anchored, color } => {
                let half = [
                    scale[0].abs().max(0.1) * 0.5,
                    scale[1].abs().max(0.1) * 0.5,
                    scale[2].abs().max(0.1) * 0.5,
                ];
                if anchored {
                    room.add_box(
                        id.clone(),
                        [pos[0] - half[0], pos[1] - half[1], pos[2] - half[2]],
                        [pos[0] + half[0], pos[1] + half[1], pos[2] + half[2]],
                    );
                } else {
                    room.bodies.spawn(id.clone(), pos, half, 1.0);
                }
                let ev = json!({
                    "type": "world_op", "senderId": "server", "timestamp": now_ms(),
                    "data": { "kind": "spawn", "object": { "id": id, "type": "block", "anchored": anchored, "color": color, "position": { "x": pos[0], "y": pos[1], "z": pos[2] }, "scale": { "x": scale[0], "y": scale[1], "z": scale[2] } } }
                });
                room.pending_vm_events.push(ev.to_string());
            }
            VmCommand::DestroyPart { id } => {
                room.remove_box(&id);
                room.bodies.remove(&id);
                let ev = json!({ "type": "world_op", "senderId": "server", "timestamp": now_ms(), "data": { "kind": "destroy", "id": id } });
                room.pending_vm_events.push(ev.to_string());
            }
            VmCommand::ApplyImpulse { id, impulse } => {
                room.bodies.apply_impulse(&id, impulse);
            }
            VmCommand::TeleportPlayer { player_id, pos } => {
                if let Some(p) = room.players.get_mut(&player_id) {
                    p.pos = pos;
                    p.vel = [0.0; 3];
                    p.pending_target = None;
                    let ev = json!({
                        "type": "player_state", "senderId": "server", "timestamp": now_ms(),
                        "data": { "id": p.id, "username": p.username, "x": pos[0], "y": pos[1], "z": pos[2], "rotation": p.rotation, "corrected": "teleport" }
                    });
                    room.pending_vm_events.push(ev.to_string());
                }
            }
            VmCommand::FireAllClients { event_name, data } => {
                let ev = json!({ "type": "script_rpc", "senderId": "server", "timestamp": now_ms(), "data": { "eventName": event_name, "data": data } });
                room.pending_vm_events.push(ev.to_string());
            }
            VmCommand::FireClient { player_id, event_name, data } => {
                let ev = json!({ "type": "script_rpc", "senderId": "server", "timestamp": now_ms(), "data": { "targetPlayerId": player_id, "eventName": event_name, "data": data } });
                room.pending_vm_events.push(ev.to_string());
            }
        }
    }
}
