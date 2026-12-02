// Batched distance/anchor physics constraint solver (weld, hinge, spring, rope, rod).
// Operates over flat SoA body and constraint buffers in one zero-allocation pass.

pub const CONSTRAINT_WELD: u8 = 0;
pub const CONSTRAINT_HINGE: u8 = 1;
pub const CONSTRAINT_SPRING: u8 = 2;
pub const CONSTRAINT_ROPE: u8 = 3;
pub const CONSTRAINT_ROD: u8 = 4;

/// Solves `constraint_count` joints across `body_count` bodies for `iterations` passes.
/// - `pos`, `vel`: `body_count * 3` f32 (`[x, y, z]`)
/// - `inv_mass`: `body_count` f32
/// - `is_dyn`: `body_count` u8 (`1` = dynamic, `0` = static/kinematic)
/// - `pairs`: `constraint_count * 2` u32 (`[idx_a, idx_b]`)
/// - `kinds`: `constraint_count` u8 (0=weld, 1=hinge, 2=spring, 3=rope, 4=rod)
/// - `params`: `constraint_count * 3` f32 (`[stiffness, damping, rest_length]`)
/// - `axes`: `constraint_count * 3` f32 (`[ax, ay, az]` for hinge)
/// - `anchors`: `constraint_count * 4` f32 (`[x, y, z, initialized]`)
/// Returns the number of constraints processed.
#[allow(clippy::too_many_arguments)]
pub fn solve_constraints(
    pos: *mut f32,
    vel: *mut f32,
    inv_mass: *const f32,
    is_dyn: *const u8,
    body_count: usize,
    pairs: *const u32,
    kinds: *const u8,
    params: *const f32,
    axes: *const f32,
    anchors: *mut f32,
    constraint_count: usize,
    iterations: u32,
) -> u32 {
    if pos.is_null()
        || vel.is_null()
        || inv_mass.is_null()
        || is_dyn.is_null()
        || pairs.is_null()
        || kinds.is_null()
        || params.is_null()
        || axes.is_null()
        || anchors.is_null()
        || body_count == 0
        || constraint_count == 0
        || iterations == 0
    {
        return 0;
    }

    let passes = iterations.min(32);
    let mut solved = 0u32;

    unsafe {
        for _ in 0..passes {
            for c in 0..constraint_count {
                let a = *pairs.add(c * 2) as usize;
                let b = *pairs.add(c * 2 + 1) as usize;
                if a >= body_count || b >= body_count || a == b {
                    continue;
                }
                let inv_a = *inv_mass.add(a);
                let inv_b = *inv_mass.add(b);
                let total = inv_a + inv_b;
                if total <= 0.0 {
                    continue;
                }

                let pa = a * 3;
                let pb = b * 3;
                let dx = *pos.add(pb) - *pos.add(pa);
                let dy = *pos.add(pb + 1) - *pos.add(pa + 1);
                let dz = *pos.add(pb + 2) - *pos.add(pa + 2);
                let raw_dist = (dx * dx + dy * dy + dz * dz).sqrt();
                let dist = if raw_dist > 0.0 { raw_dist } else { 1e-6 };

                let kind = *kinds.add(c);
                let anc_off = c * 4;
                if (kind == CONSTRAINT_WELD || kind == CONSTRAINT_HINGE)
                    && *anchors.add(anc_off + 3) == 0.0
                {
                    *anchors.add(anc_off) = dx;
                    *anchors.add(anc_off + 1) = dy;
                    *anchors.add(anc_off + 2) = dz;
                    *anchors.add(anc_off + 3) = 1.0;
                }

                let p_off = c * 3;
                let stiffness = *params.add(p_off);
                let damping = *params.add(p_off + 1);
                let rest_length = *params.add(p_off + 2);

                let (mut ex, mut ey, mut ez);
                if kind == CONSTRAINT_WELD || kind == CONSTRAINT_HINGE {
                    ex = dx - *anchors.add(anc_off);
                    ey = dy - *anchors.add(anc_off + 1);
                    ez = dz - *anchors.add(anc_off + 2);
                    if kind == CONSTRAINT_HINGE {
                        let ax = *axes.add(p_off);
                        let ay = *axes.add(p_off + 1);
                        let az = *axes.add(p_off + 2);
                        let len = (ax * ax + ay * ay + az * az).sqrt();
                        if len > 1e-6 {
                            let nx = ax / len;
                            let ny = ay / len;
                            let nz = az / len;
                            let along = ex * nx + ey * ny + ez * nz;
                            ex -= along * nx;
                            ey -= along * ny;
                            ez -= along * nz;
                        }
                    }
                } else {
                    let error = dist - rest_length;
                    if kind == CONSTRAINT_ROPE && error <= 0.0 {
                        continue;
                    }
                    let scale = error / dist;
                    ex = dx * scale;
                    ey = dy * scale;
                    ez = dz * scale;
                }

                let raw_gain = if kind == CONSTRAINT_SPRING {
                    stiffness * 0.35
                } else {
                    stiffness
                };
                let gain = raw_gain.clamp(0.0, 1.0);
                let wa = inv_a / total;
                let wb = inv_b / total;
                let dyn_a = *is_dyn.add(a) != 0;
                let dyn_b = *is_dyn.add(b) != 0;

                if dyn_a {
                    *pos.add(pa) += ex * wa * gain;
                    *pos.add(pa + 1) += ey * wa * gain;
                    *pos.add(pa + 2) += ez * wa * gain;
                }
                if dyn_b {
                    *pos.add(pb) -= ex * wb * gain;
                    *pos.add(pb + 1) -= ey * wb * gain;
                    *pos.add(pb + 2) -= ez * wb * gain;
                }

                solved = solved.wrapping_add(1);

                if damping > 0.0 {
                    let err_len = (ex * ex + ey * ey + ez * ez).sqrt();
                    if err_len > 1e-6 {
                        let nx = ex / err_len;
                        let ny = ey / err_len;
                        let nz = ez / err_len;
                        let rel = (*vel.add(pb) - *vel.add(pa)) * nx
                            + (*vel.add(pb + 1) - *vel.add(pa + 1)) * ny
                            + (*vel.add(pb + 2) - *vel.add(pa + 2)) * nz;
                        let impulse = rel * damping * gain;
                        if dyn_a {
                            *vel.add(pa) += nx * impulse * wa;
                            *vel.add(pa + 1) += ny * impulse * wa;
                            *vel.add(pa + 2) += nz * impulse * wa;
                        }
                        if dyn_b {
                            *vel.add(pb) -= nx * impulse * wb;
                            *vel.add(pb + 1) -= ny * impulse * wb;
                            *vel.add(pb + 2) -= nz * impulse * wb;
                        }
                    }
                }
            }
        }
    }

    solved
}
