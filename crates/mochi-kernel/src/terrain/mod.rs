// Voxel terrain mesh generator (exposed-face and 2D greedy meshing) and
// scanline-merged static collider builder.

mod chunk_gen;
mod colliders;
mod greedy;
mod sculpt;
mod volume;
mod resample;
pub use resample::resample;
pub use volume::Volume;
mod raster;
mod biome_mix;
pub use biome_mix::mix_biomes;
pub use raster::rasterize;

pub use chunk_gen::{evaluate_world_cell, generate_terrain_chunk};
pub use colliders::build_terrain_colliders;
pub use sculpt::apply_terrain_brush;

pub(super) const SIDE_SHADE: f32 = 0.72;
pub(super) const BOTTOM_SHADE: f32 = 0.48;

pub(super) struct MeshWriter<'a> {
    pub(super) pos: &'a mut [f32],
    pub(super) norm: &'a mut [f32],
    pub(super) col: &'a mut [f32],
    pub(super) quads: usize,
    pub(super) max_quads: usize,
}

impl<'a> MeshWriter<'a> {
    #[inline]
    pub(super) fn push_quad(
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
pub(super) fn palette_color(palette: &[f32], palette_len: usize, mat: u8) -> [f32; 3] {
    let idx = (mat as usize).min(palette_len.saturating_sub(1)) * 3;
    if idx + 2 < palette.len() {
        [palette[idx], palette[idx + 1], palette[idx + 2]]
    } else {
        [0.3, 0.6, 0.3]
    }
}

#[inline]
pub(super) fn scale_rgb(c: [f32; 3], f: f32) -> [f32; 3] {
    [c[0] * f, c[1] * f, c[2] * f]
}

#[inline]
pub(super) fn height_at(heights: &[u8], width: usize, depth: usize, x: isize, z: isize) -> u8 {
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
        greedy::emit_greedy_faces(h_slice, m_slice, pal, palette_len, width, depth, cell_size, voxel_height, &mut writer);
    } else {
        emit_exposed_faces(h_slice, m_slice, pal, palette_len, width, depth, cell_size, voxel_height, &mut writer);
    }

    writer.quads as u32
}
