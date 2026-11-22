// Safe, idiomatic Rust native APIs over mochi-kernel for desktop and Android apps.
// When the `parallel` feature is enabled, lightmap baking parallelizes across charts
// using Rayon while preserving bit-exact output parity with the WASM kernel.

use crate::lightmap::{self, build_tangent_basis, clamp_u8, occluded_by_any};
use crate::terrain;

pub struct AtlasPackResult {
    pub packed_count: u32,
    pub rects: Vec<u32>,
}

pub struct LightmapBakeResult {
    pub texels_baked: u32,
    pub rgba: Vec<u8>,
}

pub struct TerrainMeshResult {
    pub quad_count: u32,
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
    pub colors: Vec<f32>,
}

pub fn pack_lightmap_atlas_safe(
    widths: &[u32],
    heights: &[u32],
    atlas_size: u32,
    padding: u32,
) -> AtlasPackResult {
    let count = widths.len().min(heights.len());
    let mut rects = vec![0u32; count * 4];
    if count == 0 || atlas_size == 0 {
        return AtlasPackResult { packed_count: 0, rects };
    }
    let packed_count = lightmap::pack_lightmap_atlas(
        widths.as_ptr(),
        heights.as_ptr(),
        count,
        atlas_size,
        padding,
        rects.as_mut_ptr(),
    );
    AtlasPackResult { packed_count, rects }
}

fn bake_single_chart(
    chart: &[f32],
    cw: usize,
    ch: usize,
    boxes: &[f32],
    occluder_count: usize,
    sun_dir: [f32; 3],
    sun_col: [f32; 3],
    amb_col: [f32; 3],
    local_dirs: &[[f32; 3]],
    ao_radius: f32,
) -> Vec<u8> {
    const BIAS: f32 = 0.025;
    const SUN_DIST: f32 = 500.0;

    let orig = [chart[0], chart[1], chart[2]];
    let u_ax = [chart[3], chart[4], chart[5]];
    let v_ax = [chart[6], chart[7], chart[8]];
    let n_len = (chart[9] * chart[9] + chart[10] * chart[10] + chart[11] * chart[11])
        .sqrt()
        .max(1e-6);
    let norm = [chart[9] / n_len, chart[10] / n_len, chart[11] / n_len];
    let (tang, bitang) = build_tangent_basis(norm[0], norm[1], norm[2]);
    let ndotl = (norm[0] * sun_dir[0] + norm[1] * sun_dir[1] + norm[2] * sun_dir[2]).max(0.0);
    let samples = local_dirs.len();

    let mut buf = vec![0u8; cw * ch * 4];
    for ty in 0..ch {
        let fv = (ty as f32 + 0.5) / (ch as f32);
        for tx in 0..cw {
            let fu = (tx as f32 + 0.5) / (cw as f32);
            let px = orig[0] + u_ax[0] * fu + v_ax[0] * fv + norm[0] * BIAS;
            let py = orig[1] + u_ax[1] * fu + v_ax[1] * fv + norm[1] * BIAS;
            let pz = orig[2] + u_ax[2] * fu + v_ax[2] * fv + norm[2] * BIAS;

            let sun_vis = if ndotl > 0.0
                && !occluded_by_any(
                    px, py, pz, sun_dir[0], sun_dir[1], sun_dir[2], SUN_DIST, boxes, occluder_count,
                ) {
                1.0f32
            } else {
                0.0f32
            };

            let ao = if samples > 0 && ao_radius > 0.0 {
                let mut clear = 0usize;
                for ld in local_dirs {
                    let dx = tang[0] * ld[0] + norm[0] * ld[1] + bitang[0] * ld[2];
                    let dy = tang[1] * ld[0] + norm[1] * ld[1] + bitang[1] * ld[2];
                    let dz = tang[2] * ld[0] + norm[2] * ld[1] + bitang[2] * ld[2];
                    if !occluded_by_any(px, py, pz, dx, dy, dz, ao_radius, boxes, occluder_count) {
                        clear += 1;
                    }
                }
                (clear as f32) / (samples as f32)
            } else {
                1.0f32
            };

            let r = amb_col[0] * ao + sun_col[0] * ndotl * sun_vis;
            let g = amb_col[1] * ao + sun_col[1] * ndotl * sun_vis;
            let b = amb_col[2] * ao + sun_col[2] * ndotl * sun_vis;
            let dst = (ty * cw + tx) * 4;
            buf[dst] = clamp_u8(r);
            buf[dst + 1] = clamp_u8(g);
            buf[dst + 2] = clamp_u8(b);
            buf[dst + 3] = 255;
        }
    }
    buf
}

