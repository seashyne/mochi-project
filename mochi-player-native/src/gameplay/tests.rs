use super::*;
use crate::play::Input;
use serde_json::json;

#[test]
fn module_and_instance_use_the_same_runtime_parts_on_both_peers() {
    let manifest = json!({
        "objects": [
            {"type":"block","scale":{"x":30,"y":1,"z":30}},
            {"type":"module_script","id":"factory","name":"Factory","serviceId":"replicatedStorage",
                "luaScript":"return {size = Vector3.new(4, 1, 3)}"},
            {"type":"module_script","id":"loop","name":"Loop","luaScript":"return require('Loop')"}
        ],
        "scriptCode": r#"
            local factory = require("Factory")
            assert(require("factory") == factory)
            assert(not pcall(require, "Loop"))
            local crate = Instance.new("Part", workspace, {
                Name = "Bridge", Size = factory.size, Position = Vector3.new(3, 2, 0),
            })
            assert(workspace:FindFirstChild("Bridge").Position.X == 3)
            task.delay(0.1, function() crate:Destroy() end)
        "#
    });
    let mut world = World::from_manifest("Author".into(), &manifest.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Author");
    assert!(game.issues().is_empty(), "{:?}", game.issues());
    assert_eq!(world.blocks[1].position(), Vec3::new(3., 2., 0.));
    assert!(world.blocks[1].solid && world.blocks[1].visible);

    let mut remote = World::from_manifest(
        "Peer".into(),
        r#"{"objects":[{"type":"block","scale":{"x":30,"y":1,"z":30}}]}"#,
    )
    .unwrap();
    let mut peer = Player::new(&remote);
    let mut state = State::new(&remote);
    let replicated = game.state.borrow_mut().objects_out.pop_front().unwrap();
    state.receive_object(replicated);
    state.apply(&mut remote, &mut peer);
    assert_eq!(remote.blocks[1].id, world.blocks[1].id);
    assert_eq!(remote.blocks[1].max, world.blocks[1].max);

    for _ in 0..10 {
        game.tick(&mut world, &mut player);
    }
    let removed = game.state.borrow_mut().objects_out.pop_front().unwrap();
    state.receive_object(removed);
    state.apply(&mut remote, &mut peer);
    assert!(!world.blocks[1].solid && !remote.blocks[1].solid);
    assert!(!world.blocks[1].visible && !remote.blocks[1].visible);
}

#[test]
fn scripted_touch_uses_creator_score_and_notification_once_per_enter() {
    let data = json!({
        "objects": [
            {"type":"block","scale":{"x":30,"y":1,"z":30}},
            {"type":"spawn","position":{"x":-7,"y":0.6,"z":0}},
            {"type":"coin","id":"award","name":"Trophy","position":{"x":3,"y":1,"z":0}},
            {"type":"local_script","parentId":"award","luaScript":r#"
                assert(require ~= nil and io == nil and loadstring == nil)
                script.parent.Touched:Connect(function(p)
                    p.addScore("Wins", 1)
                    ui.showNotification("Course Complete", 3)
                end)
            "#}
        ]
    });
    let mut world = World::from_manifest("Course".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Guest");
    player.feet = Vec3::new(3., 0.5, 0.);
    game.tick(&mut world, &mut player);
    game.tick(&mut world, &mut player);
    assert_eq!(game.scores(), [("Wins".into(), 1.)], "{:?}", game.issues());
    assert_eq!(game.notice().as_deref(), Some("Course Complete"));
    assert!(world.blocks[2].visible);
    player.feet.x = 5.;
    game.tick(&mut world, &mut player);
    player.feet.x = 3.;
    game.tick(&mut world, &mut player);
    assert_eq!(game.scores(), [("Wins".into(), 2.)]);
}

#[test]
fn running_scripts_move_colliders_and_default_coins_only_pay_once() {
    let data = json!({
        "objects":[
            {"type":"block","scale":{"x":20,"y":1,"z":20}},
            {"type":"platform","id":"moving","position":{"x":0,"y":1,"z":0},"luaScript":r#"
                script.onUpdate.Connect(function(dt)
                    script.parent.position.x += dt * 6
                end)
            "#},
            {"type":"coin","position":{"x":6,"y":1,"z":0}},
            {"type":"block","position":{"x":5,"y":4,"z":0},"anchored":false}
        ]
    });
    let mut world = World::from_manifest("Parts".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Guest");
    for _ in 0..60 {
        player.advance(
            &mut world,
            Input::default(),
            STEP,
            0.004,
            false,
            |world, player| game.tick(world, player),
        );
    }
    assert!(game.issues().is_empty(), "{:?}", game.issues());
    assert!((world.blocks[1].min.x - 5.5).abs() < 1e-4);
    assert!((world.blocks[3].min.y - 0.5).abs() < 1e-4);
    player.feet = Vec3::new(6., 0.5, 0.);
    game.tick(&mut world, &mut player);
    game.tick(&mut world, &mut player);
    assert!(!world.blocks[2].visible);
    assert_eq!(game.scores(), [("Coins".into(), 10.)]);
}

#[test]
fn unbounded_script_is_interrupted_and_next_tick_can_play() {
    let data = json!({
        "scriptCode": "script.onUpdate.Connect(function() while true do end end)",
        "objects":[{"type":"block"}]
    });
    let mut world = World::from_manifest("Limit".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Guest");
    game.tick(&mut world, &mut player);
    assert!(game.issues().iter().any(|m| m.contains("time limit")));
}

#[test]
#[ignore = "checks a saved snapshot of the live published Obby manifest"]
fn verifies_published_obby() {
    let path = std::env::var("TONNAM_OBBY_MANIFEST").unwrap();
    let manifest = std::fs::read_to_string(path).unwrap();
    let mut world = World::from_manifest("Obby".into(), &manifest).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Guest");
    assert!(game.issues().is_empty(), "{:?}", game.issues());
    let lava = world
        .blocks
        .iter()
        .find(|b| b.name == "Lava_Hazard_Floor")
        .unwrap();
    player.feet = lava.position();
    game.tick(&mut world, &mut player);
    assert_eq!(player.feet, world.spawn);
    // Follow the published course with controller input. No teleport past
    // the platforms or through the trophy's touch handler.
    for _ in 0..14 {
        player.advance(&mut world, Input::default(), STEP, 0.004, false, |w, p| {
            game.tick(w, p)
        });
    }
    let platform_ids = [
        "Neon_Step_1",
        "Neon_Step_2",
        "Neon_Step_3",
        "Neon_Step_4",
        "Checkpoint_Platform",
        "Victory_Podium",
    ];
    for id in platform_ids {
        let block = world.blocks.iter().find(|b| b.name == id).unwrap();
        let goal = block.position();
        let height = block.max.y;
        let mut landed = false;
        for frame in 0..150 {
            let delta = goal - player.feet;
            let input = Input {
                movement: glam::Vec2::new(-delta.x, delta.z) * 0.8,
                sprint: true,
                jump: frame == 0,
                ..Input::default()
            };
            player.advance(&mut world, input, STEP, 0.004, false, |w, p| {
                game.tick(w, p)
            });
            if player.grounded && (player.feet.y - height).abs() < 0.02 {
                landed = true;
                break;
            }
        }
        assert!(landed, "did not land on {id}, player at {:?}", player.feet);
    }
    assert_eq!(game.scores(), [("Wins".into(), 1.)], "{:?}", game.issues());
    assert_eq!(game.notice().as_deref(), Some("Course Completed! Victory!"));
}

#[test]
fn startup_and_delayed_tasks_resume_using_simulation_time() {
    let data = json!({
        "scriptCode": r#"
            local player = world.getLocalPlayer()
            task.delay(0.1, function(amount) player.addScore("Delayed", amount) end, 2)
            local elapsed = task.wait(0.05)
            assert(elapsed >= 0.05)
            player.addScore("Resumed", 1)
            local cancelled = task.delay(0.1, function() error("cancelled task ran") end)
            task.cancel(cancelled)
        "#,
        "objects":[{"type":"block"}]
    });
    let mut world = World::from_manifest("Clock".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut game = Gameplay::new(&mut world, &mut player, "Guest");
    assert!(game.scores().is_empty());
    for _ in 0..12 {
        game.tick(&mut world, &mut player);
    }
    assert!(game.issues().is_empty(), "{:?}", game.issues());
    assert_eq!(
        game.scores(),
        [("Delayed".into(), 2.), ("Resumed".into(), 1.)]
    );
}

#[test]
fn studio_animation_drives_render_transform_collision_and_script_position() {
    let data = json!({
        "objects":[{"id":"platform","type":"block","scale":{"x":8,"y":1,"z":8}}],
        "animations":[{"id":"a","duration":2,"loop":false,"tracks":[
            {"target":"platform","keyframes":[
                {"time":0,"position":{"x":0,"y":0,"z":0}},
                {"time":2,"position":{"x":4,"y":2,"z":0}}
            ]}
        ]}]
    });
    let mut world = World::from_manifest("Moving floor".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut runtime = Gameplay::new(&mut world, &mut player, "Guest");
    for _ in 0..60 {
        player.advance(&mut world, Input::default(), STEP, 0.004, false, |w, p| {
            runtime.tick(w, p)
        });
    }
    let block = &world.blocks[0];
    assert!((block.position().x - 2.).abs() < 1e-4);
    assert!((block.max.y - 1.5).abs() < 1e-4);
    assert!(
        player.feet.y >= 1.49 && player.feet.x > 1.6,
        "{:?}",
        player.feet
    );
}

#[test]
fn studio_joints_capture_the_authored_anchor_before_gravity() {
    let data = json!({"objects":[
        {"id":"anchor","type":"block","position":{"x":-5,"y":0,"z":0}},
        {"id":"moving","type":"block","position":{"x":0,"y":8,"z":0},"anchored":false},
        {"id":"joint","type":"constraint","constraint":{"kind":"weld","attachment0":"anchor",
            "attachment1":"moving","stiffness":1,"damping":1}}
    ]});
    let mut world = World::from_manifest("Weld".into(), &data.to_string()).unwrap();
    let mut player = Player::new(&world);
    let mut runtime = Gameplay::new(&mut world, &mut player, "Guest");
    for _ in 0..60 {
        runtime.tick(&mut world, &mut player);
    }
    assert_eq!(world.blocks[1].position(), Vec3::Y * 8.);
    assert_eq!(world.skipped, 0);
}
