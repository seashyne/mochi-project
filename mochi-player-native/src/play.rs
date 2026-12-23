use crate::world::{Block, World};
use glam::{Mat4, Vec2, Vec3};
use mochi_kernel::physics_raycast::ray_intersect_aabb;

const STEP: f32 = 1.0 / 60.0;
const HEIGHT: f32 = 2.13;
const RADIUS: f32 = 0.34;

#[derive(Default)]
pub struct Input {
    pub movement: Vec2,
    pub orbit: Vec2,
    pub zoom: f32,
    pub jump: bool,
    pub sprint: bool,
}

pub struct Player {
    pub feet: Vec3,
    pub facing: f32,
    pub stride: f32,
    pub shift_lock: bool,
    yaw: f32,
    pitch: f32,
    distance: f32,
    velocity: Vec3,
    grounded: bool,
    accumulator: f32,
    pending_jump: bool,
}

impl Player {
    pub fn new(world: &World) -> Self {
        Self {
            feet: world.spawn,
            facing: 0.0,
            stride: 0.0,
            shift_lock: false,
            yaw: 0.0,
            pitch: 0.38,
            distance: 8.0_f32.clamp(world.min_zoom, world.max_zoom),
            velocity: Vec3::ZERO,
            grounded: false,
            accumulator: 0.0,
            pending_jump: false,
        }
    }

    pub fn reset(&mut self, world: &World) {
        self.feet = world.spawn;
        self.velocity = Vec3::ZERO;
        self.grounded = false;
        self.pending_jump = false;
    }

    fn basis(&self) -> (Vec3, Vec3) {
        let (sin, cos) = self.yaw.sin_cos();
        (Vec3::new(sin, 0.0, cos), Vec3::new(-cos, 0.0, sin))
    }

    pub fn advance(
        &mut self,
        world: &World,
        input: Input,
        elapsed: f32,
        sensitivity: f32,
        invert_y: bool,
    ) {
        self.yaw = (self.yaw - input.orbit.x * sensitivity).rem_euclid(std::f32::consts::TAU);
        let direction = if invert_y { -1.0 } else { 1.0 };
        self.pitch = (self.pitch + direction * input.orbit.y * sensitivity).clamp(-0.55, 1.42);
        self.distance = (self.distance + input.zoom).clamp(world.min_zoom, world.max_zoom);
        let (forward, right) = self.basis();
        let movement = input.movement.clamp_length_max(1.0);
        let speed = world.walk * if input.sprint { world.sprint } else { 1.0 };
        let target = (right * movement.x + forward * movement.y) * speed;
        if self.shift_lock {
            self.facing = self.yaw;
        } else if target.length_squared() > 0.01 {
            self.facing = target.x.atan2(target.z);
        }

        self.pending_jump |= input.jump;
        self.accumulator += elapsed.clamp(0.0, 0.1);
        while self.accumulator >= STEP {
            self.accumulator -= STEP;
            self.step(world, target);
        }
    }

    fn step(&mut self, world: &World, target: Vec3) {
        let gain = if self.grounded { 0.38 } else { 0.17 };
        self.velocity.x += (target.x - self.velocity.x) * gain;
        self.velocity.z += (target.z - self.velocity.z) * gain;
        if self.pending_jump && self.grounded {
            self.velocity.y = world.jump;
            self.grounded = false;
        }
        self.pending_jump = false;
        self.velocity.y -= world.gravity * STEP;

        self.slide(world, 0, RADIUS);
        self.slide(world, 2, RADIUS);
        self.grounded = false;
        self.slide(world, 1, 0.0);
        let horizontal = self.velocity.x.hypot(self.velocity.z);
        self.stride = if self.grounded && horizontal > 0.15 {
            (self.stride + horizontal * STEP * 1.8).rem_euclid(std::f32::consts::TAU)
        } else {
            0.0
        };
        if self.feet.y < world.fall
            || world
                .blocks
                .iter()
                .any(|b| b.hazard && self.overlaps(b, self.feet))
        {
            self.reset(world);
        }
    }

    fn overlaps(&self, block: &Block, feet: Vec3) -> bool {
        let min = feet - Vec3::new(RADIUS, 0.0, RADIUS);
        let max = feet + Vec3::new(RADIUS, HEIGHT, RADIUS);
        min.cmplt(block.max).all() && max.cmpgt(block.min).all()
    }

    fn slide(&mut self, world: &World, axis: usize, horizontal_radius: f32) {
        let travel = self.velocity[axis] * STEP;
        if travel == 0.0 {
            return;
        }
        let mut next = self.feet;
        next[axis] += travel;
        for block in world.blocks.iter().filter(|b| b.solid && !b.hazard) {
            if !self.overlaps(block, next) {
                continue;
            }
            let top_extent = if axis == 1 { HEIGHT } else { horizontal_radius };
            if travel < 0.0 {
                let face = block.max[axis] + horizontal_radius;
                if self.feet[axis] >= face - 0.002 {
                    next[axis] = face;
                    self.velocity[axis] = 0.0;
                    self.grounded |= axis == 1;
                }
            } else {
                let face = block.min[axis] - top_extent;
                if self.feet[axis] <= face + 0.002 {
                    next[axis] = face;
                    self.velocity[axis] = 0.0;
                }
            }
        }
        self.feet = next;
    }

    pub fn camera(&self, world: &World, aspect: f32) -> (Mat4, Vec3) {
        let (forward, right) = self.basis();
        let mut target = self.feet + Vec3::Y * 1.42;
        if self.shift_lock {
            target += right * ray_clearance(world, target, right, 0.85);
        }
        let direction = -forward * self.pitch.cos() + Vec3::Y * self.pitch.sin();
        let distance = ray_clearance(world, target, direction, self.distance).max(0.08);
        let position = target + direction * distance;
        let view = glam::camera::rh::view::look_at_mat4(position, target, Vec3::Y);
        (
            glam::camera::rh::proj::directx::perspective(
                58_f32.to_radians(),
                aspect.max(0.01),
                0.045,
                800.0,
            ) * view,
            position,
        )
    }
}

fn ray_clearance(world: &World, origin: Vec3, direction: Vec3, mut distance: f32) -> f32 {
    for block in world.blocks.iter().filter(|b| b.solid) {
        let hit = ray_intersect_aabb(
            origin.x,
            origin.y,
            origin.z,
            direction.x,
            direction.y,
            direction.z,
            block.min.x,
            block.min.y,
            block.min.z,
            block.max.x,
            block.max.y,
            block.max.z,
            distance,
        );
        if hit >= 0.0 {
            distance = (hit - 0.12).max(0.0);
        }
    }
    distance
}
