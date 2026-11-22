// Scanline-merged static terrain collider builder.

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
