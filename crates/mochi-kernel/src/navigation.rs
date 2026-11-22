// Navigation grid bake, convex rectangle navmesh decomposition, ORCA, and crowd overlap solver.

/// Bakes a walkability bitmap plus 4-way connected walkable regions from box footprints.
pub fn bake_nav_grid(
    boxes: *const f32,
    box_count: usize,
    origin_x: f32,
    origin_z: f32,
    cell_size: f32,
    width: usize,
    height: usize,
    agent_radius: f32,
    walkable_out: *mut u8,
    region_out: *mut u32,
) -> u32 {
    if walkable_out.is_null() || region_out.is_null() || width == 0 || height == 0 {
        return 0;
    }
    if !(cell_size > 0.0) || !(agent_radius >= 0.0) {
        return 0;
    }

    let cells = width * height;
    let walkable = unsafe { std::slice::from_raw_parts_mut(walkable_out, cells) };
    let region = unsafe { std::slice::from_raw_parts_mut(region_out, cells) };

    walkable.fill(1);
    region.fill(0);

    if !boxes.is_null() && box_count > 0 {
        let boxes = unsafe { std::slice::from_raw_parts(boxes, box_count * 4) };
        for index in 0..box_count {
            let base = index * 4;
            let min_x = boxes[base] - agent_radius;
            let max_x = boxes[base + 1] + agent_radius;
            let min_z = boxes[base + 2] - agent_radius;
            let max_z = boxes[base + 3] + agent_radius;

            let first_x = ((min_x - origin_x) / cell_size).floor() as i64;
            let last_x = ((max_x - origin_x) / cell_size).ceil() as i64 - 1;
            let first_z = ((min_z - origin_z) / cell_size).floor() as i64;
            let last_z = ((max_z - origin_z) / cell_size).ceil() as i64 - 1;

            let x0 = first_x.max(0);
            let x1 = last_x.min(width as i64 - 1);
            let z0 = first_z.max(0);
            let z1 = last_z.min(height as i64 - 1);
            if x1 < x0 || z1 < z0 {
                continue;
            }

            for z in z0..=z1 {
                let row = (z as usize) * width;
                for x in x0..=x1 {
                    walkable[row + x as usize] = 0;
                }
            }
        }
    }

    let mut region_count: u32 = 0;
    let mut stack: Vec<(u32, u32)> = Vec::new();

    for start in 0..cells {
        if walkable[start] == 0 || region[start] != 0 {
            continue;
        }
        region_count += 1;
        stack.push(((start % width) as u32, (start / width) as u32));

        while let Some((seed_x, seed_z)) = stack.pop() {
            let seed_x = seed_x as usize;
            let seed_z = seed_z as usize;
            let row = seed_z * width;
            if walkable[row + seed_x] == 0 || region[row + seed_x] != 0 {
                continue;
            }

            let mut left = seed_x;
            while left > 0 && walkable[row + left - 1] == 1 && region[row + left - 1] == 0 {
                left -= 1;
            }
            let mut right = seed_x;
            while right + 1 < width
                && walkable[row + right + 1] == 1
                && region[row + right + 1] == 0
            {
                right += 1;
            }
            for x in left..=right {
                region[row + x] = region_count;
            }

            for delta in [-1i32, 1] {
                let neighbour_z = seed_z as i32 + delta;
                if neighbour_z < 0 || neighbour_z >= height as i32 {
                    continue;
                }
                let neighbour_row = neighbour_z as usize * width;
                let mut x = left;
                while x <= right {
                    if walkable[neighbour_row + x] == 1 && region[neighbour_row + x] == 0 {
                        let mut span_end = x;
                        while span_end + 1 <= right
                            && walkable[neighbour_row + span_end + 1] == 1
                            && region[neighbour_row + span_end + 1] == 0
                        {
                            span_end += 1;
                        }
                        stack.push((span_end as u32, neighbour_z as u32));
                        x = span_end + 1;
                    } else {
                        x += 1;
                    }
                }
            }
        }
    }

    region_count
}

/// Decomposes walkable cells into maximal axis-aligned rectangles.
pub fn decompose_navmesh(
    walkable: *const u8,
    width: usize,
    height: usize,
    rect_out: *mut u32,
    max_rects: usize,
) -> u32 {
    if walkable.is_null() || rect_out.is_null() || width == 0 || height == 0 || max_rects == 0 {
        return 0;
    }

    let cells = width * height;
    let walkable = unsafe { std::slice::from_raw_parts(walkable, cells) };
    let out = unsafe { std::slice::from_raw_parts_mut(rect_out, max_rects * 4) };
    let mut visited = vec![0u8; cells];
    let mut count: usize = 0;

    for y in 0..height {
        for x in 0..width {
            let index = y * width + x;
            if visited[index] == 1 || walkable[index] == 0 {
                continue;
            }

            let mut x1 = x;
            while x1 + 1 < width
                && visited[y * width + x1 + 1] == 0
                && walkable[y * width + x1 + 1] == 1
            {
                x1 += 1;
            }

            let mut y1 = y;
            'grow: while y1 + 1 < height {
                let row = (y1 + 1) * width;
                for probe in x..=x1 {
                    if visited[row + probe] == 1 || walkable[row + probe] == 0 {
                        break 'grow;
                    }
                }
                y1 += 1;
            }

            for row in y..=y1 {
                let start = row * width + x;
                let end = start + (x1 - x);
                for cell in start..=end {
                    visited[cell] = 1;
                }
            }

            if count >= max_rects {
                return 0;
            }
            let base = count * 4;
            out[base] = x as u32;
            out[base + 1] = y as u32;
            out[base + 2] = x1 as u32;
            out[base + 3] = y1 as u32;
            count += 1;
        }
    }

    count as u32
}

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