fn dilate_chart_seams(rgba: &mut [u8], atlas_size: usize, u0: usize, v0: usize, cw: usize, ch: usize) {
    if u0 > 0 {
        for ty in 0..ch {
            let src = ((v0 + ty) * atlas_size + u0) * 4;
            let dst = ((v0 + ty) * atlas_size + (u0 - 1)) * 4;
            rgba.copy_within(src..src + 4, dst);
        }
    }
    if u0 + cw < atlas_size {
        for ty in 0..ch {
            let src = ((v0 + ty) * atlas_size + (u0 + cw - 1)) * 4;
            let dst = ((v0 + ty) * atlas_size + (u0 + cw)) * 4;
            rgba.copy_within(src..src + 4, dst);
        }
    }
    if v0 > 0 {
        let row_start = (v0 * atlas_size + u0) * 4;
        let row_end = row_start + cw * 4;
        let dst = ((v0 - 1) * atlas_size + u0) * 4;
        rgba.copy_within(row_start..row_end, dst);
    }
    if v0 + ch < atlas_size {
        let row_start = ((v0 + ch - 1) * atlas_size + u0) * 4;
        let row_end = row_start + cw * 4;
        let dst = ((v0 + ch) * atlas_size + u0) * 4;
        rgba.copy_within(row_start..row_end, dst);
    }
}

pub fn bake_lightmap_safe(
    charts: &[f32],
    chart_rects: &[u32],
    occluders: &[f32],
    lighting_params: &[f32; 9],
    ao_samples: u32,
    ao_radius: f32,
    atlas_size: usize,
) -> LightmapBakeResult {
    let chart_count = (charts.len() / 12).min(chart_rects.len() / 4);
    let mut rgba = vec![0u8; atlas_size.saturating_mul(atlas_size).saturating_mul(4)];
    if chart_count == 0 || atlas_size == 0 {
        return LightmapBakeResult { texels_baked: 0, rgba };
    }

    let occluder_count = occluders.len() / 6;
    let lp = lighting_params;
    let sun_len = (lp[0] * lp[0] + lp[1] * lp[1] + lp[2] * lp[2]).sqrt().max(1e-6);
    let sun_dir = [lp[0] / sun_len, lp[1] / sun_len, lp[2] / sun_len];
    let sun_col = [lp[3], lp[4], lp[5]];
    let amb_col = [lp[6], lp[7], lp[8]];

    let samples = ao_samples.min(64) as usize;
    let mut local_dirs: Vec<[f32; 3]> = Vec::with_capacity(samples);
    let golden_angle = 2.399_963_1f32;
    for s in 0..samples {
        let t = (s as f32 + 0.5) / (samples as f32);
        let r = t.sqrt();
        let phi = (s as f32) * golden_angle;
        local_dirs.push([r * phi.cos(), (1.0 - t).max(0.05).sqrt(), r * phi.sin()]);
    }

    let jobs: Vec<(usize, usize, usize, usize, usize)> = (0..chart_count)
        .filter_map(|c| {
            let rb = c * 4;
            let u0 = chart_rects[rb] as usize;
            let v0 = chart_rects[rb + 1] as usize;
            let cw = chart_rects[rb + 2] as usize;
            let ch = chart_rects[rb + 3] as usize;
            if cw == 0 || ch == 0 || u0 + cw > atlas_size || v0 + ch > atlas_size {
                None
            } else {
                Some((c, u0, v0, cw, ch))
            }
        })
        .collect();

    #[cfg(feature = "parallel")]
    let baked_charts: Vec<(usize, usize, usize, usize, Vec<u8>)> = {
        use rayon::prelude::*;
        jobs.par_iter()
            .map(|&(c, u0, v0, cw, ch)| {
                let buf = bake_single_chart(
                    &charts[c * 12..c * 12 + 12],
                    cw, ch, occluders, occluder_count,
                    sun_dir, sun_col, amb_col, &local_dirs, ao_radius,
                );
                (u0, v0, cw, ch, buf)
            })
            .collect()
    };

    #[cfg(not(feature = "parallel"))]
    let baked_charts: Vec<(usize, usize, usize, usize, Vec<u8>)> = jobs
        .iter()
        .map(|&(c, u0, v0, cw, ch)| {
            let buf = bake_single_chart(
                &charts[c * 12..c * 12 + 12],
                cw, ch, occluders, occluder_count,
                sun_dir, sun_col, amb_col, &local_dirs, ao_radius,
            );
            (u0, v0, cw, ch, buf)
        })
        .collect();

    let mut texels_baked = 0u32;
    for (u0, v0, cw, ch, buf) in baked_charts {
        for ty in 0..ch {
            let src_start = ty * cw * 4;
            let dst_start = ((v0 + ty) * atlas_size + u0) * 4;
            rgba[dst_start..dst_start + cw * 4].copy_from_slice(&buf[src_start..src_start + cw * 4]);
        }
        dilate_chart_seams(&mut rgba, atlas_size, u0, v0, cw, ch);
        texels_baked = texels_baked.saturating_add((cw * ch) as u32);
    }

    LightmapBakeResult { texels_baked, rgba }
}

