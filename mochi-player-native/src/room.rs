mod bodies;
mod objects;
mod wire;
pub use objects::WorldOp;

use crate::play::Player;
use eframe::egui::Context;
use glam::Vec3;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, VecDeque},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, SyncSender},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use wire::Incoming;

const BODY_ORIGIN_Y: f32 = 0.6;
pub const MAX_PEERS: usize = 16;

#[derive(Clone, Copy)]
struct Movement {
    position: Vec3,
    yaw: f32,
    respawn: u64,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Connecting,
    Online,
    Offline,
}

#[derive(Deserialize)]
struct Presence {
    id: String,
    username: Option<String>,
    x: f32,
    y: f32,
    z: f32,
    #[serde(default)]
    rotation: f32,
    corrected: Option<String>,
}

pub struct Peer {
    pub name: String,
    pub feet: Vec3,
    pub yaw: f32,
    pub stride: f32,
    target: Vec3,
    facing: f32,
}

pub struct Room {
    identity: Option<String>,
    pub status: Status,
    pub shard: Option<u64>,
    pub peers: BTreeMap<String, Peer>,
    pub messages: VecDeque<(String, String)>,
    pub states: BTreeMap<String, Value>,
    pub events: Vec<(String, Value)>,
    objects: Vec<WorldOp>,
    joining_events: Vec<wire::Event>,
    bodies: bodies::Replication,
    incoming: Receiver<Incoming>,
    commands: SyncSender<Value>,
    movement: Arc<Mutex<Option<Movement>>>,
    stop: Arc<AtomicBool>,
    last_sent: Instant,
}

impl Room {
    pub fn connect(game: String, token: Option<String>, ctx: Context) -> Self {
        let (commands, sends) = mpsc::sync_channel(32);
        let (events, incoming) = mpsc::sync_channel(192);
        let movement = Arc::new(Mutex::new(None));
        let stop = Arc::new(AtomicBool::new(false));
        wire::start(
            game,
            token,
            ctx,
            Arc::clone(&movement),
            sends,
            events,
            Arc::clone(&stop),
        );
        Self {
            identity: None,
            status: Status::Connecting,
            shard: None,
            peers: BTreeMap::new(),
            messages: VecDeque::new(),
            states: BTreeMap::new(),
            events: Vec::new(),
            objects: Vec::new(),
            joining_events: Vec::new(),
            bodies: Default::default(),
            incoming,
            commands,
            movement,
            stop,
            last_sent: Instant::now(),
        }
    }

    pub fn poll(&mut self, player: &mut Player, dt: f32) {
        self.events.clear();
        for _ in 0..192 {
            match self.incoming.try_recv() {
                Ok(Incoming::Event(event)) => self.apply(event, player),
                Ok(Incoming::Disconnected) | Err(mpsc::TryRecvError::Disconnected) => {
                    self.status = Status::Offline;
                    self.peers.clear();
                    self.joining_events.clear();
                    break;
                }
                Err(mpsc::TryRecvError::Empty) => break,
            }
        }
        let dt = dt.clamp(0., 0.1);
        let alpha = 1. - (-14. * dt).exp();
        for peer in self.peers.values_mut() {
            let old = peer.feet;
            if old.distance_squared(peer.target) > 64. {
                peer.feet = peer.target;
                peer.stride = 0.;
            } else {
                peer.feet = old.lerp(peer.target, alpha);
                let delta = peer.feet - old;
                peer.stride = if delta.x.hypot(delta.z) > 0.002 {
                    (peer.stride + delta.x.hypot(delta.z) * 1.8) % std::f32::consts::TAU
                } else {
                    0.
                };
            }
            let turn = (peer.facing - peer.yaw + std::f32::consts::PI)
                .rem_euclid(std::f32::consts::TAU)
                - std::f32::consts::PI;
            peer.yaw += turn * alpha;
        }
    }

    pub fn broadcast(&mut self, player: &Player) {
        if self.status != Status::Online || self.last_sent.elapsed() < Duration::from_millis(50) {
            return;
        }
        if let Ok(mut movement) = self.movement.lock() {
            *movement = Some(Movement {
                position: player.feet + Vec3::Y * BODY_ORIGIN_Y,
                yaw: player.facing,
                respawn: player.respawns,
            });
            self.last_sent = Instant::now();
        }
    }

