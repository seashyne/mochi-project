// Persistent integer-key flat Spatial Hash broadphase and batched multi-shape raycast.
// Separates static and dynamic grids so static scenery is indexed once and per-substep
// updates only touch moving dynamic bodies (zero strings, zero per-cell Vec allocations).

use std::cell::UnsafeCell;
use crate::physics_primitives::ray_aabb_inline;

const MAX_CELL_SPAN: i64 = 4;
const EMPTY_HEAD: u32 = u32::MAX;

const FLAG_DYNAMIC: u8 = 1 << 0;
const FLAG_TRIGGER: u8 = 1 << 1;
const FLAG_CAN_QUERY: u8 = 1 << 2;

const FILTER_INCLUDE_TRIGGERS: u32 = 1 << 0;
const FILTER_RESPECT_CAN_QUERY: u32 = 1 << 1;
const FILTER_HAS_EXCLUDE: u32 = 1 << 2;
const FILTER_HAS_INCLUDE: u32 = 1 << 3;

const SHAPE_AABB: u8 = 0;
const SHAPE_SPHERE: u8 = 1;
const SHAPE_OBB: u8 = 2;

#[inline]
fn cell_hash(cx: i32, cy: i32, cz: i32, mask: usize) -> usize {
    let h = (cx as u32).wrapping_mul(73_856_093)
        ^ (cy as u32).wrapping_mul(19_349_663)
        ^ (cz as u32).wrapping_mul(83_492_791);
    (h as usize) & mask
}

#[inline]
fn cell_coord(v: f32, inv_cell: f32) -> i32 {
    (v * inv_cell).floor() as i32
}

struct FlatGrid {
    heads: Vec<u32>,
    mask: usize,
    entry_body: Vec<u32>,
    entry_next: Vec<u32>,
    large: Vec<u32>,
    touched_buckets: Vec<usize>,
}

impl FlatGrid {
    fn new(table_size: usize) -> Self {
        let cap = table_size.next_power_of_two().max(256);
        Self {
            heads: vec![EMPTY_HEAD; cap],
            mask: cap - 1,
            entry_body: Vec::new(),
            entry_next: Vec::new(),
            large: Vec::new(),
            touched_buckets: Vec::new(),
        }
    }

    fn ensure_table(&mut self, desired: usize) {
        let cap = desired.next_power_of_two().max(256);
        if cap > self.heads.len() {
            self.heads.resize(cap, EMPTY_HEAD);
            self.heads.fill(EMPTY_HEAD);
            self.mask = cap - 1;
            self.touched_buckets.clear();
        }
    }

    fn clear_fast(&mut self) {
        if self.touched_buckets.len() * 4 < self.heads.len() {
            for &b in &self.touched_buckets {
                self.heads[b] = EMPTY_HEAD;
            }
        } else {
            self.heads.fill(EMPTY_HEAD);
        }
        self.touched_buckets.clear();
        self.entry_body.clear();
        self.entry_next.clear();
        self.large.clear();
    }

    #[inline]
    fn insert(&mut self, idx: u32, aabb: &[f32], inv_cell: f32) -> bool {
        let min_x = cell_coord(aabb[0], inv_cell);
        let min_y = cell_coord(aabb[1], inv_cell);
        let min_z = cell_coord(aabb[2], inv_cell);
        let max_x = cell_coord(aabb[3], inv_cell);
        let max_y = cell_coord(aabb[4], inv_cell);
        let max_z = cell_coord(aabb[5], inv_cell);

        if (max_x as i64 - min_x as i64) >= MAX_CELL_SPAN
            || (max_y as i64 - min_y as i64) >= MAX_CELL_SPAN
            || (max_z as i64 - min_z as i64) >= MAX_CELL_SPAN
        {
            self.large.push(idx);
            return true;
        }

        for cx in min_x..=max_x {
            for cy in min_y..=max_y {
                for cz in min_z..=max_z {
                    let b = cell_hash(cx, cy, cz, self.mask);
                    let prev = self.heads[b];
                    if prev == EMPTY_HEAD {
                        self.touched_buckets.push(b);
                    }
                    let node = self.entry_body.len() as u32;
                    self.entry_body.push(idx);
                    self.entry_next.push(prev);
                    self.heads[b] = node;
                }
            }
        }
        false
    }
}

