// Authoritative 60 Hz Rigid-Body Physics Pool backed by mochi-kernel.
// Simulates unanchored parts, projectiles, and dynamic props with gravity,
// AABB collision against solid world geometry, sleeping, and dirty delta output.

use crate::protocol::BodyDeltaEntry;
use crate::world::SolidBox;
use mochi_kernel::physics_primitives::{integrate_body, test_aabb_aabb};

const GRAVITY: f32 = -24.0;
const LINEAR_DAMPING: f32 = 0.4;
const RESTITUTION: f32 = 0.35;
const SLEEP_EPS: f32 = 0.002;
const MAX_DYNAMIC_BODIES: usize = 512;

#[derive(Clone, Debug)]
pub struct DynamicBody {
    pub id: String,
    pub pos: [f32; 3],
    pub vel: [f32; 3],
    pub half: [f32; 3],
    pub ry: f32,
    pub ang_vel_y: f32,
    pub mass: f32,
    pub sleeping: bool,
}

#[derive(Default)]
pub struct RigidBodyPool {
    bodies: Vec<DynamicBody>,
}

impl RigidBodyPool {
    pub fn len(&self) -> usize {
        self.bodies.len()
    }

    pub fn spawn(&mut self, id: impl Into<String>, pos: [f32; 3], half: [f32; 3], mass: f32) {
        if self.bodies.len() >= MAX_DYNAMIC_BODIES {
            return;
        }
        let id_str = id.into();
        self.bodies.retain(|b| b.id != id_str);
        self.bodies.push(DynamicBody {
            id: id_str,
            pos,
            vel: [0.0; 3],
            half: [half[0].max(0.05), half[1].max(0.05), half[2].max(0.05)],
            ry: 0.0,
            ang_vel_y: 0.0,
            mass: mass.max(0.1),
            sleeping: false,
        });
    }

    pub fn apply_impulse(&mut self, id: &str, impulse: [f32; 3]) -> bool {
        if let Some(body) = self.bodies.iter_mut().find(|b| b.id == id) {
            let inv_m = 1.0 / body.mass;
            body.vel[0] += (impulse[0] * inv_m).clamp(-60.0, 60.0);
            body.vel[1] += (impulse[1] * inv_m).clamp(-60.0, 60.0);
            body.vel[2] += (impulse[2] * inv_m).clamp(-60.0, 60.0);
            body.sleeping = false;
            return true;
        }
        false
    }

    pub fn remove(&mut self, id: &str) {
        self.bodies.retain(|b| b.id != id);
    }

    pub fn get(&self, id: &str) -> Option<&DynamicBody> {
        self.bodies.iter().find(|b| b.id == id)
    }

    /// Steps all active dynamic bodies at fixed 60 Hz using mochi-kernel::integrate_body
    /// and returns only bodies whose transform changed significantly this tick.
    pub fn step(&mut self, dt: f32, statics: &[SolidBox]) -> Vec<BodyDeltaEntry> {
        let mut dirty = Vec::new();
        for body in &mut self.bodies {
            if body.sleeping {
                continue;
            }
            let prev = body.pos;
            integrate_body(
                body.pos.as_mut_ptr(),
                body.vel.as_mut_ptr(),
                0.0,
                GRAVITY,
                0.0,
                dt,
                LINEAR_DAMPING,
            );
            body.ry = (body.ry + body.ang_vel_y * dt) % std::f32::consts::TAU;

            // Resolve AABB contacts against static world colliders
            for col in statics {
                let bmin = [body.pos[0] - body.half[0], body.pos[1] - body.half[1], body.pos[2] - body.half[2]];
                let bmax = [body.pos[0] + body.half[0], body.pos[1] + body.half[1], body.pos[2] + body.half[2]];
                let hit = test_aabb_aabb(
                    bmin[0], bmin[1], bmin[2], bmax[0], bmax[1], bmax[2],
                    col.min[0], col.min[1], col.min[2], col.max[0], col.max[1], col.max[2],
                );
                if hit == 0 {
                    continue;
                }
                let ox = (bmax[0].min(col.max[0]) - bmin[0].max(col.min[0])).max(0.0);
                let oy = (bmax[1].min(col.max[1]) - bmin[1].max(col.min[1])).max(0.0);
                let oz = (bmax[2].min(col.max[2]) - bmin[2].max(col.min[2])).max(0.0);
                if oy <= ox && oy <= oz {
                    let sign = if body.pos[1] >= (col.min[1] + col.max[1]) * 0.5 { 1.0 } else { -1.0 };
                    body.pos[1] += sign * oy;
                    if body.vel[1] * sign < 0.0 {
                        body.vel[1] = if body.vel[1].abs() > 1.5 { -body.vel[1] * RESTITUTION } else { 0.0 };
                    }
                    body.vel[0] *= 0.88;
                    body.vel[2] *= 0.88;
                } else if ox <= oz {
                    let sign = if body.pos[0] >= (col.min[0] + col.max[0]) * 0.5 { 1.0 } else { -1.0 };
                    body.pos[0] += sign * ox;
                    if body.vel[0] * sign < 0.0 {
                        body.vel[0] = -body.vel[0] * RESTITUTION;
                    }
                } else {
                    let sign = if body.pos[2] >= (col.min[2] + col.max[2]) * 0.5 { 1.0 } else { -1.0 };
                    body.pos[2] += sign * oz;
                    if body.vel[2] * sign < 0.0 {
                        body.vel[2] = -body.vel[2] * RESTITUTION;
                    }
                }
            }

            let moved = (body.pos[0] - prev[0]).abs() + (body.pos[1] - prev[1]).abs() + (body.pos[2] - prev[2]).abs();
            let speed = (body.vel[0] * body.vel[0] + body.vel[1] * body.vel[1] + body.vel[2] * body.vel[2]).sqrt();
            if moved < SLEEP_EPS && speed < 0.05 {
                body.vel = [0.0; 3];
                body.sleeping = true;
            } else {
                dirty.push(BodyDeltaEntry {
                    id: body.id.clone(),
                    x: body.pos[0],
                    y: body.pos[1],
                    z: body.pos[2],
                    ry: body.ry,
                });
            }
        }
        dirty
    }
}
