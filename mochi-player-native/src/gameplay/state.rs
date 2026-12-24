use crate::{
    play::Player,
    room::WorldOp,
    world::{Block, World},
};
use glam::Vec3;
use std::collections::{BTreeMap, HashMap, VecDeque};

const MAX_RUNTIME_PARTS: usize = 512;

pub(super) struct Part {
    pub id: String,
    pub name: String,
    pub position: Vec3,
    pub visible: bool,
    pub owned: bool,
}

pub(super) struct State {
    pub now: f64,
    pub position: Vec3,
    pub spawn: Vec3,
    pub velocity: Option<Vec3>,
    pub impulse: Vec3,
    pub reset: bool,
    pub health: f32,
    pub parts: Vec<Part>,
    pub lookup: HashMap<String, usize>,
    pub dirty: Vec<usize>,
    pub scores: BTreeMap<String, f64>,
    pub notice: Option<(String, f64)>,
    pub issues: Vec<String>,
    pub animation_parameters: Vec<(String, serde_json::Value, bool)>,
    pub animation_state: Option<String>,
    pub sounds: Vec<crate::audio::Request>,
    pub network_state: BTreeMap<String, serde_json::Value>,
    pub outbox: Vec<(String, serde_json::Value)>,
    pub objects_out: VecDeque<WorldOp>,
    pub runtime_from: usize,
    pending: Vec<Block>,
    session_id: u128,
    sequence: usize,
    active: usize,
    pub invoking: HashMap<String, Option<serde_json::Value>>,
}

impl State {
    pub fn new(world: &World) -> Self {
        let parts: Vec<_> = world
            .blocks
            .iter()
            .map(|b| Part {
                id: b.id.clone(),
                name: b.name.clone(),
                position: b.position(),
                visible: b.visible,
                owned: true,
            })
            .collect();
        let mut lookup = HashMap::new();
        for (index, part) in parts.iter().enumerate().filter(|(_, p)| !p.id.is_empty()) {
            lookup.entry(part.name.clone()).or_insert(index);
            lookup.entry(part.id.clone()).or_insert(index);
        }
        Self {
            now: 0.,
            position: world.spawn,
            spawn: world.spawn,
            velocity: None,
            impulse: Vec3::ZERO,
            reset: false,
            health: 100.,
            parts,
            lookup,
            dirty: Vec::new(),
            scores: BTreeMap::new(),
            notice: None,
            issues: Vec::new(),
            sounds: Vec::new(),
            animation_parameters: Vec::new(),
            animation_state: None,
            network_state: BTreeMap::new(),
            outbox: Vec::new(),
            objects_out: VecDeque::new(),
            runtime_from: world.runtime_from,
            pending: Vec::new(),
            session_id: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos(),
            sequence: 0,
            active: 0,
            invoking: HashMap::new(),
        }
    }

    pub fn find(&self, key: &str) -> Option<usize> {
        self.lookup
            .get(key)
            .copied()
            .filter(|&i| !self.parts[i].id.is_empty())
            .or_else(|| {
                self.parts
                    .iter()
                    .position(|p| !p.id.is_empty() && (p.id == key || p.name == key))
            })
    }

    pub fn invoke(&mut self, event: String, payload: serde_json::Value) -> Option<String> {
        if self.outbox.len() >= 24
            || self.invoking.len() >= 32
            || event.is_empty()
            || event.len() > 96
        {
            return None;
        }
        self.sequence += 1;
        let id = format!("rpc_native_{:x}_{}", self.session_id, self.sequence);
        let data = serde_json::json!({"__mochi_invoke_id": id, "payload": payload});
        if data.to_string().len() > 16 * 1024 {
            return None;
        }
        self.invoking.insert(id.clone(), None);
        self.outbox.push((event, data));
        Some(id)
    }