struct SpatialWorld {
    inv_cell: f32,
    count: usize,
    aabbs: Vec<f32>,
    flags: Vec<u8>,
    shapes: Vec<f32>,
    is_large: Vec<u8>,
    dynamic_indices: Vec<u32>,
    static_grid: FlatGrid,
    dyn_grid: FlatGrid,
    static_dirty: bool,
    dyn_dirty: bool,
    seen_stamp: Vec<u32>,
    stamp_gen: u32,
}

impl SpatialWorld {
    fn new(cell_size: f32) -> Self {
        let cs = if cell_size > 0.0 && cell_size.is_finite() { cell_size } else { 16.0 };
        Self {
            inv_cell: 1.0 / cs,
            count: 0,
            aabbs: Vec::new(),
            flags: Vec::new(),
            shapes: Vec::new(),
            is_large: Vec::new(),
            dynamic_indices: Vec::new(),
            static_grid: FlatGrid::new(1024),
            dyn_grid: FlatGrid::new(256),
            static_dirty: true,
            dyn_dirty: true,
            seen_stamp: Vec::new(),
            stamp_gen: 0,
        }
    }

    #[inline]
    fn next_stamp(&mut self) -> u32 {
        self.stamp_gen = self.stamp_gen.wrapping_add(1);
        if self.stamp_gen == 0 {
            self.seen_stamp.fill(0);
            self.stamp_gen = 1;
        }
        self.stamp_gen
    }

    fn rebuild_static(&mut self) {
        self.static_grid.ensure_table(self.count * 4);
        self.static_grid.clear_fast();
        // Insert in reverse index order so singly-linked bucket traversal visits
        // bodies in ascending index order, matching TypeScript Array.push order.
        for i in (0..self.count).rev() {
            if (self.flags[i] & FLAG_DYNAMIC) != 0 {
                continue;
            }
            let base = i * 6;
            let large = self.static_grid.insert(i as u32, &self.aabbs[base..base + 6], self.inv_cell);
            self.is_large[i] = if large { 1 } else { 0 };
        }
        self.static_grid.large.reverse();
        self.static_dirty = false;
    }

    fn rebuild_dynamic(&mut self) {
        self.dyn_grid.ensure_table(self.dynamic_indices.len() * 8);
        self.dyn_grid.clear_fast();
        for &idx in self.dynamic_indices.iter().rev() {
            let i = idx as usize;
            let base = i * 6;
            let large = self.dyn_grid.insert(idx, &self.aabbs[base..base + 6], self.inv_cell);
            self.is_large[i] = if large { 1 } else { 0 };
        }
        self.dyn_grid.large.reverse();
        self.dyn_dirty = false;
    }

    #[inline]
    fn ensure_grids(&mut self) {
        if self.static_dirty {
            self.rebuild_static();
        }
        if self.dyn_dirty {
            self.rebuild_dynamic();
        }
    }

    #[inline]
    fn aabb_overlap(&self, a: usize, b: usize) -> bool {
        let ba = a * 6;
        let bb = b * 6;
        self.aabbs[ba] <= self.aabbs[bb + 3]
            && self.aabbs[ba + 3] >= self.aabbs[bb]
            && self.aabbs[ba + 1] <= self.aabbs[bb + 4]
            && self.aabbs[ba + 4] >= self.aabbs[bb + 1]
            && self.aabbs[ba + 2] <= self.aabbs[bb + 5]
            && self.aabbs[ba + 5] >= self.aabbs[bb + 2]
    }
}

struct WorldRegistry {
    worlds: Vec<Option<SpatialWorld>>,
}

struct SyncRegistry(UnsafeCell<WorldRegistry>);
unsafe impl Sync for SyncRegistry {}

static REGISTRY: SyncRegistry = SyncRegistry(UnsafeCell::new(WorldRegistry {
    worlds: Vec::new(),
}));

fn get_world_mut(handle: u32) -> Option<&'static mut SpatialWorld> {
    if handle == 0 {
        return None;
    }
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        reg.worlds.get_mut((handle - 1) as usize).and_then(|slot| slot.as_mut())
    }
}

