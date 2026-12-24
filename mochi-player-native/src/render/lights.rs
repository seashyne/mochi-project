use bytemuck::{Pod, Zeroable};
use glam::{Quat, Vec3};
use serde::Deserialize;

pub const MAX_LIGHTS: usize = 16;

#[derive(Deserialize)]
#[serde(default)]
pub struct Definition {
    kind: String,
    color: String,
    intensity: f32,
    range: f32,
    decay: f32,
    angle: f32,
    penumbra: f32,
    flicker: String,
    enabled: bool,
}

impl Default for Definition {
    fn default() -> Self {
        Self {
            kind: "point".into(),
            color: "#ffd699".into(),
            intensity: 14.,
            range: 24.,
            decay: 1.6,
            angle: 0.6,
            penumbra: 0.35,
            flicker: "none".into(),
            enabled: true,
        }
    }
}

pub struct Light {
    definition: Definition,
    position: Vec3,
    direction: Vec3,
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub(super) struct Uniform {
    position_range: [f32; 4],
    color_energy: [f32; 4],
    direction_cutoff: [f32; 4],
    cone_decay: [f32; 4],
}

impl Light {
    pub fn new(definition: Definition, position: Vec3, rotation: Quat) -> Self {
        Self {
            definition,
            position,
            direction: rotation * Vec3::NEG_Y,
        }
    }

    pub(super) fn uniform(&self, time: f32) -> Uniform {
        let d = &self.definition;
        let base = if d.enabled {
            d.intensity.clamp(0., 200.)
        } else {
            0.
        };
        let gain = match d.flicker.as_str() {
            "candle" => 0.85 + 0.12 * (time * 13.7).sin() + 0.08 * (time * 29.3).sin(),
            "pulse" => 0.55 + 0.45 * (0.5 + 0.5 * (time * 3.2).sin()),
            "strobe" if (time * 12.).sin() > 0.2 => 1.25,
            "strobe" => 0.05,
            _ => 1.,
        };
        let color = super::super::world::color(Some(&d.color), [1., 0.84, 0.6]).map(|v| {
            if v <= 0.04045 {
                v / 12.92
            } else {
                ((v + 0.055) / 1.055).powf(2.4)
            }
        });
        let angle = d.angle.clamp(0.1, 1.5);
        let cutoff = if d.kind == "spot" { angle.cos() } else { -2. };
        Uniform {
            position_range: self.position.extend(d.range.clamp(1., 200.)).to_array(),
            color_energy: Vec3::from_array(color).extend(base * gain).to_array(),
            direction_cutoff: self.direction.extend(cutoff).to_array(),
            cone_decay: [
                (angle * (1. - d.penumbra.clamp(0., 1.))).cos(),
                d.decay.clamp(0., 4.),
                0.,
                0.,
            ],
        }
    }
}

pub(super) fn uniforms(lights: &[Light], time: f32) -> [Uniform; MAX_LIGHTS] {
    let mut entries = [Uniform::zeroed(); MAX_LIGHTS];
    for (slot, light) in entries.iter_mut().zip(lights) {
        *slot = light.uniform(time);
    }
    entries
}
