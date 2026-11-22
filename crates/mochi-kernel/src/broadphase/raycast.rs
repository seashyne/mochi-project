// Batched multi-shape DDA raycast against persistent spatial hash grids.

use super::grid::{cell_coord, cell_hash};
use super::shapes::test_ray_body;
use super::{
    get_world_mut, EMPTY_HEAD, FILTER_HAS_EXCLUDE, FILTER_HAS_INCLUDE, FILTER_INCLUDE_TRIGGERS,
    FILTER_RESPECT_CAN_QUERY, FLAG_CAN_QUERY, FLAG_TRIGGER,
};

/// Batched raycast against the persistent spatial hash world.
/// `rays`: `ray_count * 7` floats `[ox, oy, oz, dx, dy, dz, max_dist]`.
/// `out_hit_indices`: `ray_count` i32s (`-1` on miss, body index on hit).
/// `out_hit_data`: `ray_count * 4` floats `[distance, nx, ny, nz]`.
/// Returns number of rays that hit a body.
pub fn bp_raycast_batch(
    handle: u32,
    rays: *const f32,
    ray_count: usize,
    filter_flags: u32,
    ignore_index: i32,
    exclude_bits: *const u8,
    include_bits: *const u8,
    out_hit_indices: *mut i32,
    out_hit_data: *mut f32,
) -> u32 {
    let Some(world) = get_world_mut(handle) else {
        return 0;
    };
    if rays.is_null() || out_hit_indices.is_null() || out_hit_data.is_null() || ray_count == 0 {
        return 0;
    }

    world.ensure_grids();
    let in_rays = unsafe { std::slice::from_raw_parts(rays, ray_count * 7) };
    let out_idx = unsafe { std::slice::from_raw_parts_mut(out_hit_indices, ray_count) };
    let out_dat = unsafe { std::slice::from_raw_parts_mut(out_hit_data, ray_count * 4) };
    let excl = if (filter_flags & FILTER_HAS_EXCLUDE) != 0 && !exclude_bits.is_null() {
        unsafe { std::slice::from_raw_parts(exclude_bits, world.count) }
    } else {
        &[][..]
    };
    let incl = if (filter_flags & FILTER_HAS_INCLUDE) != 0 && !include_bits.is_null() {
        unsafe { std::slice::from_raw_parts(include_bits, world.count) }
    } else {
        &[][..]
    };

    let inc_trig = (filter_flags & FILTER_INCLUDE_TRIGGERS) != 0;
    let resp_cq = (filter_flags & FILTER_RESPECT_CAN_QUERY) != 0;
    let mut hits_total = 0u32;

    for r in 0..ray_count {
        let rb = r * 7;
        let ox = in_rays[rb];
        let oy = in_rays[rb + 1];
        let oz = in_rays[rb + 2];
        let rdx = in_rays[rb + 3];
        let rdy = in_rays[rb + 4];
        let rdz = in_rays[rb + 5];
        let max_dist = in_rays[rb + 6];

        let dlen = (rdx * rdx + rdy * rdy + rdz * rdz).sqrt();
        if !(dlen > 0.0) || !(max_dist > 0.0) || world.count == 0 {
            out_idx[r] = -1;
            out_dat[r * 4] = max_dist;
            out_dat[r * 4 + 1] = 0.0;
            out_dat[r * 4 + 2] = 1.0;
            out_dat[r * 4 + 3] = 0.0;
            continue;
        }
        let inv_dlen = 1.0 / dlen;
        let dx = rdx * inv_dlen;
        let dy = rdy * inv_dlen;
        let dz = rdz * inv_dlen;

        let stamp = world.next_stamp();
        let mut best_body: i32 = -1;
        let mut best_dist = max_dist;
        let mut best_n = [0.0f32, 1.0, 0.0];

        macro_rules! check_body {
            ($b_u32:expr) => {{
                let b = $b_u32 as usize;
                if world.seen_stamp[b] != stamp {
                    world.seen_stamp[b] = stamp;
                    let fl = world.flags[b];
                    let allowed = (b as i32 != ignore_index)
                        && (inc_trig || (fl & FLAG_TRIGGER) == 0)
                        && (!resp_cq || (fl & FLAG_CAN_QUERY) != 0)
                        && (excl.is_empty() || excl[b] == 0)
                        && (incl.is_empty() || incl[b] != 0);
                    if allowed {
                        if let Some((t, nx, ny, nz)) = test_ray_body(world, b, ox, oy, oz, dx, dy, dz, best_dist) {
                            if t < best_dist {
                                best_dist = t;
                                best_body = b as i32;
                                best_n = [nx, ny, nz];
                            }
                        }
                    }
                }
            }};
        }

        // Visit oversized bodies first (tightens `best_dist` early).
        for i in 0..world.static_grid.large.len() {
            let b = world.static_grid.large[i];
            check_body!(b);
        }
        for i in 0..world.dyn_grid.large.len() {
            let b = world.dyn_grid.large[i];
            check_body!(b);
        }

        let ex = ox + dx * max_dist;
        let ey = oy + dy * max_dist;
        let ez = oz + dz * max_dist;
        let min_x = cell_coord(ox.min(ex), world.inv_cell);
        let min_y = cell_coord(oy.min(ey), world.inv_cell);
        let min_z = cell_coord(oz.min(ez), world.inv_cell);
        let max_x = cell_coord(ox.max(ex), world.inv_cell);
        let max_y = cell_coord(oy.max(ey), world.inv_cell);
        let max_z = cell_coord(oz.max(ez), world.inv_cell);

        let span_x = (max_x as i64 - min_x as i64 + 1).max(1);
        let span_y = (max_y as i64 - min_y as i64 + 1).max(1);
        let span_z = (max_z as i64 - min_z as i64 + 1).max(1);
        let total_cells = span_x.saturating_mul(span_y).saturating_mul(span_z);

        macro_rules! visit_cell {
            ($cx:expr, $cy:expr, $cz:expr) => {{
                let sb = cell_hash($cx, $cy, $cz, world.static_grid.mask);
                let mut node = world.static_grid.heads[sb];
                while node != EMPTY_HEAD {
                    let b = world.static_grid.entry_body[node as usize];
                    check_body!(b);
                    node = world.static_grid.entry_next[node as usize];
                }
                let db = cell_hash($cx, $cy, $cz, world.dyn_grid.mask);
                let mut dnode = world.dyn_grid.heads[db];
                while dnode != EMPTY_HEAD {
                    let b = world.dyn_grid.entry_body[dnode as usize];
                    check_body!(b);
                    dnode = world.dyn_grid.entry_next[dnode as usize];
                }
            }};
        }

        if total_cells <= 64 {
            for cx in min_x..=max_x {
                for cy in min_y..=max_y {
                    for cz in min_z..=max_z {
                        visit_cell!(cx, cy, cz);
                    }
                }
            }
        } else {
            // 3D Amanatides-Woo DDA traversal with early termination at `best_dist`.
            let cell_size = 1.0 / world.inv_cell;
            let mut cx = cell_coord(ox, world.inv_cell);
            let mut cy = cell_coord(oy, world.inv_cell);
            let mut cz = cell_coord(oz, world.inv_cell);
            let end_cx = cell_coord(ex, world.inv_cell);
            let end_cy = cell_coord(ey, world.inv_cell);
            let end_cz = cell_coord(ez, world.inv_cell);

            let step_x = if dx > 0.0 { 1 } else if dx < 0.0 { -1 } else { 0 };
            let step_y = if dy > 0.0 { 1 } else if dy < 0.0 { -1 } else { 0 };
            let step_z = if dz > 0.0 { 1 } else if dz < 0.0 { -1 } else { 0 };

            let (mut tmax_x, tdelta_x) = if dx.abs() > 1e-8 {
                let bound = if dx > 0.0 { (cx + 1) as f32 * cell_size } else { cx as f32 * cell_size };
                ((bound - ox) / dx, cell_size / dx.abs())
            } else {
                (f32::INFINITY, f32::INFINITY)
            };
            let (mut tmax_y, tdelta_y) = if dy.abs() > 1e-8 {
                let bound = if dy > 0.0 { (cy + 1) as f32 * cell_size } else { cy as f32 * cell_size };
                ((bound - oy) / dy, cell_size / dy.abs())
            } else {
                (f32::INFINITY, f32::INFINITY)
            };
            let (mut tmax_z, tdelta_z) = if dz.abs() > 1e-8 {
                let bound = if dz > 0.0 { (cz + 1) as f32 * cell_size } else { cz as f32 * cell_size };
                ((bound - oz) / dz, cell_size / dz.abs())
            } else {
                (f32::INFINITY, f32::INFINITY)
            };

            let max_steps = (span_x + span_y + span_z + 4).min(4096) as usize;
            for _ in 0..max_steps {
                visit_cell!(cx, cy, cz);
                if cx == end_cx && cy == end_cy && cz == end_cz {
                    break;
                }
                let next_t = tmax_x.min(tmax_y).min(tmax_z);
                if next_t > best_dist {
                    break;
                }
                if tmax_x <= tmax_y && tmax_x <= tmax_z {
                    cx += step_x;
                    tmax_x += tdelta_x;
                } else if tmax_y <= tmax_z {
                    cy += step_y;
                    tmax_y += tdelta_y;
                } else {
                    cz += step_z;
                    tmax_z += tdelta_z;
                }
            }
        }

        out_idx[r] = best_body;
        out_dat[r * 4] = best_dist;
        out_dat[r * 4 + 1] = best_n[0];
        out_dat[r * 4 + 2] = best_n[1];
        out_dat[r * 4 + 3] = best_n[2];
        if best_body >= 0 {
            hits_total += 1;
        }
    }

    hits_total
}