pub fn build_terrain_mesh_safe(
    heights: &[u8],
    materials: &[u8],
    palette_rgb: &[f32],
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    greedy: bool,
) -> TerrainMeshResult {
    let cells = width.saturating_mul(depth);
    if cells == 0 || heights.len() < cells || materials.len() < cells || palette_rgb.len() < 3 {
        return TerrainMeshResult {
            quad_count: 0,
            positions: Vec::new(),
            normals: Vec::new(),
            colors: Vec::new(),
        };
    }
    let max_quads = cells.saturating_mul(6).max(64);
    let mut positions = vec![0.0f32; max_quads * 18];
    let mut normals = vec![0.0f32; max_quads * 18];
    let mut colors = vec![0.0f32; max_quads * 18];
    let quad_count = terrain::build_terrain_mesh(
        heights.as_ptr(),
        materials.as_ptr(),
        palette_rgb.as_ptr(),
        palette_rgb.len() / 3,
        width,
        depth,
        cell_size,
        voxel_height,
        u32::from(greedy),
        max_quads,
        positions.as_mut_ptr(),
        normals.as_mut_ptr(),
        colors.as_mut_ptr(),
    );
    let used = (quad_count as usize) * 18;
    positions.truncate(used);
    normals.truncate(used);
    colors.truncate(used);
    TerrainMeshResult { quad_count, positions, normals, colors }
}

pub fn build_terrain_colliders_safe(heights: &[u8], width: usize, depth: usize) -> Vec<u32> {
    let cells = width.saturating_mul(depth);
    if cells == 0 || heights.len() < cells {
        return Vec::new();
    }
    let max_rects = cells.max(1);
    let mut rects = vec![0u32; max_rects * 5];
    let count = terrain::build_terrain_colliders(
        heights.as_ptr(),
        width,
        depth,
        max_rects,
        rects.as_mut_ptr(),
    ) as usize;
    rects.truncate(count * 5);
    rects
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lightmap_safe_matches_single_threaded_kernel_bit_exact() {
        let widths = [8u32, 12, 6, 10];
        let heights = [8u32, 10, 6, 8];
        let packed = pack_lightmap_atlas_safe(&widths, &heights, 64, 2);
        assert_eq!(packed.packed_count, 4);

        let charts: Vec<f32> = vec![
            -4.0, 0.0, -4.0, 8.0, 0.0, 0.0, 0.0, 0.0, 8.0, 0.0, 1.0, 0.0,
             0.0, 0.0,  0.0, 4.0, 0.0, 0.0, 0.0, 4.0, 0.0, 0.0, 0.0, 1.0,
             2.0, 1.0, -2.0, 3.0, 0.0, 0.0, 0.0, 0.0, 3.0, 0.0, 1.0, 0.0,
            -2.0, 0.0,  2.0, 5.0, 0.0, 0.0, 0.0, 3.0, 0.0, 0.0, 0.0, -1.0,
        ];
        let occluders: Vec<f32> = vec![
            -1.0, 0.0, -1.0, 1.0, 3.0, 1.0,
             1.5, 0.0,  1.5, 2.5, 2.0, 2.5,
        ];
        let lp = [0.6f32, 0.8, 0.4, 1.0, 0.95, 0.85, 0.25, 0.28, 0.35];

        let mut raw_rgba = vec![0u8; 64 * 64 * 4];
        let raw_texels = lightmap::bake_lightmap(
            charts.as_ptr(),
            packed.rects.as_ptr(),
            4,
            occluders.as_ptr(),
            2,
            lp.as_ptr(),
            16,
            4.0,
            64,
            raw_rgba.as_mut_ptr(),
        );

        let safe = bake_lightmap_safe(&charts, &packed.rects, &occluders, &lp, 16, 4.0, 64);
        assert_eq!(safe.texels_baked, raw_texels);
        assert_eq!(safe.rgba, raw_rgba);
    }

    #[test]
    fn greedy_terrain_collapses_flat_field_to_six_quads() {
        let heights = vec![2u8; 16 * 16];
        let materials = vec![0u8; 16 * 16];
        let palette = [0.25f32, 0.65, 0.3];
        let mesh = build_terrain_mesh_safe(&heights, &materials, &palette, 16, 16, 1.0, 1.0, true);
        assert_eq!(mesh.quad_count, 6);
        assert_eq!(mesh.positions.len(), 6 * 18);

        let rects = build_terrain_colliders_safe(&heights, 16, 16);
        // Layout is [x0, x1, z0, z1, height]
        assert_eq!(rects, vec![0, 16, 0, 16, 2]);
    }
}
