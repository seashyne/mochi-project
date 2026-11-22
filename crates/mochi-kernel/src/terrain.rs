// Voxel terrain mesh generator (exposed-face and 2D greedy meshing) and
// scanline-merged static collider builder.

const SIDE_SHADE: f32 = 0.72;
const BOTTOM_SHADE: f32 = 0.48;

struct MeshWriter<'a> {
    pos: &'a mut [f32],
    norm: &'a mut [f32],
    col: &'a mut [f32],
    quads: usize,
    max_quads: usize,
}

impl<'a> MeshWriter<'a> {
    #[inline]
    fn push_quad(
        &mut self,
        p0: [f32; 3],
        p1: [f32; 3],
        p2: [f32; 3],
        p3: [f32; 3],
        n: [f32; 3],
        c: [f32; 3],
    ) {
        if self.quads >= self.max_quads {
            return;
        }
        let base = self.quads * 18;
        self.quads += 1;
        let verts = [p0, p1, p2, p0, p2, p3];
        for (vi, v) in verts.iter().enumerate() {
            let o = base + vi * 3;
            self.pos[o] = v[0];
            self.pos[o + 1] = v[1];
            self.pos[o + 2] = v[2];
            self.norm[o] = n[0];
            self.norm[o + 1] = n[1];
            self.norm[o + 2] = n[2];
            self.col[o] = c[0];
            self.col[o + 1] = c[1];
            self.col[o + 2] = c[2];
        }
    }
}

#[inline]
fn palette_color(palette: &[f32], palette_len: usize, mat: u8) -> [f32; 3] {
    let idx = (mat as usize).min(palette_len.saturating_sub(1)) * 3;
    if idx + 2 < palette.len() {
        [palette[idx], palette[idx + 1], palette[idx + 2]]
    } else {
        [0.3, 0.6, 0.3]
    }
}

#[inline]
fn scale_rgb(c: [f32; 3], f: f32) -> [f32; 3] {
    [c[0] * f, c[1] * f, c[2] * f]
}

#[inline]
fn height_at(heights: &[u8], width: usize, depth: usize, x: isize, z: isize) -> u8 {
    if x < 0 || z < 0 || x >= width as isize || z >= depth as isize {
        return 0;
    }
    heights[z as usize * width + x as usize]
}

fn emit_exposed_faces(
    heights: &[u8],
    materials: &[u8],
    palette: &[f32],
    palette_len: usize,
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    w: &mut MeshWriter,
) {
    let half_w = -(width as f32 * cell_size) * 0.5;
    let half_d = -(depth as f32 * cell_size) * 0.5;

    for z in 0..depth {
        let z0 = half_d + z as f32 * cell_size;
        let z1 = z0 + cell_size;
        let zi = z as isize;
        for x in 0..width {
            let idx = z * width + x;
            let h = heights[idx];
            if h == 0 {
                continue;
            }
            let y = h as f32 * voxel_height;
            let x0 = half_w + x as f32 * cell_size;
            let x1 = x0 + cell_size;
            let xi = x as isize;

            let top = palette_color(palette, palette_len, materials[idx]);
            let side = scale_rgb(top, SIDE_SHADE);
            let bottom = scale_rgb(top, BOTTOM_SHADE);

            w.push_quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0.0, 1.0, 0.0], top);
            w.push_quad([x0, 0.0, z1], [x0, 0.0, z0], [x1, 0.0, z0], [x1, 0.0, z1], [0.0, -1.0, 0.0], bottom);

            let east = height_at(heights, width, depth, xi + 1, zi) as f32 * voxel_height;
            if east < y {
                w.push_quad([x1, east, z0], [x1, y, z0], [x1, y, z1], [x1, east, z1], [1.0, 0.0, 0.0], side);
            }
            let west = height_at(heights, width, depth, xi - 1, zi) as f32 * voxel_height;
            if west < y {
                w.push_quad([x0, west, z1], [x0, y, z1], [x0, y, z0], [x0, west, z0], [-1.0, 0.0, 0.0], side);
            }
            let south = height_at(heights, width, depth, xi, zi + 1) as f32 * voxel_height;
            if south < y {
                w.push_quad([x1, south, z1], [x1, y, z1], [x0, y, z1], [x0, south, z1], [0.0, 0.0, 1.0], side);
            }
            let north = height_at(heights, width, depth, xi, zi - 1) as f32 * voxel_height;
            if north < y {
                w.push_quad([x0, north, z0], [x0, y, z0], [x1, y, z0], [x1, north, z0], [0.0, 0.0, -1.0], side);
            }
        }
    }
}

