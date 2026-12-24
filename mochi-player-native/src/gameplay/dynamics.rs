mod joints;
use crate::{
    physics::{self, Collider},
    play::STEP,
    world::World,
};
use glam::Vec3;
pub use joints::Definition;
use mochi_kernel::physics_primitives::integrate_body;

pub(super) struct Bodies {
    parts: Vec<Body>,
    joints: joints::Joints,
    registered: usize,
}

struct Body {
    index: usize,
    velocity: [f32; 3],
}

impl Bodies {
    pub fn new(world: &mut World) -> Self {
        let mut bodies = Vec::new();
        for (index, _) in world
            .blocks
            .iter_mut()
            .enumerate()
            .filter(|(_, b)| b.dynamic)
        {
            if bodies.len() == 512 {
                world.skipped += 1;
                continue;
            }
            bodies.push(Body {
                index,
                velocity: [0.; 3],
            });
        }
        Self {
            joints: joints::Joints::new(world, &bodies),
            parts: bodies,
            registered: world.blocks.len(),
        }
    }

    pub fn step(&mut self, world: &mut World) -> impl Iterator<Item = usize> + '_ {
        self.parts.extend(
            (self.registered..world.blocks.len())
                .filter(|&index| world.blocks[index].dynamic)
                .map(|index| Body {
                    index,
                    velocity: [0.; 3],
                }),
        );
        self.registered = world.blocks.len();
        for body in &mut self.parts {
            let block = &world.blocks[body.index];
            if !block.dynamic || block.remote_body {
                body.velocity = [0.; 3];
                continue;
            }
            let mut pos = block.position().to_array();
            integrate_body(
                pos.as_mut_ptr(),
                body.velocity.as_mut_ptr(),
                0.,
                -world.gravity,
                0.,
                STEP,
                0.05,
            );
            let mut velocity = Vec3::from_array(body.velocity);
            let mut remaining = STEP;
            for _ in 0..4 {
                let block = &world.blocks[body.index];
                let travel = velocity * remaining;
                if travel.length_squared() < 1e-12 {
                    break;
                }
                let hit = block
                    .solid
                    .then(|| physics::sweep(world, Collider::part(block), travel, Some(body.index)))
                    .flatten();
                let Some(hit) = hit else {
                    world.blocks[body.index].translate(travel);
                    break;
                };
                let obstacle = &world.blocks[hit.index];
                let closing = velocity.dot(hit.normal);
                let bounce = if closing > 0.75 {
                    block.restitution.min(obstacle.restitution)
                } else {
                    0.
                };
                let tangent = velocity - closing * hit.normal;
                let friction = (block.friction * obstacle.friction).sqrt();
                let drag = (friction * closing * (1. + bounce)).min(tangent.length());
                velocity =
                    tangent - tangent.normalize_or_zero() * drag - hit.normal * (closing * bounce);
                world.blocks[body.index].translate(travel * hit.fraction - hit.normal * 0.00002);
                remaining *= 1. - hit.fraction;
            }
            body.velocity = velocity.to_array();
        }
        self.joints.solve(world, &mut self.parts);
        self.parts.iter().map(|body| body.index)
    }
}
