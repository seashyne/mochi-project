// ORCA reciprocal velocity obstacle solver and crowd disc overlap separation.

fn orca_solve_on_line(
    lines: &[[f32; 4]],
    line_no: usize,
    radius: f32,
    opt_x: f32,
    opt_z: f32,
    result: &mut [f32; 2],
) -> bool {
    const EPSILON: f32 = 1e-5;
    let [px, pz, dx, dz] = lines[line_no];

    let dot = px * dx + pz * dz;
    let discriminant = dot * dot + radius * radius - (px * px + pz * pz);
    if discriminant < 0.0 {
        return false;
    }

    let root = discriminant.sqrt();
    let mut left = -dot - root;
    let mut right = -dot + root;

    for index in 0..line_no {
        let [opx, opz, odx, odz] = lines[index];
        let denominator = dx * odz - dz * odx;
        let numerator = odx * (pz - opz) - odz * (px - opx);

        if denominator.abs() <= EPSILON {
            if numerator < 0.0 {
                return false;
            }
            continue;
        }

        let t = numerator / denominator;
        if denominator >= 0.0 {
            right = right.min(t);
        } else {
            left = left.max(t);
        }
        if left > right {
            return false;
        }
    }

    let projected = dx * (opt_x - px) + dz * (opt_z - pz);
    let t = if projected < left {
        left
    } else if projected > right {
        right
    } else {
        projected
    };
    result[0] = px + t * dx;
    result[1] = pz + t * dz;
    true
}

/// Solves reciprocal velocity obstacles (ORCA) for a crowd in the XZ plane.
pub fn orca_solve(
    positions: *const f32,
    velocities: *const f32,
    radii: *const f32,
    weights: *const f32,
    max_speeds: *const f32,
    count: usize,
    time_horizon: f32,
    time_step: f32,
    out_velocities: *mut f32,
) -> u32 {
    const EPSILON: f32 = 1e-5;

    if positions.is_null()
        || velocities.is_null()
        || radii.is_null()
        || weights.is_null()
        || max_speeds.is_null()
        || out_velocities.is_null()
        || count == 0
    {
        return 0;
    }
    if !(time_horizon > 0.0) || !(time_step > 0.0) {
        return 0;
    }

    let pos = unsafe { std::slice::from_raw_parts(positions, count * 2) };
    let vel = unsafe { std::slice::from_raw_parts(velocities, count * 2) };
    let rad = unsafe { std::slice::from_raw_parts(radii, count) };
    let wgt = unsafe { std::slice::from_raw_parts(weights, count) };
    let caps = unsafe { std::slice::from_raw_parts(max_speeds, count) };
    let out = unsafe { std::slice::from_raw_parts_mut(out_velocities, count * 2) };

    let inv_horizon = 1.0 / time_horizon;
    let inv_step = 1.0 / time_step;
    let mut lines: Vec<[f32; 4]> = Vec::with_capacity(count);

    for i in 0..count {
        let vx = vel[i * 2];
        let vz = vel[i * 2 + 1];
        if wgt[i] <= 0.0 {
            out[i * 2] = vx;
            out[i * 2 + 1] = vz;
            continue;
        }

        lines.clear();
        for j in 0..count {
            if i == j {
                continue;
            }

            let rel_x = pos[j * 2] - pos[i * 2];
            let rel_z = pos[j * 2 + 1] - pos[i * 2 + 1];
            let rel_vx = vx - vel[j * 2];
            let rel_vz = vz - vel[j * 2 + 1];
            let dist_sq = rel_x * rel_x + rel_z * rel_z;
            let combined = rad[i] + rad[j];
            let combined_sq = combined * combined;
            let total = wgt[i] + wgt[j];
            let share = if total > 0.0 { wgt[i] / total } else { 0.0 };

            let px;
            let pz;
            let dx;
            let dz;

            if dist_sq > combined_sq {
                let w_x = rel_vx - inv_horizon * rel_x;
                let w_z = rel_vz - inv_horizon * rel_z;
                let w_len_sq = w_x * w_x + w_z * w_z;
                let dot = w_x * rel_x + w_z * rel_z;

                if dot < 0.0 && dot * dot > combined_sq * w_len_sq {
                    let w_len = w_len_sq.sqrt();
                    let unit_x = w_x / w_len;
                    let unit_z = w_z / w_len;
                    dx = unit_z;
                    dz = -unit_x;
                    let correction = combined * inv_horizon - w_len;
                    px = vx + share * correction * unit_x;
                    pz = vz + share * correction * unit_z;
                } else {
                    let leg = (dist_sq - combined_sq).sqrt();
                    if rel_x * w_z - rel_z * w_x > 0.0 {
                        dx = (rel_x * leg - rel_z * combined) / dist_sq;
                        dz = (rel_x * combined + rel_z * leg) / dist_sq;
                    } else {
                        dx = -(rel_x * leg + rel_z * combined) / dist_sq;
                        dz = -(-rel_x * combined + rel_z * leg) / dist_sq;
                    }
                    let dot2 = rel_vx * dx + rel_vz * dz;
                    px = vx + share * (dot2 * dx - rel_vx);
                    pz = vz + share * (dot2 * dz - rel_vz);
                }
            } else {
                let w_x = rel_vx - inv_step * rel_x;
                let w_z = rel_vz - inv_step * rel_z;
                let w_len = (w_x * w_x + w_z * w_z).sqrt();
                if w_len < EPSILON {
                    dx = 0.0;
                    dz = 1.0;
                    px = vx;
                    pz = vz;
                } else {
                    let unit_x = w_x / w_len;
                    let unit_z = w_z / w_len;
                    dx = unit_z;
                    dz = -unit_x;
                    let correction = combined * inv_step - w_len;
                    px = vx + share * correction * unit_x;
                    pz = vz + share * correction * unit_z;
                }
            }

            lines.push([px, pz, dx, dz]);
        }

        let cap = caps[i];
        let speed_sq = vx * vx + vz * vz;
        let mut result = if speed_sq > cap * cap {
            let scale = cap / speed_sq.sqrt();
            [vx * scale, vz * scale]
        } else {
            [vx, vz]
        };

        for index in 0..lines.len() {
            let [px, pz, dx, dz] = lines[index];
            if dx * (pz - result[1]) - dz * (px - result[0]) <= 0.0 {
                continue;
            }
            let previous = result;
            if !orca_solve_on_line(&lines, index, cap, vx, vz, &mut result) {
                result = previous;
                break;
            }
        }

        out[i * 2] = result[0];
        out[i * 2 + 1] = result[1];
    }

    count as u32
}