fn emit_greedy_faces(
    heights: &[u8],
    materials: &[u8],
    palette: &[f32],
    palette_len: usize,
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    w: &mut MeshWriter,
) {
    let half_w = -(width as f32 * cell_size) * 0.5;
    let half_d = -(depth as f32 * cell_size) * 0.5;
    let cells = width * depth;
    let mut visited = vec![0u8; cells];

    // 1. Greedy top faces: merge maximal rectangles sharing (height, material).
    for z in 0..depth {
        for x in 0..width {
            let idx = z * width + x;
            let h = heights[idx];
            if h == 0 || visited[idx] != 0 {
                continue;
            }
            let mat = materials[idx];
            let mut x1 = x + 1;
            while x1 < width {
                let n = z * width + x1;
                if visited[n] != 0 || heights[n] != h || materials[n] != mat {
                    break;
                }
                x1 += 1;
            }
            let mut z1 = z + 1;
            'grow_top: while z1 < depth {
                let row = z1 * width;
                for px in x..x1 {
                    let n = row + px;
                    if visited[n] != 0 || heights[n] != h || materials[n] != mat {
                        break 'grow_top;
                    }
                }
                z1 += 1;
            }
            for rz in z..z1 {
                let row = rz * width;
                for rx in x..x1 {
                    visited[row + rx] = 1;
                }
            }
            let wx0 = half_w + x as f32 * cell_size;
            let wx1 = half_w + x1 as f32 * cell_size;
            let wz0 = half_d + z as f32 * cell_size;
            let wz1 = half_d + z1 as f32 * cell_size;
            let y = h as f32 * voxel_height;
            let top = palette_color(palette, palette_len, mat);
            w.push_quad([wx0, y, wz0], [wx0, y, wz1], [wx1, y, wz1], [wx1, y, wz0], [0.0, 1.0, 0.0], top);
        }
    }

    // 2. Greedy bottom faces: merge maximal non-zero rectangles sharing material.
    visited.fill(0);
    for z in 0..depth {
        for x in 0..width {
            let idx = z * width + x;
            if heights[idx] == 0 || visited[idx] != 0 {
                continue;
            }
            let mat = materials[idx];
            let mut x1 = x + 1;
            while x1 < width {
                let n = z * width + x1;
                if visited[n] != 0 || heights[n] == 0 || materials[n] != mat {
                    break;
                }
                x1 += 1;
            }
            let mut z1 = z + 1;
            'grow_bot: while z1 < depth {
                let row = z1 * width;
                for px in x..x1 {
                    let n = row + px;
                    if visited[n] != 0 || heights[n] == 0 || materials[n] != mat {
                        break 'grow_bot;
                    }
                }
                z1 += 1;
            }
            for rz in z..z1 {
                let row = rz * width;
                for rx in x..x1 {
                    visited[row + rx] = 1;
                }
            }
            let wx0 = half_w + x as f32 * cell_size;
            let wx1 = half_w + x1 as f32 * cell_size;
            let wz0 = half_d + z as f32 * cell_size;
            let wz1 = half_d + z1 as f32 * cell_size;
            let bottom = scale_rgb(palette_color(palette, palette_len, mat), BOTTOM_SHADE);
            w.push_quad([wx0, 0.0, wz1], [wx0, 0.0, wz0], [wx1, 0.0, wz0], [wx1, 0.0, wz1], [0.0, -1.0, 0.0], bottom);
        }
    }

    // 3. Greedy East (+X) and West (-X) vertical walls along Z.
    for x in 0..width {
        let xi = x as isize;
        let wx0 = half_w + x as f32 * cell_size;
        let wx1 = wx0 + cell_size;
        for &(dx, nx, wall_x) in &[(1isize, 1.0f32, wx1), (-1isize, -1.0f32, wx0)] {
            let mut z = 0usize;
            while z < depth {
                let idx = z * width + x;
                let h = heights[idx];
                let nb = height_at(heights, width, depth, xi + dx, z as isize);
                if h <= nb {
                    z += 1;
                    continue;
                }
                let mat = materials[idx];
                let mut z1 = z + 1;
                while z1 < depth {
                    let n_idx = z1 * width + x;
                    let nh = heights[n_idx];
                    let nnb = height_at(heights, width, depth, xi + dx, z1 as isize);
                    if nh != h || nnb != nb || materials[n_idx] != mat {
                        break;
                    }
                    z1 += 1;
                }
                let wz0 = half_d + z as f32 * cell_size;
                let wz1 = half_d + z1 as f32 * cell_size;
                let y_lo = nb as f32 * voxel_height;
                let y_hi = h as f32 * voxel_height;
                let side = scale_rgb(palette_color(palette, palette_len, mat), SIDE_SHADE);
                if dx > 0 {
                    w.push_quad([wall_x, y_lo, wz0], [wall_x, y_hi, wz0], [wall_x, y_hi, wz1], [wall_x, y_lo, wz1], [nx, 0.0, 0.0], side);
                } else {
                    w.push_quad([wall_x, y_lo, wz1], [wall_x, y_hi, wz1], [wall_x, y_hi, wz0], [wall_x, y_lo, wz0], [nx, 0.0, 0.0], side);
                }
                z = z1;
            }
        }
    }

    // 4. Greedy South (+Z) and North (-Z) vertical walls along X.
    for z in 0..depth {
        let zi = z as isize;
        let wz0 = half_d + z as f32 * cell_size;
        let wz1 = wz0 + cell_size;
        for &(dz, nz, wall_z) in &[(1isize, 1.0f32, wz1), (-1isize, -1.0f32, wz0)] {
            let mut x = 0usize;
            while x < width {
                let idx = z * width + x;
                let h = heights[idx];
                let nb = height_at(heights, width, depth, x as isize, zi + dz);
                if h <= nb {
                    x += 1;
                    continue;
                }
                let mat = materials[idx];
                let mut x1 = x + 1;
                while x1 < width {
                    let n_idx = z * width + x1;
                    let nh = heights[n_idx];
                    let nnb = height_at(heights, width, depth, x1 as isize, zi + dz);
                    if nh != h || nnb != nb || materials[n_idx] != mat {
                        break;
                    }
                    x1 += 1;
                }
                let wx0 = half_w + x as f32 * cell_size;
                let wx1 = half_w + x1 as f32 * cell_size;
                let y_lo = nb as f32 * voxel_height;
                let y_hi = h as f32 * voxel_height;
                let side = scale_rgb(palette_color(palette, palette_len, mat), SIDE_SHADE);
                if dz > 0 {
                    w.push_quad([wx1, y_lo, wall_z], [wx1, y_hi, wall_z], [wx0, y_hi, wall_z], [wx0, y_lo, wall_z], [0.0, 0.0, nz], side);
                } else {
                    w.push_quad([wx0, y_lo, wall_z], [wx0, y_hi, wall_z], [wx1, y_hi, wall_z], [wx1, y_lo, wall_z], [0.0, 0.0, nz], side);
                }
                x = x1;
            }
        }
    }
}

