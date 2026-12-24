use crate::{
    play::{Input, Player},
    world::World,
};
use glam::{Vec2, Vec3};
use serde_json::{json, Value};

fn manifest() -> Value {
    json!({
        "objects": [
            {"type":"platform","position":{"x":0,"y":0,"z":0},"scale":{"x":80,"y":1,"z":80}},
            {"type":"spawn","position":{"x":0,"y":0.6,"z":0},"scale":{"x":3,"y":0.2,"z":3}}
        ]
    })
}

fn world(mut value: Value) -> World {
    value["scriptCode"] = json!("print('test')");
    World::from_manifest("Test world".into(), &value.to_string()).unwrap()
}

const FRAME: f32 = 1.0 / 60.0;

#[test]
fn uses_map_spawn_and_retains_real_geometry() {
    let world = world(manifest());
    assert_eq!(world.blocks.len(), 2);
    assert!(!world.scripts.is_empty());
    assert!(world.spawn.y > world.blocks[1].max.y);
}

#[test]
fn rejects_paid_and_unplayable_manifests() {
    for settings in [
        json!({"paidAccessEnabled":true}),
        json!({"playability":"private"}),
    ] {
        let mut value = manifest();
        value["experienceSettings"] = settings;
        assert!(World::from_manifest("Unavailable".into(), &value.to_string()).is_err());
    }
}

#[test]
fn jump_and_ground_collision_use_fixed_ticks() {
    let mut world = world(manifest());
    let mut player = Player::new(&world);
    let mut game = crate::gameplay::Gameplay::new(&mut world, &mut player, "Guest");
    for _ in 0..10 {
        player.advance(&mut world, Input::default(), FRAME, 0.004, false, |w, p| {
            game.tick(w, p)
        });
    }
    let ground = player.feet.y;
    let jump = Input {
        jump: true,
        ..Default::default()
    };
    player.advance(&mut world, jump, FRAME / 2.0, 0.004, false, |w, p| {
        game.tick(w, p)
    });
    player.advance(
        &mut world,
        Input::default(),
        FRAME / 2.0,
        0.004,
        false,
        |w, p| game.tick(w, p),
    );
    assert!(player.feet.y > ground);
    for _ in 0..120 {
        player.advance(&mut world, Input::default(), FRAME, 0.004, false, |w, p| {
            game.tick(w, p)
        });
    }
    assert!((player.feet.y - ground).abs() < 0.001);
}

#[test]
fn right_and_forward_follow_the_camera_heading() {
    let mut world = world(manifest());
    let mut player = Player::new(&world);
    let mut game = crate::gameplay::Gameplay::new(&mut world, &mut player, "Guest");
    let right = Input {
        movement: Vec2::X,
        ..Default::default()
    };
    player.advance(&mut world, right, FRAME, 0.004, false, |w, p| {
        game.tick(w, p)
    });
    assert!(player.feet.x < 0.0);
    let orbit = Input {
        orbit: Vec2::new(-std::f32::consts::FRAC_PI_2 / 0.004, 0.0),
        ..Default::default()
    };
    player.advance(&mut world, orbit, FRAME, 0.004, false, |w, p| {
        game.tick(w, p)
    });
    let start = player.feet;
    for _ in 0..12 {
        let forward = Input {
            movement: Vec2::Y,
            ..Default::default()
        };
        player.advance(&mut world, forward, FRAME, 0.004, false, |w, p| {
            game.tick(w, p)
        });
    }
    assert!(player.feet.x > start.x + 0.1);
    assert!((player.feet.z - start.z).abs() < 0.005);
}

#[test]
fn shift_lock_camera_does_not_cross_a_wall_at_the_shoulder() {
    let mut value = manifest();
    value["objects"].as_array_mut().unwrap().push(json!({
        "type": "block", "position": {"x":-0.6,"y":2,"z":0}, "scale": {"x":0.2,"y":5,"z":10}
    }));
    let world = world(value);
    let mut player = Player::new(&world);
    player.shift_lock = true;
    let (_, eye) = player.camera(&world, 1.6);
    assert!(eye.x > -0.5 && eye.x < 0.0);
    assert!(eye.distance(Vec3::ZERO) > 0.0);
}

#[test]
fn first_person_obeys_studio_radius_and_disables_shoulder_offset() {
    let mut data = manifest();
    data["experienceSettings"] = json!({"cameraMode":"lock_first_person","allowShiftLock":true});
    let mut world = world(data);
    let mut player = Player::new(&world);
    let mut game = crate::gameplay::Gameplay::new(&mut world, &mut player, "Guest");
    assert!(world.first_person && !world.can_shift_lock);
    for (zoom, expected) in [(0., 0.6), (10., 0.8), (-10., 0.5)] {
        player.advance(
            &mut world,
            Input {
                zoom,
                ..Input::default()
            },
            FRAME,
            0.004,
            false,
            |w, p| game.tick(w, p),
        );
        let (_, eye) = player.camera(&world, 1.6);
        assert!((eye.distance(player.feet + Vec3::Y * 1.42) - expected).abs() < 1e-5);
    }
}

#[test]
fn terrain_floor_supports_player_and_water_does_not_block_camera() {
    let mut world = world(json!({"objects":[{"type":"terrain","terrain":{
        "width":8,"depth":1,"cellSize":16,"voxelHeight":1,
        "heights":"3*8","materials":"6*8","waterLevel":6
    }}]}));
    let mut player = Player::new(&world);
    let mut game = crate::gameplay::Gameplay::new(&mut world, &mut player, "Guest");
    for _ in 0..20 {
        player.advance(&mut world, Input::default(), FRAME, 0.004, false, |w, p| {
            game.tick(w, p)
        });
    }
    assert!(player.grounded);
    assert!((player.feet.y - 2.).abs() < 1e-5);
    let (_, eye) = player.camera(&world, 1.6);
    assert!(eye.y > 6.);
    assert!((eye.distance(player.feet + Vec3::Y * 1.42) - 8.).abs() < 1e-5);
}
