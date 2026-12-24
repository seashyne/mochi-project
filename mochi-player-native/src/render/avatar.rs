// The six body parts and the wardrobe are baked by tools/bake-avatar.mjs
// from the web builder. Upload the mesh once and animate the pivots on GPU.
use super::{Mat4, Quat, Vec3, Vertex};
use crate::api::avatar::{Asset, Fields, PARTS};
use bytemuck::{Pod, Zeroable};
use serde::Deserialize;
use serde_json::Value;
use std::{io::Read, ops::Range, sync::OnceLock};

#[derive(Deserialize)]
struct Piece {
    start: u32,
    end: u32,
    slot: Option<String>,
    style: Option<String>,
    covers: Vec<String>,
}

#[derive(Deserialize)]
struct Rig {
    pivots: [[f32; 3]; 6],
    colors: [[f32; 3]; 6],
    slots: [String; 8],
    pieces: Vec<Piece>,
    #[serde(skip)]
    vertices: Vec<u8>,
}

fn rig() -> &'static Rig {
    static RIG: OnceLock<Rig> = OnceLock::new();
    RIG.get_or_init(|| {
        let bytes = include_bytes!("../../assets/explorer.zlib");
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&bytes[..])
            .read_to_end(&mut raw)
            .expect("bundled explorer");
        let header = raw.iter().position(|v| *v == b'\n').expect("rig header");
        let mut rig: Rig = serde_json::from_slice(&raw[..header]).expect("rig metadata");
        raw.drain(..=header);
        assert_eq!(
            raw.len(),
            rig.pieces.last().unwrap().end as usize * size_of::<Vertex>()
        );
        rig.vertices = raw;
        rig
    })
}

pub(super) fn vertices() -> &'static [u8] {
    &rig().vertices
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub(super) struct Pose {
    bones: [[[f32; 4]; 4]; 6],
    colors: [[f32; 4]; 14],
    feet: [f32; 4],
}

pub struct Look<'a> {
    colors: [[f32; 4]; 14],
    styles: [Option<&'a str>; 8],
}

fn color(text: &str) -> Option<[f32; 3]> {
    crate::api::avatar::rgb(text).map(|v| v.map(|c| c as f32 / 255.))
}
impl<'a> Look<'a> {
    pub fn new(saved: Option<&Fields>, edits: Option<&Fields>, assets: &'a [Asset]) -> Self {
        let field = |key: &str| {
            edits
                .and_then(|m| m.get(key))
                .or_else(|| saved.and_then(|m| m.get(key)))
                .and_then(Value::as_str)
        };
        let rig = rig();
        let mut colors = [[1.; 4]; 14];
        for (i, key) in PARTS.iter().enumerate() {
            colors[i][..3].copy_from_slice(&field(key).and_then(color).unwrap_or(rig.colors[i]));
        }
        let styles = std::array::from_fn(|i| {
            let kind = &rig.slots[i];
            let id = field(&format!("{kind}Id"))?;
            let asset = assets.iter().find(|a| a.id == id && a.kind == *kind)?;
            let style = asset.style.as_str();
            if !rig
                .pieces
                .iter()
                .any(|p| p.slot.as_ref() == Some(kind) && p.style.as_deref() == Some(style))
            {
                return None;
            }
            colors[6 + i][..3].copy_from_slice(
                &asset
                    .color
                    .as_deref()
                    .and_then(color)
                    .unwrap_or([0., 162. / 255., 1.]),
            );
            Some(style)
        });
        Self { colors, styles }
    }

    pub(super) fn ranges(&self) -> Vec<Range<u32>> {
        let rig = rig();
        let active = |slot: &str| {
            rig.slots
                .iter()
                .position(|s| s == slot)
                .and_then(|i| self.styles[i])
        };
        let mut ranges: Vec<Range<u32>> = Vec::new();
        for p in &rig.pieces {
            if p.covers.iter().any(|s| active(s).is_some())
                || p.slot.as_deref().and_then(active) != p.style.as_deref()
            {
                continue;
            }
            if let Some(last) = ranges.last_mut().filter(|r| r.end == p.start) {
                last.end = p.end
            } else {
                ranges.push(p.start..p.end)
            }
        }
        ranges
    }

    // Same walk, jump and idle pivots as avatarLocomotion.ts.
    pub(super) fn pose(
        &self,
        feet: Vec3,
        facing: f32,
        stride: f32,
        jumping: bool,
        time: f32,
        scale: f32,
    ) -> Pose {
        let root = Mat4::from_scale_rotation_translation(
            Vec3::splat(0.75 * scale),
            Quat::from_rotation_y(facing),
            feet,
        );
        let breath = (time * 2.2).sin();
        let walking = stride != 0.;
        let swing = stride.sin() * 0.48;
        let mut angles = [[0.; 3]; 6];
        let lift = if jumping {
            angles[0][0] = -0.05;
            angles[1][0] = -0.06;
            angles[2] = [-std::f32::consts::PI * 0.7, 0., -0.18];
            angles[3] = [angles[2][0], 0., 0.18];
            angles[4][0] = 0.3;
            angles[5][0] = 0.3;
            0.04
        } else if walking {
            angles[0][1] = -stride.sin() * 0.0315;
            angles[1] = [0.06, stride.sin() * 0.07, 0.];
            angles[2] = [-swing, 0., -0.07];
            angles[3] = [swing, 0., 0.07];
            angles[4][0] = swing;
            angles[5][0] = -swing;
            stride.sin().abs() * 0.045
        } else {
            angles[0] = [breath * 0.015, (time * 0.9).sin() * 0.03, 0.];
            angles[2][2] = -0.045 - breath * 0.016;
            angles[3][2] = -angles[2][2];
            breath * 0.014
        };
        let bones = std::array::from_fn(|i| {
            let [x, y, z] = angles[i];
            let mut position = Vec3::from_array(rig().pivots[i]);
            if i < 4 {
                position.y += lift
            }
            (root
                * Mat4::from_rotation_translation(
                    Quat::from_euler(glam::EulerRot::XYZ, x, y, z),
                    position,
                ))
            .to_cols_array_2d()
        });
        Pose {
            bones,
            colors: self.colors,
            feet: feet.extend(scale).to_array(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn edits_are_previewed_without_changing_saved_appearance() {
        let saved = Fields::from_iter([("torsoColor".into(), Value::from("#0f0"))]);
        let edits = Fields::from_iter([("torsoColor".into(), Value::from("#ff0000"))]);
        assert_eq!(
            Look::new(Some(&saved), Some(&edits), &[]).colors[1],
            [1., 0., 0., 1.]
        );
        assert_eq!(
            Look::new(Some(&saved), None, &[]).colors[1],
            [0., 1., 0., 1.]
        );
    }
    #[test]
    fn equipped_hat_covers_default_hair_and_only_draws_selected_style() {
        let assets = [Asset {
            id: "cap".into(),
            name: "Cap".into(),
            kind: "hat".into(),
            style: "cap".into(),
            color: None,
        }];
        let saved = Fields::from_iter([("hatId".into(), Value::from("cap"))]);
        let draw = Look::new(Some(&saved), None, &assets).ranges();
        for p in &rig().pieces {
            let visible = draw.iter().any(|r| r.contains(&p.start));
            assert_eq!(
                visible,
                !p.covers.iter().any(|s| s == "hat")
                    && (p.slot.is_none() || p.style.as_deref() == Some("cap"))
            );
            assert!(
                p.end as usize * size_of::<Vertex>() <= vertices().len()
                    && (p.end - p.start).is_multiple_of(3)
            );
        }
    }
}
