use super::{Room, Status};
use crate::world::World;
use glam::{EulerRot, Mat4, Quat, Vec3};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

const PUBLISH_INTERVAL: Duration = Duration::from_millis(100);
const REFRESH_INTERVAL: Duration = Duration::from_secs(2);
const MAX_ENTRIES: usize = 64;

struct PublishedPose {
    position: Vec3,
    yaw: f32,
    at: Instant,
}

#[derive(Deserialize)]
struct Sample {
    id: String,
    x: f32,
    y: f32,
    z: f32,
    ry: f32,
}

#[derive(Deserialize)]
struct Delta {
    entries: Vec<Sample>,
    #[serde(default)]
    removed: Vec<String>,
}

pub(super) struct Replication {
    sent: HashMap<String, PublishedPose>,
    remote: HashMap<String, String>,
    inbound: Vec<(String, Delta)>,
    tick: u64,
    last: Instant,
    cursor: usize,
}

impl Default for Replication {
    fn default() -> Self {
        Self {
            sent: HashMap::new(),
            remote: HashMap::new(),
            inbound: Vec::new(),
            tick: 0,
            last: Instant::now(),
            cursor: 0,
        }
    }
}

impl Replication {
    pub fn receive(&mut self, sender: String, data: Value) {
        if let Ok(delta) = serde_json::from_value::<Delta>(data) {
            if self.inbound.len() < 24
                && delta.entries.len() <= MAX_ENTRIES
                && delta.removed.len() <= MAX_ENTRIES
            {
                self.inbound.push((sender, delta));
            }
        }
    }

    pub fn left(&mut self, id: &str) {
        self.remote.retain(|_, owner| owner != id);
        self.inbound.retain(|(sender, _)| sender != id);
    }
}

impl Room {
    pub fn replicate(&mut self, world: &mut World) {
        if self.status == Status::Offline {
            self.bodies.remote.clear();
            self.bodies.inbound.clear();
            for block in world.blocks.iter_mut().filter(|b| b.dynamic) {
                block.remote_body = false;
            }
            return;
        }
        if !self.bodies.inbound.is_empty() {
            let by_id: HashMap<_, _> = world
                .blocks
                .iter()
                .enumerate()
                .filter(|(_, b)| b.dynamic)
                .map(|(i, b)| (b.id.clone(), i))
                .collect();
            for (sender, delta) in self.bodies.inbound.drain(..) {
                for id in delta.removed {
                    if self.bodies.remote.get(&id) == Some(&sender) {
                        self.bodies.remote.remove(&id);
                    }
                }
                for entry in delta.entries {
                    let Some(&index) = by_id.get(&entry.id) else {
                        continue;
                    };
                    let pos = Vec3::new(entry.x, entry.y, entry.z);
                    if !pos.is_finite() || pos.abs().max_element() > 1e5 || !entry.ry.is_finite() {
                        continue;
                    }
                    let block = &mut world.blocks[index];
                    let (scale, rotation, _) = block.animated.to_scale_rotation_translation();
                    let (rx, _, rz) = rotation.to_euler(EulerRot::XYZ);
                    block.offset = Vec3::ZERO;
                    block.animate(Mat4::from_scale_rotation_translation(
                        scale,
                        Quat::from_euler(EulerRot::XYZ, rx, entry.ry, rz),
                        pos,
                    ));
                    self.bodies.remote.insert(entry.id, sender.clone());
                }
            }
        }
        for block in world.blocks.iter_mut().filter(|b| b.dynamic) {
            block.remote_body = self.bodies.remote.contains_key(&block.id);
            if block.remote_body {
                self.bodies.sent.remove(&block.id);
            }
        }
    }

