// Flat spatial hash grid and partitioned static/dynamic world storage.

use super::{EMPTY_HEAD, FLAG_DYNAMIC};

const MAX_CELL_SPAN: i64 = 4;

#[inline]
pub(super) fn cell_hash(cx: i32, cy: i32, cz: i32, mask: usize) -> usize {
    let h = (cx as u32).wrapping_mul(73_856_093)
        ^ (cy as u32).wrapping_mul(19_349_663)
        ^ (cz as u32).wrapping_mul(83_492_791);
    (h as usize) & mask
}

#[inline]
pub(super) fn cell_coord(v: f32, inv_cell: f32) -> i32 {
    (v * inv_cell).floor() as i32
}

pub(super) struct FlatGrid {
    pub(super) heads: Vec<u32>,
    pub(super) mask: usize,
    pub(super) entry_body: Vec<u32>,
    pub(super) entry_next: Vec<u32>,
    pub(super) large: Vec<u32>,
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

pub(super) struct SpatialWorld {
    pub(super) inv_cell: f32,
    pub(super) count: usize,
    pub(super) aabbs: Vec<f32>,
    pub(super) flags: Vec<u8>,
    pub(super) shapes: Vec<f32>,
    pub(super) is_large: Vec<u8>,
    pub(super) dynamic_indices: Vec<u32>,
    pub(super) static_grid: FlatGrid,
    pub(super) dyn_grid: FlatGrid,
    pub(super) static_dirty: bool,
    pub(super) dyn_dirty: bool,
    pub(super) seen_stamp: Vec<u32>,
    stamp_gen: u32,
}

impl SpatialWorld {
    pub(super) fn new(cell_size: f32) -> Self {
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
    pub(super) fn next_stamp(&mut self) -> u32 {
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
    pub(super) fn ensure_grids(&mut self) {
        if self.static_dirty {
            self.rebuild_static();
        }
        if self.dyn_dirty {
            self.rebuild_dynamic();
        }
    }

    #[inline]
    pub(super) fn aabb_overlap(&self, a: usize, b: usize) -> bool {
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
