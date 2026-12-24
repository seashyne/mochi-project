use crate::world::{Block, Shape, World};
use glam::{EulerRot, Quat, Vec3};

#[derive(Clone, Copy)]
pub struct Collider {
    kind: f64,
    half: Vec3,
    center: Vec3,
    rotation: Quat,
}

pub struct Contact {
    pub index: usize,
    pub fraction: f32,
    pub normal: Vec3,
}

impl Collider {
    pub fn part(block: &Block) -> Self {
        let (scale, rotation, _) = block.animated.to_scale_rotation_translation();
        let half = (scale.abs() * 0.5).max(Vec3::splat(0.05));
        let center = block.position();
        match block.shape {
            Shape::Sphere => Self {
                kind: 0.,
                half: Vec3::splat(half.max_element().max(0.1)),
                center,
                rotation: Quat::IDENTITY,
            },
            Shape::Cylinder | Shape::Spawn => Self {
                kind: 2.,
                half: half.max(Vec3::splat(0.1)),
                center,
                rotation,
            },
            Shape::Ramp => Self {
                kind: 1.,
                half: Vec3::new(half.x.hypot(half.y), 0.15, half.z),
                center,
                rotation: rotation * Quat::from_rotation_z(half.y.atan2(half.x)),
            },
            Shape::Model(_) | Shape::Csg(_) | Shape::Terrain(_) => Self {
                kind: 1.,
                half: ((block.max - block.min) * 0.5).max(Vec3::splat(0.05)),
                center: (block.min + block.max) * 0.5,
                rotation: Quat::IDENTITY,
            },
            _ => Self {
                kind: 1.,
                half,
                center,
                rotation,
            },
        }
    }

    pub fn player(feet: Vec3, radius: f32, height: f32) -> Self {
        Self {
            kind: 1.,
            half: Vec3::new(radius, height * 0.5, radius),
            center: feet + Vec3::Y * (height * 0.5),
            rotation: Quat::IDENTITY,
        }
    }

    fn extent(self) -> Vec3 {
        (self.rotation * Vec3::X).abs() * self.half.x
            + (self.rotation * Vec3::Y).abs() * self.half.y
            + (self.rotation * Vec3::Z).abs() * self.half.z
    }

    fn write(self, travel: Vec3, to: &mut [f64]) {
        let (rx, ry, rz) = self.rotation.to_euler(EulerRot::XYZ);
        to[0] = self.kind;
        for (index, v) in [self.half, self.center, travel, Vec3::new(rx, ry, rz)]
            .into_iter()
            .enumerate()
        {
            let start = 1 + index * 3;
            to[start..start + 3].copy_from_slice(&v.to_array().map(f64::from));
        }
    }

    fn axis_aligned(self) -> bool {
        self.kind == 1. && self.rotation.xyz().length_squared() < 1e-12
    }
}

// The axis-aligned case can return an exact resting face without running a
// simplex against coplanar floor tiles every frame.
fn box_cast(source: Collider, target: Collider, travel: Vec3) -> Option<(f32, Vec3)> {
    let offset = source.center - target.center;
    let extent = source.half + target.half;
    let mut entry = f32::NEG_INFINITY;
    let mut exit = 1_f32;
    let mut normal = Vec3::ZERO;
    for axis in 0..3 {
        let delta = travel[axis];
        let distance = offset[axis];
        let edge = extent[axis];
        if delta.abs() < 1e-7 {
            if distance.abs() >= edge - 1e-6 {
                return None;
            }
            continue;
        }
        let before = (-edge - distance) / delta;
        let after = (edge - distance) / delta;
        let first = before.min(after);
        if first > entry {
            entry = first;
            normal = Vec3::ZERO;
            normal[axis] = delta.signum();
        }
        exit = exit.min(before.max(after));
        if entry > exit {
            return None;
        }
    }
    let depth = entry * travel.dot(normal);
    (entry <= 1. && exit >= 0. && depth >= -0.00001).then(|| (entry.max(0.), normal))
}

pub fn sweep(
    world: &World,
    shape: Collider,
    travel: Vec3,
    ignore: Option<usize>,
) -> Option<Contact> {
    let extent = shape.extent() + Vec3::splat(0.002);
    let end = shape.center + travel;
    let low = shape.center.min(end) - extent;
    let high = shape.center.max(end) + extent;
    let mut pair = [0.; 32];
    shape.write(travel, &mut pair[..16]);
    let mut nearest: Option<Contact> = None;
    for (index, part) in world.blocks.iter().enumerate() {
        if Some(index) == ignore || !part.solid || part.hazard {
            continue;
        }
        // A ramp's slanted surface extends a little outside the visual mesh.
        let pad = if matches!(
            part.shape,
            Shape::Ramp | Shape::Sphere | Shape::Cylinder | Shape::Spawn
        ) {
            Vec3::splat(0.16) + Vec3::splat((part.max - part.min).max_element() * 0.5)
        } else {
            Vec3::ZERO
        };
        if low.cmpgt(part.max + pad).any() || high.cmplt(part.min - pad).any() {
            continue;
        }
        let target = Collider::part(part);
        let extent = target.extent();
        if low.cmpgt(target.center + extent).any() || high.cmplt(target.center - extent).any() {
            continue;
        }
        let result = if shape.axis_aligned() && target.axis_aligned() {
            box_cast(shape, target, travel)
        } else {
            target.write(Vec3::ZERO, &mut pair[16..]);
            let [time, x, y, z] = mochi_kernel::ccd::cast(&pair);
            (0. ..=1.)
                .contains(&time)
                .then_some((time as f32, Vec3::new(x as f32, y as f32, z as f32)))
        };
        let Some((fraction, normal)) = result else {
            continue;
        };
        if travel.dot(normal) <= 1e-6 {
            continue;
        }
        if nearest
            .as_ref()
            .is_none_or(|contact| fraction < contact.fraction)
        {
            nearest = Some(Contact {
                index,
                fraction,
                normal,
            });
        }
    }
    nearest
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fast_sphere_hits_the_authored_ramp_normal() {
        let mut world = World::from_manifest(
            "Ramp".into(),
            r#"{"objects":[
            {"type":"ramp","position":{"x":0,"y":0,"z":0},"scale":{"x":12,"y":4,"z":6}},
            {"type":"sphere","position":{"x":0,"y":12,"z":0},"scale":{"x":1,"y":1,"z":1}}
        ]}"#,
        )
        .unwrap();
        let shape = Collider::part(&world.blocks[1]);
        let travel = Vec3::new(0., -20., 0.);
        let hit = sweep(&world, shape, travel, Some(1)).unwrap();
        assert_eq!(hit.index, 0);
        assert!(hit.normal.x > 0.25 && hit.normal.y < -0.9);
        assert!((0.55..0.6).contains(&hit.fraction));
        world.blocks[0].solid = false;
        assert!(sweep(&world, shape, travel, Some(1)).is_none());
    }
}
