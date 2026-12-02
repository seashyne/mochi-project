// Zero-allocation grid path string-pulling (line-of-sight) and collinear simplification.
// Matches mochi/src/engine/navigation/pathSmoothing.ts (4 samples/cell + corner guard).

const SAMPLES_PER_CELL: i32 = 4;

#[inline(always)]
unsafe fn is_walkable(blocked: *const u8, w: usize, h: usize, x: i32, y: i32) -> bool {
    x >= 0 && y >= 0 && (x as usize) < w && (y as usize) < h && *blocked.add((y as usize) * w + (x as usize)) == 0
}

#[inline]
unsafe fn line_of_sight(blocked: *const u8, w: usize, h: usize, fx: i32, fy: i32, tx: i32, ty: i32) -> bool {
    if !is_walkable(blocked, w, h, fx, fy) || !is_walkable(blocked, w, h, tx, ty) {
        return false;
    }
    let dx = tx - fx;
    let dy = ty - fy;
    let max_d = dx.abs().max(dy.abs());
    let samples = max_d * SAMPLES_PER_CELL;
    if samples == 0 {
        return true;
    }

    let inv_samples = 1.0f64 / (samples as f64);
    let fx64 = fx as f64;
    let fy64 = fy as f64;
    let dx64 = dx as f64;
    let dy64 = dy as f64;

    let mut prev_x = fx;
    let mut prev_y = fy;
    for step in 1..=samples {
        let t = (step as f64) * inv_samples;
        // JS Math.round(v) rounds half toward +infinity -> floor(v + 0.5).
        let cx = (fx64 + dx64 * t + 0.5).floor() as i32;
        let cy = (fy64 + dy64 * t + 0.5).floor() as i32;
        if !is_walkable(blocked, w, h, cx, cy) {
            return false;
        }
        if cx != prev_x && cy != prev_y
            && !is_walkable(blocked, w, h, cx, prev_y)
            && !is_walkable(blocked, w, h, prev_x, cy)
        {
            return false;
        }
        prev_x = cx;
        prev_y = cy;
    }
    true
}

#[inline(always)]
fn sign_i32(v: i32) -> i32 {
    if v > 0 { 1 } else if v < 0 { -1 } else { 0 }
}

/// Applies greedy string-pulling and optional collinear reduction in one zero-alloc pass.
/// Reads `[x0, y0, ...]` from `in_xy` (`in_len` points), writes `[x0, y0, ...]` into `out_xy`.
/// Returns number of output points written.
#[allow(clippy::too_many_arguments)]
pub fn smooth_nav_path(
    blocked_ptr: *const u8,
    width: usize,
    height: usize,
    in_xy: *const u32,
    in_len: usize,
    simplify_collinear: u32,
    out_xy: *mut u32,
    max_out: usize,
) -> u32 {
    if blocked_ptr.is_null() || in_xy.is_null() || out_xy.is_null() || width == 0 || height == 0 || max_out == 0 {
        return 0;
    }
    if in_len == 0 {
        return 0;
    }
    if in_len <= 2 {
        let count = in_len.min(max_out);
        unsafe {
            std::ptr::copy_nonoverlapping(in_xy, out_xy, count * 2);
        }
        return count as u32;
    }

    unsafe {
        let mut out_len = 1usize;
        *out_xy = *in_xy;
        *out_xy.add(1) = *in_xy.add(1);

        let mut anchor = 0usize;
        while anchor < in_len - 1 && out_len < max_out {
            let ax = *in_xy.add(anchor * 2) as i32;
            let ay = *in_xy.add(anchor * 2 + 1) as i32;
            let mut target = anchor + 1;
            let mut probe = in_len - 1;
            while probe > anchor + 1 {
                let px = *in_xy.add(probe * 2) as i32;
                let py = *in_xy.add(probe * 2 + 1) as i32;
                if line_of_sight(blocked_ptr, width, height, ax, ay, px, py) {
                    target = probe;
                    break;
                }
                probe -= 1;
            }
            *out_xy.add(out_len * 2) = *in_xy.add(target * 2);
            *out_xy.add(out_len * 2 + 1) = *in_xy.add(target * 2 + 1);
            out_len += 1;
            anchor = target;
        }

        if simplify_collinear != 0 && out_len > 2 {
            let mut write = 1usize;
            for i in 1..(out_len - 1) {
                let prev_x = *out_xy.add((write - 1) * 2) as i32;
                let prev_y = *out_xy.add((write - 1) * 2 + 1) as i32;
                let cur_x = *out_xy.add(i * 2) as i32;
                let cur_y = *out_xy.add(i * 2 + 1) as i32;
                let next_x = *out_xy.add((i + 1) * 2) as i32;
                let next_y = *out_xy.add((i + 1) * 2 + 1) as i32;
                let same_dir = sign_i32(cur_x - prev_x) == sign_i32(next_x - cur_x)
                    && sign_i32(cur_y - prev_y) == sign_i32(next_y - cur_y);
                if !same_dir {
                    *out_xy.add(write * 2) = cur_x as u32;
                    *out_xy.add(write * 2 + 1) = cur_y as u32;
                    write += 1;
                }
            }
            *out_xy.add(write * 2) = *out_xy.add((out_len - 1) * 2);
            *out_xy.add(write * 2 + 1) = *out_xy.add((out_len - 1) * 2 + 1);
            out_len = write + 1;
        }

        out_len as u32
    }
}
