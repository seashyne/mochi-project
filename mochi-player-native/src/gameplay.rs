mod bindings;
pub(crate) mod dynamics;
mod state;
mod tasks;
mod vm;

use crate::{
    play::{Player, STEP},
    world::{Block, Trigger, World},
};
use glam::Vec3;
use state::State;
use std::{cell::RefCell, collections::BTreeSet, rc::Rc};

pub struct Gameplay {
    state: Rc<RefCell<State>>,
    vm: Option<vm::Vm>,
    contacts: BTreeSet<usize>,
    bodies: dynamics::Bodies,
    animations: crate::animation::Animations,
}

impl Gameplay {
    pub fn new(world: &mut World, player: &mut Player, username: &str) -> Self {
        let mut animations = crate::animation::Animations::new(world);
        animations.step(world, 0.);
        let state = Rc::new(RefCell::new(State::new(world)));
        state.borrow_mut().animation_state = animations.state().map(str::to_owned);
        let vm = if world.scripts.is_empty() {
            None
        } else {
            match vm::Vm::start(&world.scripts, &world.modules, &state, username) {
                Ok(vm) => Some(vm),
                Err(error) => {
                    state.borrow_mut().issue(error.to_string());
                    None
                }
            }
        };
        state.borrow_mut().apply(world, player);
        let bodies = dynamics::Bodies::new(world);
        Self {
            state,
            vm,
            contacts: BTreeSet::new(),
            bodies,
            animations,
        }
    }

    pub fn tick(&mut self, world: &mut World, player: &mut Player) {
        let mut data = self.state.borrow_mut();
        data.now += STEP as f64;
        world.animation_time = data.now as f32;
        data.position = player.feet;
        for emitter in &mut world.sounds {
            if data.sounds.len() < 32 {
                if let Some(sound) = emitter.tick(data.now) {
                    data.sounds.push(sound);
                }
            }
        }
        if player.feet.y < world.fall {
            data.reset = true;
            self.contacts.clear();
            data.apply(world, player);
        }
        drop(data);

        if let Some(vm) = &self.vm {
            vm.begin_tick();
            vm.update(&self.state, STEP);
        }
        let mut data = self.state.borrow_mut();
        let floor = player
            .grounded
            .then(|| {
                world
                    .blocks
                    .iter()
                    .enumerate()
                    .find(|(_, b)| {
                        b.solid
                            && (player.feet.y - b.max.y).abs() < 0.002
                            && player.feet.x + crate::play::RADIUS > b.min.x
                            && player.feet.x - crate::play::RADIUS < b.max.x
                            && player.feet.z + crate::play::RADIUS > b.min.z
                            && player.feet.z - crate::play::RADIUS < b.max.z
                    })
                    .map(|(i, b)| (i, b.position(), b.max.y))
            })
            .flatten();
        data.apply(world, player);
        for (name, value, trigger) in data.animation_parameters.drain(..) {
            self.animations.parameter(&name, value, trigger);
        }
        self.animations.step(world, STEP);
        data.animation_state = self.animations.state().map(str::to_owned);
        for index in self.bodies.step(world) {
            data.parts[index].position = world.blocks[index].position();
        }
        for index in self.animations.indices() {
            data.parts[index].position = world.blocks[index].position();
        }
        if let Some((index, old, top)) = floor.filter(|_| player.grounded) {
            let block = &world.blocks[index];
            let delta = (block.position() - old).with_y(block.max.y - top);
            if delta.length_squared() < 4. {
                player.carry(world, delta);
            }
        }
        drop(data);

        let (min, max) = player.bounds();
        let mut current = BTreeSet::new();
        for (index, block) in world.blocks.iter().enumerate() {
            if !block.can_touch || (block.trigger == Some(Trigger::Coin) && !block.visible) {
                continue;
            }
            if block.trigger.is_none() && !self.vm.as_ref().is_some_and(|vm| vm.touches(index)) {
                continue;
            }
            if overlaps(block, min, max) {
                current.insert(index);
            }
        }
        for &index in self.contacts.difference(&current) {
            if let Some(vm) = &self.vm {
                vm.touch(&self.state, index, false);
            }
        }
        for &index in current.difference(&self.contacts) {
            if self
                .vm
                .as_ref()
                .is_some_and(|vm| vm.touch(&self.state, index, true))
            {
                continue;
            }
            let mut state = self.state.borrow_mut();
            let block = &world.blocks[index];
            let effect = match block.trigger {
                Some(Trigger::Hazard) => Some("hazard"),
                Some(Trigger::JumpPad) => Some("jump_boost"),
                Some(Trigger::Coin) => Some("coin_pickup"),
                None => None,
            };
            if let Some(effect) = effect.filter(|_| state.sounds.len() < 32) {
                state.sounds.push(crate::audio::Request::effect(
                    effect,
                    Some(block.position()),
                ));
            }
            match block.trigger {
                Some(Trigger::Hazard) => state.reset = true,
                Some(Trigger::JumpPad) => state.impulse.y += 18.,
                Some(Trigger::Coin) => {
                    state.parts[index].visible = false;
                    state.dirty.push(index);
                    state.score("Coins".into(), 10.);
                    state.notify("+10 Coins".into(), 2.4);
                }
                None => {}
            }
        }
        self.contacts = current;
        let mut data = self.state.borrow_mut();
        if data.reset {
            self.contacts.clear();
        }
        data.apply(world, player);
    }

