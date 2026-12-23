use super::{cuboid, Mat4, Quat, Vec3, Vertex, AVATAR_VERTICES};
use crate::api::avatar::{Asset, Fields, PARTS};
use serde_json::Value;

type Color = [f32; 3];
pub struct Look<'a> {
    colors: [Color; 6],
    assets: &'a [Asset],
    saved: Option<&'a Fields>,
    edits: Option<&'a Fields>,
}
impl<'a> Look<'a> {
    pub fn new(saved: Option<&'a Fields>, edits: Option<&'a Fields>, assets: &'a [Asset]) -> Self {
        let mut look = Self {
            colors: [
                [0.98, 0.75, 0.35],
                [0.23, 0.47, 0.95],
                [0.23, 0.47, 0.95],
                [0.23, 0.47, 0.95],
                [0.15, 0.18, 0.30],
                [0.15, 0.18, 0.30],
            ],
            saved,
            edits,
            assets,
        };
        for (i, key) in PARTS.iter().enumerate() {
            if let Some(c) = look.field(key).and_then(color) {
                look.colors[i] = c;
            }
        }
        look
    }
    fn field(&self, key: &str) -> Option<&str> {
        self.edits
            .and_then(|m| m.get(key))
            .or_else(|| self.saved.and_then(|m| m.get(key)))
            .and_then(Value::as_str)
    }
    fn asset(&self, kind: &str) -> Option<(&str, Color)> {
        let id = self.field(&format!("{kind}Id"))?;
        let a = self.assets.iter().find(|a| a.id == id && a.kind == kind)?;
        Some((&a.style, color(a.color.as_deref()?)?))
    }
}
fn color(text: &str) -> Option<Color> {
    crate::api::avatar::rgb(text).map(|v| v.map(|c| c as f32 / 255.))
}

