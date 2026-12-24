use super::Body;
use crate::world::World;
use glam::Vec3;
use mochi_kernel::constraints::{
    solve_constraints, CONSTRAINT_HINGE, CONSTRAINT_ROD, CONSTRAINT_ROPE, CONSTRAINT_SPRING,
    CONSTRAINT_WELD,
};
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Definition {
    kind: String,
    attachment0: String,
    attachment1: String,
    stiffness: f32,
    damping: f32,
    rest_length: f32,
    axis: Axis,
}

#[derive(Deserialize)]
struct Axis {
    x: f32,
    y: f32,
    z: f32,
}

impl Default for Definition {
    fn default() -> Self {
        Self {
            kind: "weld".into(),
            attachment0: String::new(),
            attachment1: String::new(),
            stiffness: 0.6,
            damping: 0.15,
            rest_length: 4.,
            axis: Axis {
                x: 0.,
                y: 1.,
                z: 0.,
            },
        }
    }
}

#[derive(Default)]
pub(super) struct Joints {
    indices: Vec<usize>,
    dynamic_bodies: Vec<Option<usize>>,
    pairs: Vec<[u32; 2]>,
    kinds: Vec<u8>,
    params: Vec<[f32; 3]>,
    axes: Vec<[f32; 3]>,
    anchors: Vec<[f32; 4]>,
    positions: Vec<[f32; 3]>,
    velocities: Vec<[f32; 3]>,
    inv_mass: Vec<f32>,
    active_mass: Vec<f32>,
    dynamic: Vec<u8>,
}

impl Joints {
    pub fn new(world: &mut World, bodies: &[Body]) -> Self {
        let mut joints = Self::default();
        let definitions = std::mem::take(&mut world.joints);
        if definitions.is_empty() {
            return joints;
        }
        let blocks: HashMap<_, _> = world
            .blocks
            .iter()
            .enumerate()
            .filter(|(_, b)| !b.id.is_empty())
            .map(|(i, b)| (b.id.as_str(), i))
            .collect();
        let moving: HashMap<_, _> = bodies
            .iter()
            .enumerate()
            .map(|(i, b)| (b.index, i))
            .collect();
        let mut packed = HashMap::new();
        for joint in definitions {
            let Some(&a) = blocks.get(joint.attachment0.as_str()) else {
                world.skipped += 1;
                continue;
            };
            let Some(&b) = blocks.get(joint.attachment1.as_str()) else {
                world.skipped += 1;
                continue;
            };
            if a == b || !(moving.contains_key(&a) || moving.contains_key(&b)) {
                continue;
            }
            if joints.kinds.len() == 1024 {
                world.skipped += 1;
                break;
            }
            let kind = match joint.kind.as_str() {
                "hinge" => CONSTRAINT_HINGE,
                "spring" => CONSTRAINT_SPRING,
                "rope" => CONSTRAINT_ROPE,
                "rod" => CONSTRAINT_ROD,
                _ => CONSTRAINT_WELD,
            };
            let pair = [a, b].map(|index| {
                *packed.entry(index).or_insert_with(|| {
                    let dynamic = moving.get(&index).copied();
                    let body = &world.blocks[index];
                    let packed_index = joints.indices.len() as u32;
                    joints.indices.push(index);
                    joints.dynamic_bodies.push(dynamic);
                    joints.positions.push(body.position().to_array());
                    joints.velocities.push([0.; 3]);
                    let mass = body.transform.determinant().abs().max(0.2);
                    joints
                        .inv_mass
                        .push(if dynamic.is_some() { 1. / mass } else { 0. });
                    joints.active_mass.push(0.);
                    joints.dynamic.push(u8::from(dynamic.is_some()));
                    packed_index
                })
            });
            let anchor = world.blocks[b].position() - world.blocks[a].position();
            joints.pairs.push(pair);
            joints.kinds.push(kind);
            joints.params.push([
                joint.stiffness.clamp(0., 1.),
                joint.damping.clamp(0., 1.),
                joint.rest_length.clamp(0., 512.),
            ]);
            joints
                .axes
                .push([joint.axis.x, joint.axis.y, joint.axis.z].map(|n| n.clamp(-1., 1.)));
            joints.anchors.push(anchor.extend(1.).to_array());
        }
        joints
    }

    pub fn solve(&mut self, world: &mut World, bodies: &mut [Body]) {
        if self.kinds.is_empty() {
            return;
        }
        for (i, &index) in self.indices.iter().enumerate() {
            self.positions[i] = world.blocks[index].position().to_array();
            self.dynamic[i] =
                u8::from(self.dynamic_bodies[i].is_some() && !world.blocks[index].remote_body);
            self.active_mass[i] = self.inv_mass[i] * f32::from(self.dynamic[i]);
            self.velocities[i] = self.dynamic_bodies[i].map_or([0.; 3], |j| bodies[j].velocity);
        }
        solve_constraints(
            self.positions.as_flattened_mut().as_mut_ptr(),
            self.velocities.as_flattened_mut().as_mut_ptr(),
            self.active_mass.as_ptr(),
            self.dynamic.as_ptr(),
            self.indices.len(),
            self.pairs.as_flattened().as_ptr(),
            self.kinds.as_ptr(),
            self.params.as_flattened().as_ptr(),
            self.axes.as_flattened().as_ptr(),
            self.anchors.as_flattened_mut().as_mut_ptr(),
            self.kinds.len(),
            4,
        );
        for (i, &index) in self.indices.iter().enumerate() {
            if let Some(body) = self.dynamic_bodies[i].filter(|_| self.dynamic[i] != 0) {
                let part = &mut world.blocks[index];
                let delta = Vec3::from_array(self.positions[i]) - part.position();
                if delta.is_finite() {
                    part.translate(delta);
                    bodies[body].velocity = self.velocities[i];
                }
            }
        }
    }
}