/// Generates flat vertex buffers (positions, normals, vertex colors) for a voxel terrain grid.
/// `greedy = 0` emits per-cell exposed faces; `greedy = 1` runs 2D greedy merging.
/// Returns the number of quads written (each quad = 6 vertices = 18 floats).
pub fn build_terrain_mesh(
    heights: *const u8,
    materials: *const u8,
    palette_rgb: *const f32,
    palette_len: usize,
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    greedy: u32,
    max_quads: usize,
    out_positions: *mut f32,
    out_normals: *mut f32,
    out_colors: *mut f32,
) -> u32 {
    if heights.is_null()
        || materials.is_null()
        || palette_rgb.is_null()
        || out_positions.is_null()
        || out_normals.is_null()
        || out_colors.is_null()
        || width == 0
        || depth == 0
        || palette_len == 0
        || max_quads == 0
    {
        return 0;
    }

    let cells = width * depth;
    let h_slice = unsafe { std::slice::from_raw_parts(heights, cells) };
    let m_slice = unsafe { std::slice::from_raw_parts(materials, cells) };
    let pal = unsafe { std::slice::from_raw_parts(palette_rgb, palette_len * 3) };
    let float_cap = max_quads * 18;
    let mut writer = MeshWriter {
        pos: unsafe { std::slice::from_raw_parts_mut(out_positions, float_cap) },
        norm: unsafe { std::slice::from_raw_parts_mut(out_normals, float_cap) },
        col: unsafe { std::slice::from_raw_parts_mut(out_colors, float_cap) },
        quads: 0,
        max_quads,
    };

    if greedy != 0 {
        emit_greedy_faces(h_slice, m_slice, pal, palette_len, width, depth, cell_size, voxel_height, &mut writer);
    } else {
        emit_exposed_faces(h_slice, m_slice, pal, palette_len, width, depth, cell_size, voxel_height, &mut writer);
    }

    writer.quads as u32
}