    pub fn create(&mut self, mut object: serde_json::Value, local: bool) -> Option<usize> {
        if self.parts.len() - self.runtime_from == MAX_RUNTIME_PARTS || self.active == 128 {
            return None;
        }
        if local {
            self.sequence += 1;
            object.as_object_mut()?.insert(
                "id".into(),
                format!("inst_native_{:x}_{}", self.session_id, self.sequence).into(),
            );
        }
        let id = object.get("id")?.as_str()?;
        if self.find(id).is_some() {
            return None;
        }
        let block = World::runtime_block(object.clone())?;
        let index = self.parts.len();
        self.lookup.insert(block.id.clone(), index);
        self.lookup.entry(block.name.clone()).or_insert(index);
        self.parts.push(Part {
            id: block.id.clone(),
            name: block.name.clone(),
            position: block.position(),
            visible: block.visible,
            owned: local,
        });
        self.pending.push(block);
        self.active += 1;
        if local {
            self.objects_out.push_back(WorldOp::Spawn { object });
        }
        Some(index)
    }

    pub fn destroy(&mut self, index: usize, local: bool) {
        let Some(part) = self.parts.get_mut(index) else {
            return;
        };
        if part.id.is_empty() || part.owned != local || (!local && index < self.runtime_from) {
            return;
        }
        let id = std::mem::take(&mut part.id);
        if index >= self.runtime_from {
            self.active -= 1;
        }
        self.lookup.remove(&id);
        self.dirty.push(index);
        if local && index >= self.runtime_from {
            self.objects_out.push_back(WorldOp::Destroy { id });
        }
    }

    pub fn receive_object(&mut self, op: WorldOp) {
        match op {
            WorldOp::Spawn { object } => {
                self.create(object, false);
            }
            WorldOp::Destroy { id } => {
                if let Some(index) = self.lookup.get(&id).copied() {
                    self.destroy(index, false);
                }
            }
        }
    }

    pub fn issue(&mut self, message: String) {
        let mut message = message;
        if message.len() > 400 {
            message = message.chars().take(200).collect();
        }
        if self.issues.len() < 12 && !self.issues.contains(&message) {
            self.issues.push(message);
        }
    }

    pub fn score(&mut self, key: String, amount: f64) -> f64 {
        if key.len() > 80 || !amount.is_finite() {
            return 0.;
        }
        if self.scores.len() >= 64 && !self.scores.contains_key(&key) {
            return 0.;
        }
        let total = self.scores.entry(key).or_default();
        *total = (*total + amount).clamp(-1e15, 1e15);
        *total
    }

    pub fn notify(&mut self, text: String, duration: f64) {
        let expires = self.now
            + if duration.is_finite() {
                duration.clamp(0.1, 30.)
            } else {
                3.
            };
        self.notice = Some((text.chars().take(240).collect(), expires));
    }

    pub fn apply(&mut self, world: &mut World, player: &mut Player) {
        if !self.pending.is_empty() {
            world.runtime_revision += 1;
        }
        world.blocks.append(&mut self.pending);
        world.spawn = self.spawn;
        if std::mem::take(&mut self.reset) {
            player.reset(world);
            // The spawn marker is centered in its mesh. This controller's
            // origin is at the player's feet.
            for block in world.blocks.iter().filter(|b| b.solid) {
                if player.feet.cmpge(block.min).all() && player.feet.cmplt(block.max).all() {
                    player.feet.y = block.max.y + 0.08;
                }
            }
            self.health = 100.;
        }
        if let Some(velocity) = self.velocity.take() {
            player.set_velocity(velocity);
        }
        player.add_impulse(std::mem::take(&mut self.impulse));
        self.dirty.sort_unstable();
        self.dirty.dedup();
        for index in self.dirty.drain(..) {
            let part = &self.parts[index];
            let block = &mut world.blocks[index];
            if part.id.is_empty() {
                if index >= world.runtime_from {
                    world.runtime_revision += 1;
                }
                block.id.clear();
                block.visible = false;
                block.solid = false;
                block.can_touch = false;
                block.dynamic = false;
                continue;
            }
            let delta = part.position - block.position();
            block.translate(delta);
            block.visible = part.visible;
        }
        self.position = player.feet;
    }
}
