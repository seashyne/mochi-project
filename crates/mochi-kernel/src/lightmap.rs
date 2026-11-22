// Author-time UV2 lightmap atlas packer and hemisphere-AO + directional sun shadow baker.
// Implements Item 4 of docs/PLAYCANVAS_ADOPTION.md directly in the Rust WASM kernel
// with zero renderer coupling and deterministic output for parity verification.

use crate::physics_primitives::ray_aabb_inline;

/// Packs `count` rectangular charts (`widths[i] x heights[i]` texels) into a square
/// `atlas_size x atlas_size` texture using a height-sorted shelf bin-packer with
/// `padding` texel gutter around every chart.
///
/// Writes 4 u32s per chart into `out_rects`: `[u0, v0, width, height]`.
/// Unpacked charts (when the atlas overflows) receive `[0, 0, 0, 0]`.
/// Returns the number of charts successfully packed.
pub fn pack_lightmap_atlas(
    widths: *const u32,
    heights: *const u32,
    count: usize,
    atlas_size: u32,
    padding: u32,
    out_rects: *mut u32,
) -> u32 {
    if widths.is_null() || heights.is_null() || out_rects.is_null() || count == 0 || atlas_size == 0 {
        return 0;
    }

    let w_in = unsafe { std::slice::from_raw_parts(widths, count) };
    let h_in = unsafe { std::slice::from_raw_parts(heights, count) };
    let out = unsafe { std::slice::from_raw_parts_mut(out_rects, count * 4) };
    out.fill(0);

    // Insertion-sort chart indices by descending height, then descending width, then index.
    // Avoids pulling std::slice::sort_by (driftsort ~15 KB bytecode) into the WASM binary.
    let mut order: Vec<usize> = (0..count).collect();
    for i in 1..count {
        let key = order[i];
        let mut j = i;
        while j > 0 {
            let prev = order[j - 1];
            let swap = h_in[key] > h_in[prev]
                || (h_in[key] == h_in[prev] && w_in[key] > w_in[prev])
                || (h_in[key] == h_in[prev] && w_in[key] == w_in[prev] && key < prev);
            if !swap {
                break;
            }
            order[j] = prev;
            j -= 1;
        }
        order[j] = key;
    }

    let mut cur_x = padding;
    let mut cur_y = padding;
    let mut shelf_h = 0u32;
    let mut packed = 0u32;

    for idx in order {
        let cw = w_in[idx];
        let ch = h_in[idx];
        if cw == 0 || ch == 0 {
            continue;
        }
        let needed_w = cw + padding;
        let needed_h = ch + padding;
        if padding + needed_w > atlas_size || padding + needed_h > atlas_size {
            continue;
        }

        if cur_x + needed_w > atlas_size {
            cur_x = padding;
            cur_y += shelf_h + padding;
            shelf_h = 0;
        }
        if cur_y + needed_h > atlas_size {
            continue;
        }

        let base = idx * 4;
        out[base] = cur_x;
        out[base + 1] = cur_y;
        out[base + 2] = cw;
        out[base + 3] = ch;

        cur_x += needed_w;
        if ch > shelf_h {
            shelf_h = ch;
        }
        packed += 1;
    }

    packed
}

#[inline]
pub(crate) fn occluded_by_any(
    ox: f32, oy: f32, oz: f32,
    dx: f32, dy: f32, dz: f32,
    max_dist: f32,
    boxes: &[f32],
    box_count: usize,
) -> bool {
    for i in 0..box_count {
        let b = i * 6;
        if ray_aabb_inline(
            ox, oy, oz, dx, dy, dz,
            boxes[b], boxes[b + 1], boxes[b + 2],
            boxes[b + 3], boxes[b + 4], boxes[b + 5],
            max_dist,
        )
        .is_some()
        {
            return true;
        }
    }
    false
}

#[inline]
pub(crate) fn build_tangent_basis(nx: f32, ny: f32, nz: f32) -> ([f32; 3], [f32; 3]) {
    let (tx, ty, tz) = if ny.abs() < 0.99 {
        let len = (nx * nx + nz * nz).sqrt().max(1e-6);
        (-nz / len, 0.0, nx / len)
    } else {
        (1.0, 0.0, 0.0)
    };
    let bx = ny * tz - nz * ty;
    let by = nz * tx - nx * tz;
    let bz = nx * ty - ny * tx;
    ([tx, ty, tz], [bx, by, bz])
}

#[inline]
pub(crate) fn clamp_u8(v: f32) -> u8 {
    (v.max(0.0).min(1.0) * 255.0 + 0.5).floor() as u8
}