#[derive(Clone, Copy)]
struct RunEntry {
    x0: u32,
    x1: u32,
    h: u32,
    rect_idx: usize,
}

#[inline]
fn quantize(value: u8, step: u32) -> u32 {
    if step <= 1 {
        value as u32
    } else {
        ((value as f32 / step as f32) + 0.5).floor() as u32 * step
    }
}

fn build_rects_pass(
    heights: &[u8],
    width: usize,
    depth: usize,
    step: u32,
    rects: &mut Vec<[u32; 5]>,
    prev_runs: &mut Vec<RunEntry>,
    curr_runs: &mut Vec<RunEntry>,
) {
    rects.clear();
    prev_runs.clear();
    curr_runs.clear();

    for z in 0..depth {
        curr_runs.clear();
        let row = z * width;
        let mut p = 0usize;
        let mut x = 0usize;
        while x < width {
            let h = quantize(heights[row + x], step);
            let mut x1 = x + 1;
            while x1 < width && quantize(heights[row + x1], step) == h {
                x1 += 1;
            }
            if h > 0 {
                let ux0 = x as u32;
                let ux1 = x1 as u32;
                while p < prev_runs.len() && prev_runs[p].x0 < ux0 {
                    p += 1;
                }
                if p < prev_runs.len()
                    && prev_runs[p].x0 == ux0
                    && prev_runs[p].x1 == ux1
                    && prev_runs[p].h == h
                {
                    let r_idx = prev_runs[p].rect_idx;
                    rects[r_idx][3] = (z + 1) as u32;
                    curr_runs.push(RunEntry { x0: ux0, x1: ux1, h, rect_idx: r_idx });
                    p += 1;
                } else {
                    let r_idx = rects.len();
                    rects.push([ux0, ux1, z as u32, (z + 1) as u32, h]);
                    curr_runs.push(RunEntry { x0: ux0, x1: ux1, h, rect_idx: r_idx });
                }
            }
            x = x1;
        }
        std::mem::swap(prev_runs, curr_runs);
    }
}

/// Merges equal-height terrain cells into axis-aligned collider rectangles using
/// a zero-HashMap two-pointer scanline merge. Writes 5 u32s per rect:
/// `[x0, x1, z0, z1, height]` and returns the number of rectangles written.
pub fn build_terrain_colliders(
    heights: *const u8,
    width: usize,
    depth: usize,
    max_rects: usize,
    out_rects: *mut u32,
) -> u32 {
    if heights.is_null() || out_rects.is_null() || width == 0 || depth == 0 || max_rects == 0 {
        return 0;
    }
    let h_slice = unsafe { std::slice::from_raw_parts(heights, width * depth) };
    let mut rects: Vec<[u32; 5]> = Vec::with_capacity(max_rects.min(512));
    let mut prev_runs: Vec<RunEntry> = Vec::with_capacity(width);
    let mut curr_runs: Vec<RunEntry> = Vec::with_capacity(width);

    for &step in &[1u32, 2, 4, 8] {
        build_rects_pass(h_slice, width, depth, step, &mut rects, &mut prev_runs, &mut curr_runs);
        if rects.len() <= max_rects {
            break;
        }
    }

    let count = rects.len().min(max_rects);
    let out = unsafe { std::slice::from_raw_parts_mut(out_rects, count * 5) };
    for i in 0..count {
        let base = i * 5;
        out[base..base + 5].copy_from_slice(&rects[i]);
    }
    count as u32
}
