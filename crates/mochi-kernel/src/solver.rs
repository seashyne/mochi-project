// Batched 15-axis Separating Axis Theorem (SAT) OBB narrowphase and iterative
// velocity impulse solver (Coulomb friction + restitution threshold).

#[inline]
fn col(m: &[f64; 9], idx: usize) -> [f64; 3] {
    [m[idx], m[3 + idx], m[6 + idx]]
}

#[inline]
fn dot3(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

#[inline]
fn cross3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

#[inline]
fn proj_radius(axis: [f64; 3], half: [f64; 3], m: &[f64; 9]) -> f64 {
    dot3(axis, col(m, 0)).abs() * half[0]
        + dot3(axis, col(m, 1)).abs() * half[1]
        + dot3(axis, col(m, 2)).abs() * half[2]
}

#[inline]
fn support_point(center: [f64; 3], half: [f64; 3], m: &[f64; 9], axis: [f64; 3]) -> [f64; 3] {
    let mut out = center;
    for i in 0..3 {
        let c = col(m, i);
        let s = if dot3(axis, c) >= 0.0 { half[i] } else { -half[i] };
        out[0] += c[0] * s;
        out[1] += c[1] * s;
        out[2] += c[2] * s;
    }
    out
}

/// 15-axis Separating Axis Theorem test between two oriented boxes.
/// `box_a` and `box_b` each hold 15 f64s: `[cx, cy, cz, hx, hy, hz, m0..m8]`.
/// On hit, writes 7 f64s into `out_hit`: `[nx, ny, nz, depth, px, py, pz]` and returns 1.
pub fn test_obb_obb(
    box_a: *const f64,
    box_b: *const f64,
    out_hit: *mut f64,
) -> u32 {
    if box_a.is_null() || box_b.is_null() || out_hit.is_null() {
        return 0;
    }

    let a = unsafe { std::slice::from_raw_parts(box_a, 15) };
    let b = unsafe { std::slice::from_raw_parts(box_b, 15) };

    let ca = [a[0], a[1], a[2]];
    let ha = [a[3], a[4], a[5]];
    let ma = [
        a[6], a[7], a[8],
        a[9], a[10], a[11],
        a[12], a[13], a[14],
    ];

    let cb = [b[0], b[1], b[2]];
    let hb = [b[3], b[4], b[5]];
    let mb = [
        b[6], b[7], b[8],
        b[9], b[10], b[11],
        b[12], b[13], b[14],
    ];

    let delta = [cb[0] - ca[0], cb[1] - ca[1], cb[2] - ca[2]];
    let mut best_depth = f64::INFINITY;
    let mut best_axis = [0.0f64; 3];
    let mut found = false;

    macro_rules! test_axis {
        ($ax:expr) => {{
            let axis: [f64; 3] = $ax;
            let dist = dot3(axis, delta);
            let overlap = proj_radius(axis, ha, &ma) + proj_radius(axis, hb, &mb) - dist.abs();
            if overlap <= 0.0 {
                return 0;
            }
            if overlap < best_depth {
                best_depth = overlap;
                let sign = if dist >= 0.0 { 1.0 } else { -1.0 };
                best_axis = [axis[0] * sign, axis[1] * sign, axis[2] * sign];
                found = true;
            }
        }};
    }

    for i in 0..3 {
        test_axis!(col(&ma, i));
    }
    for i in 0..3 {
        test_axis!(col(&mb, i));
    }
    for i in 0..3 {
        let ca_i = col(&ma, i);
        for j in 0..3 {
            let cr = cross3(ca_i, col(&mb, j));
            let len = (cr[0] * cr[0] + cr[1] * cr[1] + cr[2] * cr[2]).sqrt();
            if len >= 1e-6 {
                test_axis!([cr[0] / len, cr[1] / len, cr[2] / len]);
            }
        }
    }

    if !found {
        return 0;
    }

    let pa = support_point(ca, ha, &ma, best_axis);
    let pb = support_point(cb, hb, &mb, [-best_axis[0], -best_axis[1], -best_axis[2]]);
    let out = unsafe { std::slice::from_raw_parts_mut(out_hit, 7) };
    out[0] = best_axis[0];
    out[1] = best_axis[1];
    out[2] = best_axis[2];
    out[3] = best_depth;
    out[4] = (pa[0] + pb[0]) * 0.5;
    out[5] = (pa[1] + pb[1]) * 0.5;
    out[6] = (pa[2] + pb[2]) * 0.5;
    1
}

/// Runs `vel_iterations` passes of iterative impulse contact velocity solving
/// (restitution with threshold on pass 0 + Coulomb tangent friction) over all
/// `manifold_count` contacts in a single zero-GC pass.
pub fn solve_velocity_contacts(
    velocities: *mut f32,
    body_props: *const f32,
    is_dynamic: *const u8,
    body_count: usize,
    pairs: *const u32,
    normals: *const f32,
    manifold_count: usize,
    vel_iterations: u32,
    restitution_threshold: f32,
) -> u32 {
    if velocities.is_null()
        || body_props.is_null()
        || is_dynamic.is_null()
        || pairs.is_null()
        || normals.is_null()
        || body_count == 0
        || manifold_count == 0
    {
        return 0;
    }

    let vel = unsafe { std::slice::from_raw_parts_mut(velocities, body_count * 3) };
    let props = unsafe { std::slice::from_raw_parts(body_props, body_count * 3) };
    let dyn_flags = unsafe { std::slice::from_raw_parts(is_dynamic, body_count) };
    let pair_idx = unsafe { std::slice::from_raw_parts(pairs, manifold_count * 2) };
    let norm = unsafe { std::slice::from_raw_parts(normals, manifold_count * 3) };

    let mut impulses_applied = 0u32;

    for pass in 0..vel_iterations {
        let allow_restitution = pass == 0;
        for m in 0..manifold_count {
            let a = pair_idx[m * 2] as usize;
            let b = pair_idx[m * 2 + 1] as usize;
            if a >= body_count || b >= body_count {
                continue;
            }

            let inv_a = props[a * 3];
            let inv_b = props[b * 3];
            let total_inv = inv_a + inv_b;
            if total_inv <= 0.0 {
                continue;
            }

            let va = a * 3;
            let vb = b * 3;
            let rvx = vel[vb] - vel[va];
            let rvy = vel[vb + 1] - vel[va + 1];
            let rvz = vel[vb + 2] - vel[va + 2];

            let nm = m * 3;
            let nx = norm[nm];
            let ny = norm[nm + 1];
            let nz = norm[nm + 2];

            let vel_along_normal = rvx * nx + rvy * ny + rvz * nz;
            if vel_along_normal >= 0.0 {
                continue;
            }

            let e = if allow_restitution && -vel_along_normal > restitution_threshold {
                props[a * 3 + 1].min(props[b * 3 + 1])
            } else {
                0.0
            };

            let impulse_mag = (-(1.0 + e) * vel_along_normal) / total_inv;
            let ix = nx * impulse_mag;
            let iy = ny * impulse_mag;
            let iz = nz * impulse_mag;

            let a_dyn = dyn_flags[a] != 0;
            let b_dyn = dyn_flags[b] != 0;

            if a_dyn {
                vel[va] -= ix * inv_a;
                vel[va + 1] -= iy * inv_a;
                vel[va + 2] -= iz * inv_a;
            }
            if b_dyn {
                vel[vb] += ix * inv_b;
                vel[vb + 1] += iy * inv_b;
                vel[vb + 2] += iz * inv_b;
            }
            impulses_applied += 1;

            // Coulomb friction along contact tangent.
            let tx = rvx - nx * vel_along_normal;
            let ty = rvy - ny * vel_along_normal;
            let tz = rvz - nz * vel_along_normal;
            let t_len = (tx * tx + ty * ty + tz * tz).sqrt();
            if t_len <= 1e-4 {
                continue;
            }

            let inv_t = 1.0 / t_len;
            let tdx = tx * inv_t;
            let tdy = ty * inv_t;
            let tdz = tz * inv_t;
            let friction_coeff = (props[a * 3 + 2] * props[b * 3 + 2]).sqrt();
            let friction_mag = (friction_coeff * impulse_mag).min(t_len / total_inv);
            let fx = tdx * friction_mag;
            let fy = tdy * friction_mag;
            let fz = tdz * friction_mag;

            if a_dyn {
                vel[va] += fx * inv_a;
                vel[va + 1] += fy * inv_a;
                vel[va + 2] += fz * inv_a;
            }
            if b_dyn {
                vel[vb] -= fx * inv_b;
                vel[vb + 1] -= fy * inv_b;
                vel[vb + 2] -= fz * inv_b;
            }
        }
    }

    impulses_applied
}
