// Broadphase overlapping pair query over persistent spatial hash grids.

use super::grid::{cell_coord, cell_hash};
use super::{get_world_mut, EMPTY_HEAD, FLAG_DYNAMIC};

/// Collects every overlapping candidate pair where at least one body is dynamic.
/// Pairs are emitted in lower-index-first order `(min(a,b), max(a,b))` after exact
/// AABB overlap verification. Returns pair count, or `u32::MAX` if `max_pairs` is exceeded.
pub fn bp_pairs(
    handle: u32,
    out_pairs: *mut u32,
    max_pairs: usize,
) -> u32 {
    let Some(world) = get_world_mut(handle) else {
        return 0;
    };
    if out_pairs.is_null() || max_pairs == 0 || world.dynamic_indices.is_empty() {
        return 0;
    }

    world.ensure_grids();
    let out = unsafe { std::slice::from_raw_parts_mut(out_pairs, max_pairs * 2) };
    let mut pair_count = 0usize;
    let dyn_len = world.dynamic_indices.len();

    for di in 0..dyn_len {
        let a = world.dynamic_indices[di] as usize;
        let stamp = world.next_stamp();
        world.seen_stamp[a] = stamp;

        macro_rules! consider {
            ($b_u32:expr) => {{
                let b = $b_u32 as usize;
                if world.seen_stamp[b] != stamp {
                    world.seen_stamp[b] = stamp;
                    let b_dyn = (world.flags[b] & FLAG_DYNAMIC) != 0;
                    if !(b_dyn && b <= a) && world.aabb_overlap(a, b) {
                        if pair_count >= max_pairs {
                            return u32::MAX;
                        }
                        let (lo, hi) = if a < b { (a as u32, b as u32) } else { (b as u32, a as u32) };
                        out[pair_count * 2] = lo;
                        out[pair_count * 2 + 1] = hi;
                        pair_count += 1;
                    }
                }
            }};
        }

        if world.is_large[a] != 0 {
            for b in 0..world.count {
                consider!(b as u32);
            }
            continue;
        }

        let base = a * 6;
        let min_x = cell_coord(world.aabbs[base], world.inv_cell);
        let min_y = cell_coord(world.aabbs[base + 1], world.inv_cell);
        let min_z = cell_coord(world.aabbs[base + 2], world.inv_cell);
        let max_x = cell_coord(world.aabbs[base + 3], world.inv_cell);
        let max_y = cell_coord(world.aabbs[base + 4], world.inv_cell);
        let max_z = cell_coord(world.aabbs[base + 5], world.inv_cell);

        for cx in min_x..=max_x {
            for cy in min_y..=max_y {
                for cz in min_z..=max_z {
                    let sb = cell_hash(cx, cy, cz, world.static_grid.mask);
                    let mut node = world.static_grid.heads[sb];
                    while node != EMPTY_HEAD {
                        let b = world.static_grid.entry_body[node as usize];
                        consider!(b);
                        node = world.static_grid.entry_next[node as usize];
                    }

                    let db = cell_hash(cx, cy, cz, world.dyn_grid.mask);
                    let mut dnode = world.dyn_grid.heads[db];
                    while dnode != EMPTY_HEAD {
                        let b = world.dyn_grid.entry_body[dnode as usize];
                        consider!(b);
                        dnode = world.dyn_grid.entry_next[dnode as usize];
                    }
                }
            }
        }

        for i in 0..world.static_grid.large.len() {
            let b = world.static_grid.large[i];
            consider!(b);
        }
        for i in 0..world.dyn_grid.large.len() {
            let b = world.dyn_grid.large[i];
            consider!(b);
        }
    }

    pair_count as u32
}
