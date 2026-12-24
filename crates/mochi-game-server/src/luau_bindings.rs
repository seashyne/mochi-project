// Luau global API bindings (Workspace, Players, Events, RunService, print)
// backed directly by mochi-kernel raycasting and room command queues.

use crate::luau_vm::{HandlerBuckets, VmCommand, VmShared, MAX_LOGS};
use mlua::{Function, Lua, LuaSerdeExt, Table, Value as LuaValue};
use mochi_kernel::physics_raycast::ray_intersect_aabb_normal;
use serde_json::{json, Value as JsonValue};
use std::sync::{Arc, Mutex};

pub(crate) fn register_globals(
    lua: &Lua,
    shared: &Arc<Mutex<VmShared>>,
    handlers: &Arc<Mutex<HandlerBuckets>>,
) -> mlua::Result<()> {
    let g = lua.globals();

    let s_log = Arc::clone(shared);
    g.set(
        "print",
        lua.create_function(move |_, args: mlua::Variadic<LuaValue>| {
            let line = args.iter().map(|v| format!("{v:?}")).collect::<Vec<_>>().join(" ");
            let mut s = s_log.lock().expect("vm shared");
            if s.logs.len() >= MAX_LOGS {
                s.logs.remove(0);
            }
            s.logs.push(line);
            Ok(())
        })?,
    )?;

    register_workspace(lua, &g, shared)?;
    register_players(lua, &g, shared)?;
    register_events(lua, &g, shared, handlers)?;
    register_run_service(lua, &g, handlers)?;
    Ok(())
}

fn register_workspace(lua: &Lua, g: &Table, shared: &Arc<Mutex<VmShared>>) -> mlua::Result<()> {
    let ws = lua.create_table()?;
    let s_ray = Arc::clone(shared);
    ws.set(
        "Raycast",
        lua.create_function(
            move |lua, (_self, ox, oy, oz, dx, dy, dz, max_dist): (Table, f32, f32, f32, f32, f32, f32, Option<f32>)| {
                let len = (dx * dx + dy * dy + dz * dz).sqrt();
                if len < 1e-6 {
                    return Ok(LuaValue::Nil);
                }
                let (nx, ny, nz) = (dx / len, dy / len, dz / len);
                let limit = max_dist.unwrap_or(500.0).clamp(0.01, 5000.0);
                let snap = s_ray.lock().expect("vm shared");
                let mut best: Option<(String, f32, [f32; 3], [f32; 3])> = None;
                for (id, min, max) in &snap.snapshot.colliders {
                    let mut normal = [0.0f32; 3];
                    let t = ray_intersect_aabb_normal(
                        ox, oy, oz, nx, ny, nz, min[0], min[1], min[2], max[0], max[1], max[2], limit, normal.as_mut_ptr(),
                    );
                    if t >= 0.0 && best.as_ref().map_or(true, |b| t < b.1) {
                        best = Some((id.clone(), t, [ox + nx * t, oy + ny * t, oz + nz * t], normal));
                    }
                }
                match best {
                    None => Ok(LuaValue::Nil),
                    Some((id, dist, pos, normal)) => {
                        let hit = lua.create_table()?;
                        hit.set("id", id)?;
                        hit.set("distance", dist)?;
                        hit.set("x", pos[0])?;
                        hit.set("y", pos[1])?;
                        hit.set("z", pos[2])?;
                        hit.set("nx", normal[0])?;
                        hit.set("ny", normal[1])?;
                        hit.set("nz", normal[2])?;
                        Ok(LuaValue::Table(hit))
                    }
                }
            },
        )?,
    )?;

    let s_spawn = Arc::clone(shared);
    ws.set(
        "SpawnPart",
        lua.create_function(
            move |_,
                  (_self, id, x, y, z, sx, sy, sz, anchored, color): (
                Table,
                String,
                f32,
                f32,
                f32,
                Option<f32>,
                Option<f32>,
                Option<f32>,
                Option<bool>,
                Option<String>,
            )| {
                s_spawn.lock().expect("vm shared").commands.push(VmCommand::SpawnPart {
                    id,
                    pos: [x, y, z],
                    scale: [sx.unwrap_or(2.0), sy.unwrap_or(2.0), sz.unwrap_or(2.0)],
                    anchored: anchored.unwrap_or(true),
                    color: color.unwrap_or_else(|| "#38bdf8".into()),
                });
                Ok(())
            },
        )?,
    )?;

    let s_destroy = Arc::clone(shared);
    ws.set(
        "DestroyPart",
        lua.create_function(move |_, (_self, id): (Table, String)| {
            s_destroy.lock().expect("vm shared").commands.push(VmCommand::DestroyPart { id });
            Ok(())
        })?,
    )?;

    let s_imp = Arc::clone(shared);
    ws.set(
        "ApplyImpulse",
        lua.create_function(move |_, (_self, id, ix, iy, iz): (Table, String, f32, f32, f32)| {
            s_imp.lock().expect("vm shared").commands.push(VmCommand::ApplyImpulse { id, impulse: [ix, iy, iz] });
            Ok(())
        })?,
    )?;

    let s_cnt = Arc::clone(shared);
    ws.set("GetColliderCount", lua.create_function(move |_, _self: Table| Ok(s_cnt.lock().expect("vm shared").snapshot.colliders.len()))?)?;
    let s_bcnt = Arc::clone(shared);
    ws.set("GetBodyCount", lua.create_function(move |_, _self: Table| Ok(s_bcnt.lock().expect("vm shared").snapshot.body_count))?)?;
    g.set("Workspace", ws)
}