/// Bakes direct sun shadows and hemisphere ambient occlusion into an `atlas_size x atlas_size`
/// RGBA8 lightmap buffer.
///
/// - `charts`: 12 floats per chart `[ox, oy, oz, ux, uy, uz, vx, vy, vz, nx, ny, nz]`
/// - `chart_rects`: 4 u32s per chart `[u0, v0, w, h]` from `pack_lightmap_atlas`
/// - `occluders`: 6 floats per AABB `[min_x, min_y, min_z, max_x, max_y, max_z]`
/// - `lighting_params`: 9 floats `[sun_dx, sun_dy, sun_dz, sun_r, sun_g, sun_b, amb_r, amb_g, amb_b]`
///
/// Returns the total number of texels baked.
pub fn bake_lightmap(
    charts: *const f32,
    chart_rects: *const u32,
    chart_count: usize,
    occluders: *const f32,
    occluder_count: usize,
    lighting_params: *const f32,
    ao_samples: u32,
    ao_radius: f32,
    atlas_size: usize,
    out_rgba: *mut u8,
) -> u32 {
    if charts.is_null()
        || chart_rects.is_null()
        || lighting_params.is_null()
        || out_rgba.is_null()
        || atlas_size == 0
    {
        return 0;
    }

    let chart_data = unsafe { std::slice::from_raw_parts(charts, chart_count * 12) };
    let rects = unsafe { std::slice::from_raw_parts(chart_rects, chart_count * 4) };
    let boxes = if occluder_count > 0 && !occluders.is_null() {
        unsafe { std::slice::from_raw_parts(occluders, occluder_count * 6) }
    } else {
        &[][..]
    };
    let lp = unsafe { std::slice::from_raw_parts(lighting_params, 9) };
    let rgba = unsafe { std::slice::from_raw_parts_mut(out_rgba, atlas_size * atlas_size * 4) };
    rgba.fill(0);

    let sun_len = (lp[0] * lp[0] + lp[1] * lp[1] + lp[2] * lp[2]).sqrt().max(1e-6);
    let sun_dir = [lp[0] / sun_len, lp[1] / sun_len, lp[2] / sun_len];
    let sun_col = [lp[3], lp[4], lp[5]];
    let amb_col = [lp[6], lp[7], lp[8]];

    // Precompute deterministic Fibonacci hemisphere directions in local tangent space.
    let samples = ao_samples.min(64) as usize;
    let mut local_dirs: Vec<[f32; 3]> = Vec::with_capacity(samples);
    let golden_angle = 2.399_963_1f32;
    for s in 0..samples {
        let t = (s as f32 + 0.5) / (samples as f32);
        let r = t.sqrt();
        let phi = (s as f32) * golden_angle;
        let x = r * phi.cos();
        let z = r * phi.sin();
        let y = (1.0 - t).max(0.05).sqrt();
        local_dirs.push([x, y, z]);
    }

    let mut texels_baked = 0u32;
    const BIAS: f32 = 0.025;
    const SUN_DIST: f32 = 500.0;

    for c in 0..chart_count {
        let rb = c * 4;
        let u0 = rects[rb] as usize;
        let v0 = rects[rb + 1] as usize;
        let cw = rects[rb + 2] as usize;
        let ch = rects[rb + 3] as usize;
        if cw == 0 || ch == 0 || u0 + cw > atlas_size || v0 + ch > atlas_size {
            continue;
        }

        let cb = c * 12;
        let orig = [chart_data[cb], chart_data[cb + 1], chart_data[cb + 2]];
        let u_ax = [chart_data[cb + 3], chart_data[cb + 4], chart_data[cb + 5]];
        let v_ax = [chart_data[cb + 6], chart_data[cb + 7], chart_data[cb + 8]];
        let n_len = (chart_data[cb + 9] * chart_data[cb + 9]
            + chart_data[cb + 10] * chart_data[cb + 10]
            + chart_data[cb + 11] * chart_data[cb + 11])
            .sqrt()
            .max(1e-6);
        let norm = [
            chart_data[cb + 9] / n_len,
            chart_data[cb + 10] / n_len,
            chart_data[cb + 11] / n_len,
        ];
        let (tang, bitang) = build_tangent_basis(norm[0], norm[1], norm[2]);
        let ndotl = (norm[0] * sun_dir[0] + norm[1] * sun_dir[1] + norm[2] * sun_dir[2]).max(0.0);

        for ty in 0..ch {
            let fv = (ty as f32 + 0.5) / (ch as f32);
            for tx in 0..cw {
                let fu = (tx as f32 + 0.5) / (cw as f32);
                let px = orig[0] + u_ax[0] * fu + v_ax[0] * fv + norm[0] * BIAS;
                let py = orig[1] + u_ax[1] * fu + v_ax[1] * fv + norm[1] * BIAS;
                let pz = orig[2] + u_ax[2] * fu + v_ax[2] * fv + norm[2] * BIAS;

                let sun_vis = if ndotl > 0.0
                    && !occluded_by_any(px, py, pz, sun_dir[0], sun_dir[1], sun_dir[2], SUN_DIST, boxes, occluder_count)
                {
                    1.0f32
                } else {
                    0.0f32
                };

                let ao = if samples > 0 && ao_radius > 0.0 {
                    let mut clear = 0usize;
                    for ld in &local_dirs {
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
                let pixel = [clamp_u8(r), clamp_u8(g), clamp_u8(b), 255];

                let dst = ((v0 + ty) * atlas_size + (u0 + tx)) * 4;
                rgba[dst..dst + 4].copy_from_slice(&pixel);
                texels_baked += 1;
            }
        }

        // 1-texel seam dilation into the padding gutter to prevent bilinear bleed.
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

    texels_baked
}
