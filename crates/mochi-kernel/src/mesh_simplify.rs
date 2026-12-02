// Vertex-clustering mesh decimation for level-of-detail (LOD) generation.
// Uses a deterministic flat open-addressed table instead of std::collections::HashMap
// so the WASM kernel carries zero hashbrown/SipHash/TLS overhead.

const EMPTY_KEY: [u32; 3] = [u32::MAX, u32::MAX, u32::MAX];

#[inline(always)]
fn hash_triple(k: [u32; 3]) -> usize {
    let mut h = (k[0] as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15)
        ^ (k[1] as u64).wrapping_mul(0xbf58_476d_1ce4_e5b9)
        ^ (k[2] as u64).wrapping_mul(0x94d0_49bb_1331_11eb);
    h ^= h >> 30;
    h = h.wrapping_mul(0xbf58_476d_1ce4_e5b9);
    (h ^ (h >> 27)) as usize
}

struct FlatTripleMap {
    keys: Vec<[u32; 3]>,
    vals: Vec<u32>,
    len: usize,
}

impl FlatTripleMap {
    fn with_capacity(expected: usize) -> Self {
        let cap = expected.saturating_mul(2).next_power_of_two().max(64);
        Self {
            keys: vec![EMPTY_KEY; cap],
            vals: vec![0u32; cap],
            len: 0,
        }
    }

    fn grow(&mut self) {
        let new_cap = (self.keys.len() * 2).max(64);
        let mask = new_cap - 1;
        let mut new_keys = vec![EMPTY_KEY; new_cap];
        let mut new_vals = vec![0u32; new_cap];
        for i in 0..self.keys.len() {
            let k = self.keys[i];
            if k == EMPTY_KEY {
                continue;
            }
            let mut slot = hash_triple(k) & mask;
            while new_keys[slot] != EMPTY_KEY {
                slot = (slot + 1) & mask;
            }
            new_keys[slot] = k;
            new_vals[slot] = self.vals[i];
        }
        self.keys = new_keys;
        self.vals = new_vals;
    }

    /// Returns `(value, inserted)` — if `key` exists returns existing value and `false`,
    /// otherwise inserts `new_val` and returns `(new_val, true)`.
    #[inline]
    fn get_or_insert(&mut self, key: [u32; 3], new_val: u32) -> (u32, bool) {
        if self.len.saturating_mul(2) >= self.keys.len() {
            self.grow();
        }
        let mask = self.keys.len() - 1;
        let mut slot = hash_triple(key) & mask;
        loop {
            let cur = self.keys[slot];
            if cur == key {
                return (self.vals[slot], false);
            }
            if cur == EMPTY_KEY {
                self.keys[slot] = key;
                self.vals[slot] = new_val;
                self.len += 1;
                return (new_val, true);
            }
            slot = (slot + 1) & mask;
        }
    }
}

pub fn simplify_mesh(
    positions: *const f32,
    vertex_count: usize,
    indices: *const u32,
    index_count: usize,
    cell_size: f32,
    out_positions: *mut f32,
    out_indices: *mut u32,
    out_source: *mut u32,
    out_counts: *mut u32,
) -> u32 {
    if positions.is_null()
        || indices.is_null()
        || out_positions.is_null()
        || out_indices.is_null()
        || out_source.is_null()
        || out_counts.is_null()
    {
        return 0;
    }
    if vertex_count == 0
        || index_count < 3
        || index_count % 3 != 0
        || !(cell_size > 0.0)
        || !cell_size.is_finite()
    {
        return 0;
    }

    let verts = unsafe { std::slice::from_raw_parts(positions, vertex_count * 3) };
    let tris = unsafe { std::slice::from_raw_parts(indices, index_count) };

    let mut min = [f32::INFINITY; 3];
    for index in 0..vertex_count {
        for axis in 0..3 {
            let value = verts[index * 3 + axis];
            if !value.is_finite() {
                return 0;
            }
            if value < min[axis] {
                min[axis] = value;
            }
        }
    }

    let mut clusters = FlatTripleMap::with_capacity(vertex_count.min(4096));
    let mut cluster_of_vertex = vec![0u32; vertex_count];
    let mut sums: Vec<[f64; 3]> = Vec::new();
    let mut counts: Vec<u32> = Vec::new();

    for index in 0..vertex_count {
        let mut key = [0u32; 3];
        for axis in 0..3 {
            let raw = (verts[index * 3 + axis] - min[axis]) / cell_size;
            let cell = if !(raw > 0.0) {
                0.0
            } else if raw > 1_000_000.0 {
                1_000_000.0
            } else {
                raw
            };
            key[axis] = cell.floor() as u32;
        }

        let next_id = sums.len() as u32;
        let (slot, inserted) = clusters.get_or_insert(key, next_id);
        if inserted {
            sums.push([0.0; 3]);
            counts.push(0);
        }

        cluster_of_vertex[index] = slot;
        let base = index * 3;
        for axis in 0..3 {
            sums[slot as usize][axis] += verts[base + axis] as f64;
        }
        counts[slot as usize] += 1;
    }

    let cluster_count = sums.len();
    let mut best_source = vec![0u32; cluster_count];
    let mut best_distance = vec![f64::INFINITY; cluster_count];
    for index in 0..vertex_count {
        let slot = cluster_of_vertex[index] as usize;
        let divisor = counts[slot].max(1) as f64;
        let base = index * 3;
        let mut distance = 0.0f64;
        for axis in 0..3 {
            let delta = verts[base + axis] as f64 - sums[slot][axis] / divisor;
            distance += delta * delta;
        }
        if distance < best_distance[slot] {
            best_distance[slot] = distance;
            best_source[slot] = index as u32;
        }
    }

    let out_pos = unsafe { std::slice::from_raw_parts_mut(out_positions, cluster_count * 3) };
    let out_src = unsafe { std::slice::from_raw_parts_mut(out_source, cluster_count) };
    for slot in 0..cluster_count {
        let source = best_source[slot] as usize;
        out_src[slot] = best_source[slot];
        for axis in 0..3 {
            out_pos[slot * 3 + axis] = verts[source * 3 + axis];
        }
    }

    let mut seen = FlatTripleMap::with_capacity((index_count / 3).min(4096));
    let out_idx = unsafe { std::slice::from_raw_parts_mut(out_indices, index_count) };
    let mut written = 0usize;
    for tri in 0..(index_count / 3) {
        let base = tri * 3;
        let mut corners = [0u32; 3];
        for corner in 0..3 {
            let raw = tris[base + corner] as usize;
            if raw >= vertex_count {
                return 0;
            }
            corners[corner] = cluster_of_vertex[raw];
        }
        if corners[0] == corners[1] || corners[1] == corners[2] || corners[0] == corners[2] {
            continue;
        }
        let mut key = corners;
        key.sort_unstable();
        if !seen.get_or_insert(key, 1).1 {
            continue;
        }
        out_idx[written] = corners[0];
        out_idx[written + 1] = corners[1];
        out_idx[written + 2] = corners[2];
        written += 3;
    }

    unsafe {
        let counts_out = std::slice::from_raw_parts_mut(out_counts, 2);
        counts_out[0] = cluster_count as u32;
        counts_out[1] = written as u32;
    }

    (written / 3) as u32
}