/// Create a persistent spatial hash world and return its 1-based handle.
pub fn bp_create(cell_size: f32) -> u32 {
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        for (idx, slot) in reg.worlds.iter_mut().enumerate() {
            if slot.is_none() {
                *slot = Some(SpatialWorld::new(cell_size));
                return (idx + 1) as u32;
            }
        }
        reg.worlds.push(Some(SpatialWorld::new(cell_size)));
        reg.worlds.len() as u32
    }
}

/// Destroy a persistent spatial hash world and release its backing memory.
pub fn bp_destroy(handle: u32) {
    if handle == 0 {
        return;
    }
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        if let Some(slot) = reg.worlds.get_mut((handle - 1) as usize) {
            *slot = None;
        }
    }
}

/// Bulk-upload all body AABBs, flags, and optional shape descriptors into the world.
pub fn bp_sync_all(
    handle: u32,
    aabbs: *const f32,
    flags: *const u8,
    shapes: *const f32,
    count: usize,
) -> u32 {
    let Some(world) = get_world_mut(handle) else {
        return 0;
    };
    world.count = count;
    world.aabbs.resize(count * 6, 0.0);
    world.flags.resize(count, 0);
    world.shapes.resize(count * 16, 0.0);
    world.is_large.resize(count, 0);
    world.seen_stamp.resize(count, 0);
    world.dynamic_indices.clear();

    if count > 0 && !aabbs.is_null() && !flags.is_null() {
        unsafe {
            world.aabbs.copy_from_slice(std::slice::from_raw_parts(aabbs, count * 6));
            world.flags.copy_from_slice(std::slice::from_raw_parts(flags, count));
            if !shapes.is_null() {
                world.shapes.copy_from_slice(std::slice::from_raw_parts(shapes, count * 16));
            }
        }
        for i in 0..count {
            if (world.flags[i] & FLAG_DYNAMIC) != 0 {
                world.dynamic_indices.push(i as u32);
            }
        }
    }

    world.static_dirty = true;
    world.dyn_dirty = true;
    1
}

/// Incrementally update only the bodies whose transforms/flags changed since last step.
pub fn bp_update_dirty(
    handle: u32,
    indices: *const u32,
    aabbs: *const f32,
    flags: *const u8,
    shapes: *const f32,
    dirty_count: usize,
) {
    let Some(world) = get_world_mut(handle) else {
        return;
    };
    if dirty_count == 0 || indices.is_null() || aabbs.is_null() || flags.is_null() {
        return;
    }

    let idxs = unsafe { std::slice::from_raw_parts(indices, dirty_count) };
    let in_aabbs = unsafe { std::slice::from_raw_parts(aabbs, dirty_count * 6) };
    let in_flags = unsafe { std::slice::from_raw_parts(flags, dirty_count) };
    let in_shapes = if shapes.is_null() {
        &[][..]
    } else {
        unsafe { std::slice::from_raw_parts(shapes, dirty_count * 16) }
    };

    let mut dyn_membership_changed = false;

    for d in 0..dirty_count {
        let i = idxs[d] as usize;
        if i >= world.count {
            continue;
        }
        let prev_dyn = (world.flags[i] & FLAG_DYNAMIC) != 0;
        let next_dyn = (in_flags[d] & FLAG_DYNAMIC) != 0;

        let dst_aabb = i * 6;
        let src_aabb = d * 6;
        world.aabbs[dst_aabb..dst_aabb + 6].copy_from_slice(&in_aabbs[src_aabb..src_aabb + 6]);
        world.flags[i] = in_flags[d];

        if !in_shapes.is_empty() {
            let dst_s = i * 16;
            let src_s = d * 16;
            world.shapes[dst_s..dst_s + 16].copy_from_slice(&in_shapes[src_s..src_s + 16]);
        }

        if prev_dyn != next_dyn {
            dyn_membership_changed = true;
            world.static_dirty = true;
            world.dyn_dirty = true;
        } else if next_dyn {
            world.dyn_dirty = true;
        } else {
            world.static_dirty = true;
        }
    }

    if dyn_membership_changed {
        world.dynamic_indices.clear();
        for i in 0..world.count {
            if (world.flags[i] & FLAG_DYNAMIC) != 0 {
                world.dynamic_indices.push(i as u32);
            }
        }
    }
}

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
fn test_ray_body(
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