pub(super) fn vertices(feet: Vec3, facing: f32, stride: f32, look: &Look<'_>) -> Vec<Vertex> {
    let root = Mat4::from_rotation_translation(Quat::from_rotation_y(facing), feet);
    let [skin, torso, left_arm, right_arm, left_leg, right_leg] = look.colors;
    let jacket = look.asset("shirt").map(|(_, c)| c);
    let trousers = look.asset("pants").map(|(_, c)| c);
    let hair = look
        .asset("hair")
        .map(|(_, c)| c)
        .unwrap_or([0.24, 0.14, 0.13]);
    let dark = [0.10, 0.09, 0.15];
    let white = [0.95, 0.96, 1.];
    let mut out = Vec::with_capacity(AVATAR_VERTICES as usize);
    let mut part = |parent: Mat4, p: [f32; 3], s: [f32; 3], angle: f32, col: Color| {
        cuboid(
            &mut out,
            parent
                * Mat4::from_scale_rotation_translation(
                    s.into(),
                    Quat::from_rotation_z(angle),
                    p.into(),
                ),
            col,
        );
    };
    part(
        root,
        [0., 1.25, 0.],
        [0.68, 0.66, 0.37],
        0.,
        jacket.unwrap_or(torso),
    );
    part(root, [0., 1.79, 0.], [0.49, 0.48, 0.48], 0., skin);
    part(root, [0., 2.02, -0.035], [0.55, 0.16, 0.55], 0., hair);
    part(
        root,
        [0., 1.54, 0.04],
        [0.70, 0.10, 0.43],
        0.,
        [0.95, 0.42, 0.31],
    );
    part(root, [0., 1.22, 0.19], [0.025, 0.54, 0.02], 0., white);
    part(root, [0., 1.69, 0.245], [0.095, 0.018, 0.013], 0., dark);
    if let Some((_, belt)) = look.asset("waist") {
        part(root, [0., 0.96, 0.], [0.70, 0.09, 0.39], 0., belt);
    }
    if let Some((style, c)) = look.asset("back") {
        if style == "pack" {
            part(root, [0., 1.21, -0.29], [0.52, 0.60, 0.27], 0., c);
        }
        if style == "katana" {
            part(root, [0., 1.20, -0.29], [0.085, 1.65, 0.11], 0.70, c);
        }
    }
    if let Some((style, c)) = look.asset("hat") {
        match style {
            "cap" | "beanie" | "crown" => {
                part(root, [0., 2.11, 0.], [0.60, 0.17, 0.57], 0., c);
                if style == "cap" {
                    part(root, [0., 2.04, 0.31], [0.53, 0.045, 0.24], 0., c);
                }
                if style == "crown" {
                    part(root, [0., 2.22, 0.24], [0.11, 0.15, 0.08], 0., c);
                }
            }
            "halo" => {
                for i in 0..10 {
                    part(
                        root * Mat4::from_rotation_y(i as f32 * std::f32::consts::TAU / 10.),
                        [0., 2.25, 0.29],
                        [0.20, 0.05, 0.045],
                        0.,
                        c,
                    );
                }
            }
            _ => {}
        }
    }
    for side in [-1., 1.] {
        let swing = side * stride.sin() * 0.48;
        let hip = root
            * Mat4::from_rotation_translation(
                Quat::from_rotation_x(swing),
                Vec3::new(side * 0.19, 0.94, 0.),
            );
        let shoulder = root
            * Mat4::from_rotation_translation(
                Quat::from_rotation_x(-swing),
                Vec3::new(side * 0.45, 1.49, 0.),
            );
        let arm = if side > 0. { left_arm } else { right_arm };
        let leg = if side > 0. { left_leg } else { right_leg };
        part(
            hip,
            [0., -0.42, 0.],
            [0.29, 0.81, 0.30],
            0.,
            trousers.unwrap_or(leg),
        );
        part(hip, [0., -0.85, 0.077], [0.31, 0.18, 0.48], 0., white);
        part(hip, [0., -0.91, 0.08], [0.32, 0.055, 0.49], 0., dark);
        part(
            shoulder,
            [0., -0.21, 0.],
            [0.19, 0.52, 0.25],
            0.,
            jacket.unwrap_or(arm),
        );
        part(shoulder, [0., -0.52, 0.], [0.17, 0.14, 0.24], 0., arm);
        if let Some((_, c)) = look.asset("wrist") {
            part(shoulder, [0., -0.43, 0.], [0.21, 0.08, 0.26], 0., c);
        }
        part(
            root,
            [side * 0.1, 1.81, 0.244],
            [0.041, 0.076, 0.02],
            0.,
            dark,
        );
        part(
            root,
            [side * 0.061, 1.703, 0.246],
            [0.042, 0.018, 0.014],
            side * 0.68,
            dark,
        );
        part(
            root,
            [side * 0.15, 2.04, 0.11],
            [0.23, 0.16, 0.33],
            side * 0.37,
            hair,
        );
        if let Some((_, c)) = look.asset("face") {
            part(
                root,
                [side * 0.108, 1.81, 0.272],
                [0.212, 0.11, 0.04],
                0.,
                c,
            );
        }
        if let Some((style, c)) = look.asset("hat") {
            if style == "horns" || style == "crown" {
                part(
                    root,
                    [side * 0.24, 2.17, 0.14],
                    [0.10, 0.23, 0.11],
                    -side * 0.35,
                    c,
                );
            }
        }
        if let Some(("wings", c)) = look.asset("back") {
            part(
                root,
                [side * 0.58, 1.39, -0.25],
                [0.45, 0.87, 0.15],
                -side * 0.62,
                c,
            );
        }
    }
    debug_assert!(out.len() <= AVATAR_VERTICES as usize);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn edits_are_previewed_without_changing_saved_appearance() {
        let saved = Fields::from_iter([("torsoColor".into(), Value::from("#0f0"))]);
        let edits = Fields::from_iter([("torsoColor".into(), Value::from("#ff0000"))]);
        let mesh = |draft| vertices(Vec3::ZERO, 0., 0., &Look::new(Some(&saved), draft, &[]));
        assert_eq!(mesh(Some(&edits))[0].color, [1., 0., 0.]);
        assert_eq!(mesh(None)[0].color, [0., 1., 0.]);
    }
}
