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
    assert!(world.has_script);
    assert!(world.spawn.y > world.blocks[1].max.y);
}

#[test]
fn rejects_paid_and_unplayable_manifests() {
    for settings in [
        json!({"paidAccessEnabled":true}),
        json!({"playability":"private"}),
        json!({"cameraMode":"lock_first_person"}),
    ] {
        let mut value = manifest();
        value["experienceSettings"] = settings;
        assert!(World::from_manifest("Unavailable".into(), &value.to_string()).is_err());
    }
}

#[test]
fn jump_and_ground_collision_use_fixed_ticks() {
    let world = world(manifest());
    let mut player = Player::new(&world);
    for _ in 0..10 {
        player.advance(&world, Input::default(), FRAME, 0.004, false);
    }
    let ground = player.feet.y;
    let jump = Input {
        jump: true,
        ..Default::default()
    };
    player.advance(&world, jump, FRAME / 2.0, 0.004, false);
    player.advance(&world, Input::default(), FRAME / 2.0, 0.004, false);
    assert!(player.feet.y > ground);
    for _ in 0..120 {
        player.advance(&world, Input::default(), FRAME, 0.004, false);
    }
    assert!((player.feet.y - ground).abs() < 0.001);
}

#[test]
fn right_and_forward_follow_the_camera_heading() {
    let world = world(manifest());
    let mut player = Player::new(&world);
    let right = Input {
        movement: Vec2::X,
        ..Default::default()
    };
    player.advance(&world, right, FRAME, 0.004, false);
    assert!(player.feet.x < 0.0);
    let orbit = Input {
        orbit: Vec2::new(-std::f32::consts::FRAC_PI_2 / 0.004, 0.0),
        ..Default::default()
    };
    player.advance(&world, orbit, FRAME, 0.004, false);
    let start = player.feet;
    for _ in 0..12 {
        let forward = Input {
            movement: Vec2::Y,
            ..Default::default()
        };
        player.advance(&world, forward, FRAME, 0.004, false);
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
