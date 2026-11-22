// Per-body shape intersection helpers for broadphase raycasts.

use crate::physics_primitives::ray_aabb_inline;

use super::grid::SpatialWorld;
use super::{SHAPE_AABB, SHAPE_OBB, SHAPE_SPHERE};

#[inline]
fn ray_sphere_inline(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    px: f32, py: f32, pz: f32, radius: f32,
    max_dist: f32,
) -> Option<(f32, f32, f32, f32)> {
    let ocx = ox - px;
    let ocy = oy - py;
    let ocz = oz - pz;
    let b = ocx * dx + ocy * dy + ocz * dz;
    let c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    let disc = b * b - c;
    if disc < 0.0 {
        return None;
    }
    let sqrt_d = disc.sqrt();
    let mut t = -b - sqrt_d;
    if t < 0.0 {
        t = -b + sqrt_d;
    }
    if t < 0.0 || t > max_dist {
        return None;
    }
    let hx = ox + dx * t - px;
    let hy = oy + dy * t - py;
    let hz = oz + dz * t - pz;
    let len = (hx * hx + hy * hy + hz * hz).sqrt();
    if len > 1e-6 {
        let inv = 1.0 / len;
        Some((t, hx * inv, hy * inv, hz * inv))
    } else {
        Some((t, 0.0, 1.0, 0.0))
    }
}

#[inline]
fn ray_obb_inline(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    s: &[f32],
    max_dist: f32,
) -> Option<(f32, f32, f32, f32)> {
    // s = [px, py, pz, hx, hy, hz, m0..m8]
    let rx = ox - s[0];
    let ry = oy - s[1];
    let rz = oz - s[2];
    let m = &s[6..15];

    // Rotate by transpose (inverse of pure rotation matrix).
    let lo = [
        m[0] * rx + m[3] * ry + m[6] * rz,
        m[1] * rx + m[4] * ry + m[7] * rz,
        m[2] * rx + m[5] * ry + m[8] * rz,
    ];
    let ld = [
        m[0] * dx + m[3] * dy + m[6] * dz,
        m[1] * dx + m[4] * dy + m[7] * dz,
        m[2] * dx + m[5] * dy + m[8] * dz,
    ];
    let half = [s[3], s[4], s[5]];

    let mut t_min = f32::NEG_INFINITY;
    let mut t_max = max_dist;
    let mut axis = 0usize;
    let mut sign = 1.0f32;

    for i in 0..3 {
        let o = lo[i];
        let d = ld[i];
        let h = half[i];
        if d.abs() < 1e-9 {
            if o < -h || o > h {
                return None;
            }
            continue;
        }
        let mut t1 = (-h - o) / d;
        let mut t2 = (h - o) / d;
        let mut sgn = -1.0f32;
        if t1 > t2 {
            std::mem::swap(&mut t1, &mut t2);
            sgn = 1.0;
        }
        if t1 > t_min {
            t_min = t1;
            axis = i;
            sign = sgn;
        }
        if t2 < t_max {
            t_max = t2;
        }
        if t_min > t_max {
            return None;
        }
    }

    let dist = if t_min >= 0.0 { t_min } else { t_max };
    if dist < 0.0 || dist > max_dist {
        return None;
    }

    let ln = [
        if axis == 0 { sign } else { 0.0 },
        if axis == 1 { sign } else { 0.0 },
        if axis == 2 { sign } else { 0.0 },
    ];
    let nx = m[0] * ln[0] + m[1] * ln[1] + m[2] * ln[2];
    let ny = m[3] * ln[0] + m[4] * ln[1] + m[5] * ln[2];
    let nz = m[6] * ln[0] + m[7] * ln[1] + m[8] * ln[2];
    Some((dist, nx, ny, nz))
}

#[inline]
pub(super) fn test_ray_body(
    world: &SpatialWorld,
    b: usize,
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    max_dist: f32,
) -> Option<(f32, f32, f32, f32)> {
    let kind = (world.flags[b] >> 3) & 0x03;
    match kind {
        SHAPE_AABB => {
            let base = b * 6;
            ray_aabb_inline(
                ox, oy, oz, dx, dy, dz,
                world.aabbs[base], world.aabbs[base + 1], world.aabbs[base + 2],
                world.aabbs[base + 3], world.aabbs[base + 4], world.aabbs[base + 5],
                max_dist,
            )
        }
        SHAPE_SPHERE => {
            let s = &world.shapes[b * 16..b * 16 + 4];
            ray_sphere_inline(ox, oy, oz, dx, dy, dz, s[0], s[1], s[2], s[3], max_dist)
        }
        SHAPE_OBB => {
            let s = &world.shapes[b * 16..b * 16 + 15];
            ray_obb_inline(ox, oy, oz, dx, dy, dz, s, max_dist)
        }
        _ => None,
    }
}
