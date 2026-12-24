mod manifest;
mod material;
pub mod terrain;
use crate::environment::Environment;
use glam::{EulerRot, Mat4, Quat, Vec3};
pub use material::color;
use material::Surface;
use serde::Deserialize;

#[derive(Deserialize)]
pub struct CsgMesh {
    pub positions: Vec<f32>,
    #[serde(default)]
    pub normals: Vec<f32>,
}

pub enum Shape {
    Box,
    Sphere,
    Cylinder,
    Coin,
    Spawn,
    JumpPad,
    Ramp,
    CornerWedge,
    Truss,
    Seat { vehicle: bool },
    Csg(CsgMesh),
    Model(String),
    Terrain(Box<terrain::Grid>),
}

pub struct Block {
    pub id: String,
    pub name: String,
    pub visible: bool,
    pub can_touch: bool,
    pub trigger: Option<Trigger>,
    pub dynamic: bool,
    pub remote_body: bool,
    pub offset: Vec3,
    pub animated: Mat4,
    pub bones: std::collections::BTreeMap<String, Mat4>,
    pub model_animation: Option<usize>,
    pub shape: Shape,
    pub opacity: f32,
    pub cast_shadow: bool,
    pub surface: Surface,
    pub transform: Mat4,
    pub color: [f32; 3],
    pub bounds_origin: (Vec3, Vec3),
    pub min: Vec3,
    pub max: Vec3,
    pub solid: bool,
    pub hazard: bool,
    pub friction: f32,
    pub restitution: f32,
}

pub struct World {
    pub title: String,
    pub environment: Environment,
    pub sky_unavailable: bool,
    pub blocks: Vec<Block>,
    pub runtime_from: usize,
    pub runtime_revision: u64,
    pub animation_time: f32,
    pub skipped: usize,
    pub scripts: Vec<Script>,
    pub modules: Vec<Module>,
    pub joints: Vec<crate::gameplay::dynamics::Definition>,
    pub lights: Vec<crate::render::lights::Light>,
    pub sounds: Vec<crate::audio::Emitter>,
    pub clips: Vec<crate::animation::Clip>,
    pub model_nodes: std::collections::BTreeMap<usize, std::collections::BTreeMap<String, Mat4>>,
    pub animation_graph: Option<crate::animation::Graph>,
    pub spawn: Vec3,
    pub has_spawn: bool,
    pub gravity: f32,
    pub avatar_scale: f32,
    pub walk: f32,
    pub sprint: f32,
    pub jump: f32,
    pub fall: f32,
    pub min_zoom: f32,
    pub max_zoom: f32,
    pub can_shift_lock: bool,
    pub first_person: bool,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Trigger {
    Coin,
    JumpPad,
    Hazard,
}

pub struct Script {
    pub part: Option<usize>,
    pub name: String,
    pub source: String,
}

pub struct Module {
    pub id: String,
    pub name: String,
    pub source: String,
}

impl Block {
    pub fn position(&self) -> Vec3 {
        self.animated.w_axis.truncate() + self.offset
    }

    pub fn render_delta(&self) -> Mat4 {
        if self.transform == self.animated {
            Mat4::from_translation(self.offset)
        } else {
            Mat4::from_translation(self.offset) * self.animated * self.transform.inverse()
        }
    }

    pub fn animate(&mut self, next: Mat4) {
        self.animated = next;
        let (lo, hi) = self.bounds_origin;
        let delta = self.render_delta();
        let center = delta.transform_point3((lo + hi) * 0.5);
        let half = (hi - lo) * 0.5;
        let extent = delta.x_axis.truncate().abs() * half.x
            + delta.y_axis.truncate().abs() * half.y
            + delta.z_axis.truncate().abs() * half.z;
        self.min = center - extent;
        self.max = center + extent;
    }

    pub fn translate(&mut self, delta: Vec3) {
        self.offset += delta;
        self.min += delta;
        self.max += delta;
    }
}
