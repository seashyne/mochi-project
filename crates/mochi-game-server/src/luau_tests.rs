// Unit & integration tests for the embedded sandboxed Luau VM inside mochi-game-server.

use crate::manifest::apply_manifest_json;
use crate::world::AuthoritativeRoom;
use serde_json::json;

#[test]
fn luau_vm_executes_manifest_script_raycast_spawn_and_rpc() {
    let mut room = AuthoritativeRoom::new("room_luau_test#0");
    let manifest = json!({
        "objects": [
            { "id": "floor", "type": "block", "position": { "x": 0, "y": 0, "z": 0 }, "scale": { "x": 20, "y": 2, "z": 20 }, "anchored": true },
            {
                "id": "srv_script",
                "type": "script",
                "name": "ArenaLogic",
                "luaScript": r##"
                    local hit = Workspace:Raycast(0, 10, 0, 0, -1, 0, 50)
                    if hit and hit.id == "floor" then
                        Workspace:SpawnPart("crate_1", 0, 5, 0, 2, 2, 2, false, "#fbbf24")
                        Events:FireAllClients("boot_ok", { hitId = hit.id, dist = hit.distance })
                    end
                    Events:OnPlayerAdded(function(pid, uname)
                        Events:FireClient(pid, "welcome", { user = uname })
                    end)
                    Events:OnClientEvent("kick_crate", function(pid, data)
                        Workspace:ApplyImpulse("crate_1", 0, 12, 0)
                        Events:FireAllClients("kicked", { by = pid, power = data.power })
                    end)
                    RunService:OnHeartbeat(function(dt, tick)
                        if tick == 1 then
                            Events:FireAllClients("hb_tick", { tick = tick })
                        end
                    end)
                "##
            }
        ]
    });

    let stats = apply_manifest_json(&mut room, &manifest.to_string());
    assert_eq!(stats.static_colliders, 1);
    assert_eq!(stats.scripts, 1);
    assert_eq!(room.bodies.len(), 1);

    let boot_events = room.drain_vm_events();
    assert!(boot_events.iter().any(|e| e.contains("world_op") && e.contains("crate_1")));
    assert!(boot_events.iter().any(|e| e.contains("boot_ok") && e.contains("floor")));

    room.join_player_named("u1", "MochiHero", [0.0, 2.0, 0.0]);
    let join_events = room.drain_vm_events();
    assert!(join_events.iter().any(|e| e.contains("welcome") && e.contains("MochiHero")));

    room.dispatch_client_rpc("u1", "kick_crate", &json!({ "power": 99 }));
    let rpc_events = room.drain_vm_events();
    assert!(rpc_events.iter().any(|e| e.contains("kicked") && e.contains("99")));

    room.step_tick();
    let hb_events = room.drain_vm_events();
    assert!(hb_events.iter().any(|e| e.contains("hb_tick")));
}

#[test]
fn luau_vm_sandbox_blocks_infinite_loops_and_os_execute() {
    let mut room = AuthoritativeRoom::new("room_sandbox#0");
    let loop_res = room.load_luau_script("bad_loop", "while true do end");
    assert!(loop_res.is_err());

    let io_res = room.load_luau_script("bad_io", "return os.execute('id')");
    assert!(io_res.is_err());
}