    pub fn publish_bodies(&mut self, world: &World) {
        let now = Instant::now();
        if self.status != Status::Online || now - self.bodies.last < PUBLISH_INTERVAL {
            return;
        }
        self.bodies.last = now;
        let mut updates = Vec::new();
        let len = world.blocks.len();
        for step in 0..len {
            let index = (self.bodies.cursor + step) % len;
            let block = &world.blocks[index];
            if !block.dynamic || block.remote_body || block.id.is_empty() || block.id.len() > 64 {
                continue;
            }
            let (_, rotation, _) = block.animated.to_scale_rotation_translation();
            let (_, yaw, _) = rotation.to_euler(EulerRot::XYZ);
            let position = (block.position() * 100.).round() / 100.;
            if !position.is_finite() || position.abs().max_element() > 1e5 || !yaw.is_finite() {
                continue;
            }
            if let Some(previous) = self.bodies.sent.get(&block.id) {
                let turn = (yaw - previous.yaw).abs();
                if now - previous.at < REFRESH_INTERVAL
                    && position.distance_squared(previous.position) < 0.0001
                    && turn.min(std::f32::consts::TAU - turn) < 0.02
                {
                    continue;
                }
            }
            updates.push((
                &block.id,
                PublishedPose {
                    position,
                    yaw,
                    at: now,
                },
            ));
            if updates.len() == MAX_ENTRIES {
                self.bodies.cursor = (index + 1) % len;
                break;
            }
        }
        if updates.is_empty() {
            return;
        }
        self.bodies.tick += 1;
        let entries: Vec<_> = updates
            .iter()
            .map(|(id, pose)| {
                let p = pose.position;
                json!({"id":id,"x":p.x,"y":p.y,"z":p.z,"ry":pose.yaw})
            })
            .collect();
        if self.send(json!({"type":"transform_delta","data":{
            "tick":self.bodies.tick,"entries":entries,"removed":[]
        }})) {
            self.bodies
                .sent
                .extend(updates.into_iter().map(|(id, pose)| (id.clone(), pose)));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::play::Player;
    use crate::room::wire::{Event, Incoming};
    use std::{
        collections::{BTreeMap, VecDeque},
        sync::{mpsc, Arc, Mutex},
    };

    #[test]
    fn existing_parts_refresh_and_release_after_the_owner_leaves() {
        let (commands, outbound) = mpsc::sync_channel(4);
        let (inbound, incoming) = mpsc::sync_channel(4);
        let mut room = Room {
            identity: Some("local".into()),
            status: Status::Online,
            shard: Some(0),
            peers: BTreeMap::new(),
            messages: VecDeque::new(),
            states: BTreeMap::new(),
            events: Vec::new(),
            objects: Vec::new(),
            joining_events: Vec::new(),
            bodies: Replication::default(),
            incoming,
            commands,
            movement: Arc::new(Mutex::new(None)),
            stop: Default::default(),
            last_sent: Instant::now(),
        };
        let manifest = r#"{"objects":[
            {"id":"moving","type":"block","anchored":false,"position":{"x":0.123,"y":3,"z":0}},
            {"id":"wall","type":"block","anchored":true}
        ]}"#;
        let mut world = World::from_manifest("Dynamics".into(), manifest).unwrap();
        let mut player = Player::new(&world);
        room.bodies.last -= PUBLISH_INTERVAL;
        room.publish_bodies(&world);
        let first = outbound.try_recv().unwrap();
        assert_eq!(first["data"]["entries"].as_array().unwrap().len(), 1);
        assert_eq!(first["data"]["entries"][0]["id"], "moving");

        room.bodies.last -= PUBLISH_INTERVAL;
        room.publish_bodies(&world);
        assert!(outbound.try_recv().is_err());

        room.bodies.last -= PUBLISH_INTERVAL;
        room.bodies.sent.get_mut("moving").unwrap().at -= REFRESH_INTERVAL;
        room.publish_bodies(&world);
        assert_eq!(
            outbound.try_recv().unwrap()["data"]["entries"],
            first["data"]["entries"]
        );

        let relay = |kind: &str, data: Value| {
            inbound
                .send(Incoming::Event(Event {
                    kind: kind.into(),
                    sender_id: "remote".into(),
                    data,
                }))
                .unwrap();
        };
        relay(
            "transform_delta",
            json!({"tick":1,"entries":[
                {"id":"moving","x":2,"y":4,"z":6,"ry":0.4},
                {"id":"wall","x":2,"y":4,"z":6,"ry":0.4}
            ]}),
        );
        room.poll(&mut player, 0.016);
        room.replicate(&mut world);
        assert!(world.blocks[0].remote_body);
        assert_eq!(world.blocks[0].position(), Vec3::new(2., 4., 6.));
        assert!(!world.blocks[1].remote_body);
        room.bodies.last -= PUBLISH_INTERVAL;
        room.publish_bodies(&world);
        assert!(outbound.try_recv().is_err());

        relay("player_left", json!({"playerId":"remote"}));
        room.poll(&mut player, 0.016);
        room.replicate(&mut world);
        assert!(!world.blocks[0].remote_body);
    }
}