    pub fn sounds(&mut self) -> Vec<crate::audio::Request> {
        std::mem::take(&mut self.state.borrow_mut().sounds)
    }

    pub fn input(&self, events: &[eframe::egui::Event]) {
        let Some(vm) = &self.vm else { return };
        vm.begin_tick();
        for event in events.iter().take(64) {
            if let eframe::egui::Event::Key {
                key,
                pressed,
                repeat: false,
                ..
            } = event
            {
                vm.key(&self.state, key.name(), *pressed);
            }
        }
    }

    pub fn network(
        &mut self,
        room: &mut crate::room::Room,
        world: &mut World,
        player: &mut Player,
    ) {
        let mut state = self.state.borrow_mut();
        for op in room.take_objects() {
            state.receive_object(op);
        }
        state.apply(world, player);
        while let Some(op) = state.objects_out.front() {
            match room.status {
                crate::room::Status::Connecting => break,
                crate::room::Status::Online if !room.send_object(op) => break,
                _ => {
                    state.objects_out.pop_front();
                }
            }
        }
        if self.vm.is_none() {
            return;
        }
        if state.network_state != room.states {
            state.network_state.clone_from(&room.states);
        }
        if room.status != crate::room::Status::Connecting {
            let queued = std::mem::take(&mut state.outbox);
            let mut queued = queued.into_iter();
            while let Some((event, data)) = queued.next() {
                if room.status == crate::room::Status::Online && !room.rpc(&event, data.clone()) {
                    state.outbox.push((event, data));
                    state.outbox.extend(queued);
                    break;
                }
            }
        }
        drop(state);
        if let Some(vm) = &self.vm {
            if !room.events.is_empty() {
                vm.begin_tick();
                for (name, data) in &room.events {
                    if name == "__mochi_invoke_reply" {
                        if let Some(reply) = data["id"].as_str().and_then(|id| {
                            self.state.borrow().invoking.contains_key(id).then_some(id)
                        }) {
                            self.state
                                .borrow_mut()
                                .invoking
                                .insert(reply.to_owned(), Some(data.clone()));
                        }
                    } else {
                        vm.receive(&self.state, name, data);
                    }
                }
            }
        }
    }

    pub fn scores(&self) -> Vec<(String, f64)> {
        self.state
            .borrow()
            .scores
            .iter()
            .take(8)
            .map(|(key, value)| (key.clone(), *value))
            .collect()
    }

    pub fn notice(&self) -> Option<String> {
        let data = self.state.borrow();
        data.notice
            .as_ref()
            .filter(|(_, until)| *until > data.now)
            .map(|(text, _)| text.clone())
    }

    pub fn issues(&self) -> Vec<String> {
        self.state.borrow().issues.clone()
    }
}

fn overlaps(block: &Block, min: Vec3, max: Vec3) -> bool {
    if block.trigger == Some(Trigger::Coin) {
        let pos = block.position();
        let radius = (block.transform.x_axis.truncate().length() * 0.6).max(0.5);
        return pos.distance_squared(pos.clamp(min, max)) < radius * radius;
    }
    let (lo, hi) = if block.trigger == Some(Trigger::JumpPad) {
        // The visual pad is thin. Studio uses the authored box for touch.
        let half = (block.transform.x_axis.abs()
            + block.transform.y_axis.abs()
            + block.transform.z_axis.abs())
        .truncate()
            * 0.5;
        (block.position() - half, block.position() + half)
    } else {
        (block.min, block.max)
    };
    min.cmple(hi).all() && max.cmpge(lo).all()
}

#[cfg(test)]
mod tests;