fn register_players(lua: &Lua, g: &Table, shared: &Arc<Mutex<VmShared>>) -> mlua::Result<()> {
    let players = lua.create_table()?;
    let s_pl = Arc::clone(shared);
    players.set(
        "GetPlayers",
        lua.create_function(move |lua, _self: Table| {
            let tbl = lua.create_table()?;
            let snap = s_pl.lock().expect("vm shared");
            for (idx, (id, (pos, name))) in snap.snapshot.players.iter().enumerate() {
                let row = lua.create_table()?;
                row.set("id", id.as_str())?;
                row.set("username", name.as_str())?;
                row.set("x", pos[0])?;
                row.set("y", pos[1])?;
                row.set("z", pos[2])?;
                tbl.set(idx + 1, row)?;
            }
            Ok(tbl)
        })?,
    )?;
    let s_tp = Arc::clone(shared);
    players.set(
        "Teleport",
        lua.create_function(move |_, (_self, player_id, x, y, z): (Table, String, f32, f32, f32)| {
            s_tp.lock().expect("vm shared").commands.push(VmCommand::TeleportPlayer { player_id, pos: [x, y, z] });
            Ok(())
        })?,
    )?;
    g.set("Players", players)
}

fn register_events(
    lua: &Lua,
    g: &Table,
    shared: &Arc<Mutex<VmShared>>,
    handlers: &Arc<Mutex<HandlerBuckets>>,
) -> mlua::Result<()> {
    let events = lua.create_table()?;
    let s_all = Arc::clone(shared);
    events.set(
        "FireAllClients",
        lua.create_function(move |lua, (_self, event_name, payload): (Table, String, LuaValue)| {
            let data = lua.from_value::<JsonValue>(payload).unwrap_or_else(|_| json!(null));
            s_all.lock().expect("vm shared").commands.push(VmCommand::FireAllClients { event_name, data });
            Ok(())
        })?,
    )?;
    let s_one = Arc::clone(shared);
    events.set(
        "FireClient",
        lua.create_function(move |lua, (_self, player_id, event_name, payload): (Table, String, String, LuaValue)| {
            let data = lua.from_value::<JsonValue>(payload).unwrap_or_else(|_| json!(null));
            s_one.lock().expect("vm shared").commands.push(VmCommand::FireClient { player_id, event_name, data });
            Ok(())
        })?,
    )?;
    let h_ev = Arc::clone(handlers);
    events.set(
        "OnClientEvent",
        lua.create_function(move |lua, (_self, name, func): (Table, String, Function)| {
            let key = lua.create_registry_value(func)?;
            h_ev.lock().expect("handlers").client_events.entry(name).or_default().push(key);
            Ok(())
        })?,
    )?;
    let h_add = Arc::clone(handlers);
    events.set(
        "OnPlayerAdded",
        lua.create_function(move |lua, (_self, func): (Table, Function)| {
            let key = lua.create_registry_value(func)?;
            h_add.lock().expect("handlers").player_added.push(key);
            Ok(())
        })?,
    )?;
    let h_rem = Arc::clone(handlers);
    events.set(
        "OnPlayerRemoving",
        lua.create_function(move |lua, (_self, func): (Table, Function)| {
            let key = lua.create_registry_value(func)?;
            h_rem.lock().expect("handlers").player_removing.push(key);
            Ok(())
        })?,
    )?;
    g.set("Events", events)
}

fn register_run_service(lua: &Lua, g: &Table, handlers: &Arc<Mutex<HandlerBuckets>>) -> mlua::Result<()> {
    let run_svc = lua.create_table()?;
    let h_hb = Arc::clone(handlers);
    run_svc.set(
        "OnHeartbeat",
        lua.create_function(move |lua, (_self, func): (Table, Function)| {
            let key = lua.create_registry_value(func)?;
            h_hb.lock().expect("handlers").heartbeat.push(key);
            Ok(())
        })?,
    )?;
    g.set("RunService", run_svc)
}