    pub fn chat(&self, message: &str) -> bool {
        let text: String = message.trim().chars().take(180).collect();
        !text.is_empty() && self.send(json!({"type":"chat","data":{"message":text}}))
    }

    pub fn rpc(&self, event: &str, data: Value) -> bool {
        self.send(json!({"type":"script_rpc","data":{"eventName":event,"data":data}}))
    }

    fn send(&self, value: Value) -> bool {
        self.status == Status::Online && self.commands.try_send(value).is_ok()
    }

    fn apply(&mut self, event: wire::Event, player: &mut Player) {
        if self.status == Status::Connecting
            && event.sender_id == "server"
            && matches!(event.kind.as_str(), "script_rpc" | "state_replicate")
        {
            // Studio's PlayerAdded can fire before the room snapshot arrives.
            if self.joining_events.len() < 128 {
                self.joining_events.push(event);
            }
            return;
        }
        let data = event.data;
        match event.kind.as_str() {
            "room_state" => {
                let Some(id) = data["playerId"].as_str() else {
                    return;
                };
                self.identity = Some(id.to_owned());
                self.shard = data["shard"].as_u64();
                self.peers.clear();
                if let Some(players) = data["players"].as_array() {
                    for p in players.iter().take(128) {
                        self.presence(p.clone(), player, false);
                    }
                }
                if let Some(states) = data["states"].as_object() {
                    self.states = states
                        .iter()
                        .take(128)
                        .map(|(k, v)| (k.clone(), v.clone()))
                        .collect();
                }
                self.status = Status::Online;
                for pending in std::mem::take(&mut self.joining_events) {
                    self.apply(pending, player);
                }
            }
            "player_joined" | "player_state" => {
                self.presence(data, player, event.sender_id == "server")
            }
            "player_left" => {
                let id = data["playerId"].as_str().unwrap_or(&event.sender_id);
                self.peers.remove(id);
                self.bodies.left(id);
            }
            "transform_delta" if Some(event.sender_id.as_str()) != self.identity.as_deref() => {
                self.bodies.receive(event.sender_id, data);
            }
            "world_op" if Some(event.sender_id.as_str()) != self.identity.as_deref() => {
                if self.objects.len() < 160 {
                    if let Ok(op) = serde_json::from_value::<WorldOp>(data) {
                        self.objects.push(op);
                    }
                }
            }
            "chat" => {
                if let (Some(name), Some(message)) =
                    (data["username"].as_str(), data["message"].as_str())
                {
                    self.messages.push_back((
                        name.chars().take(40).collect(),
                        message.chars().take(180).collect(),
                    ));
                    if self.messages.len() > 32 {
                        self.messages.pop_front();
                    }
                }
            }
            "script_rpc" if event.sender_id == "server" => {
                if data["targetPlayerId"]
                    .as_str()
                    .is_some_and(|id| Some(id) != self.identity.as_deref())
                {
                    return;
                }
                if let Some(name) = data["eventName"].as_str().filter(|name| name.len() <= 96) {
                    self.events.push((name.into(), data["data"].clone()));
                }
            }
            "state_replicate" if event.sender_id == "server" => {
                if let Some(name) = data["key"].as_str().filter(|name| name.len() <= 96) {
                    if self.states.len() < 128 || self.states.contains_key(name) {
                        self.states.insert(name.into(), data["value"].clone());
                    }
                }
            }
            _ => {}
        }
    }

    fn presence(&mut self, data: Value, player: &mut Player, server: bool) {
        let Ok(p) = serde_json::from_value::<Presence>(data) else {
            return;
        };
        let feet = Vec3::new(p.x, p.y - BODY_ORIGIN_Y, p.z);
        if !feet.is_finite()
            || feet.abs().max_element() > 1e6
            || !p.rotation.is_finite()
            || p.id.len() > 128
        {
            return;
        }
        if Some(p.id.as_str()) == self.identity.as_deref() {
            if server && p.corrected.is_some() {
                player.correct(feet);
            }
            return;
        }
        if let Some(peer) = self.peers.get_mut(&p.id) {
            peer.target = feet;
            peer.facing = p.rotation;
        } else if self.peers.len() < MAX_PEERS {
            self.peers.insert(
                p.id,
                Peer {
                    name: p.username.unwrap_or_default().chars().take(40).collect(),
                    feet,
                    yaw: p.rotation,
                    stride: 0.,
                    target: feet,
                    facing: p.rotation,
                },
            );
        }
    }
}

impl Drop for Room {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests;