const HEAD_ON_BIAS: f32 = 0.15;

/// Separates overlapping discs in the XZ plane, in place.
pub fn resolve_overlaps(
    positions: *mut f32,
    radii: *const f32,
    weights: *const f32,
    count: usize,
    max_step: f32,
    iterations: u32,
) -> u32 {
    if positions.is_null() || radii.is_null() || weights.is_null() || count < 2 {
        return 0;
    }
    if !(max_step > 0.0) {
        return 0;
    }

    let pos = unsafe { std::slice::from_raw_parts_mut(positions, count * 2) };
    let rad = unsafe { std::slice::from_raw_parts(radii, count) };
    let wgt = unsafe { std::slice::from_raw_parts(weights, count) };

    let mut applied: u32 = 0;

    for _ in 0..iterations.max(1) {
        let mut moved = false;
        for i in 0..count {
            for j in (i + 1)..count {
                let total_weight = wgt[i] + wgt[j];
                if !(total_weight > 0.0) {
                    continue;
                }
                let ix = i * 2;
                let iz = i * 2 + 1;
                let jx = j * 2;
                let jz = j * 2 + 1;

                let dx = pos[jx] - pos[ix];
                let dz = pos[jz] - pos[iz];
                let distance_sq = dx * dx + dz * dz;
                let reach = rad[i] + rad[j];
                if !(reach > 0.0) || distance_sq >= reach * reach {
                    continue;
                }

                let distance = distance_sq.sqrt();
                let (mut nx, mut nz) = if distance > 1e-6 {
                    (dx / distance, dz / distance)
                } else {
                    (1.0, 0.0)
                };

                if wgt[i] > 0.0 && wgt[j] > 0.0 {
                    let biased_x = nx - nz * HEAD_ON_BIAS;
                    let biased_z = nz + nx * HEAD_ON_BIAS;
                    let biased_len = (biased_x * biased_x + biased_z * biased_z).sqrt();
                    if biased_len > 1e-6 {
                        nx = biased_x / biased_len;
                        nz = biased_z / biased_len;
                    }
                }

                let push = (reach - distance).min(max_step);
                let share_i = wgt[i] / total_weight;
                let share_j = wgt[j] / total_weight;

                pos[ix] -= nx * push * share_i;
                pos[iz] -= nz * push * share_i;
                pos[jx] += nx * push * share_j;
                pos[jz] += nz * push * share_j;

                moved = true;
                applied += 1;
            }
        }
        if !moved {
            break;
        }
    }

    applied
}
