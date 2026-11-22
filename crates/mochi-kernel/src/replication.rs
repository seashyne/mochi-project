// Wire transform-delta quantization/change filtering and authoritative movement
// envelope validation (docs/PLATFORM_ROADMAP.md Section 8: movement authority & wire codecs).

use std::f64::consts::PI;

#[inline]
fn quantize_f64(v: f64, step: f64) -> f64 {
    if step > 0.0 {
        // Match JS Math.round(v / step) * step in IEEE-754 f64.
        ((v / step) + 0.5).floor() * step
    } else {
        v
    }
}

#[inline]
fn angle_delta_f64(from: f64, to: f64) -> f64 {
    let two_pi = PI * 2.0;
    let diff = to - from;
    let mut d = diff - (diff / two_pi).trunc() * two_pi;
    if d > PI {
        d -= two_pi;
    }
    if d < -PI {
        d += two_pi;
    }
    d
}

/// Quantizes `count` `[x, y, z, ry]` f64 transform samples, compares each against
/// `shadow_transforms`, updates `shadow_transforms` and `has_shadow` in place
/// for changed entries, and writes only the changed indices and quantized
/// values into `out_indices` and `out_quantized`.
///
/// Returns the number of changed entries emitted.
pub fn filter_transform_deltas(
    shadow_transforms: *mut f64,
    has_shadow: *mut u8,
    curr_transforms: *const f64,
    count: usize,
    pos_step: f64,
    rot_step: f64,
    pos_eps: f64,
    rot_eps: f64,
    out_indices: *mut u32,
    out_quantized: *mut f64,
) -> u32 {
    if shadow_transforms.is_null()
        || has_shadow.is_null()
        || curr_transforms.is_null()
        || out_indices.is_null()
        || out_quantized.is_null()
        || count == 0
    {
        return 0;
    }

    let shadow = unsafe { std::slice::from_raw_parts_mut(shadow_transforms, count * 4) };
    let init = unsafe { std::slice::from_raw_parts_mut(has_shadow, count) };
    let curr = unsafe { std::slice::from_raw_parts(curr_transforms, count * 4) };
    let idxs = unsafe { std::slice::from_raw_parts_mut(out_indices, count) };
    let out_q = unsafe { std::slice::from_raw_parts_mut(out_quantized, count * 4) };

    let pos_eps_sq = pos_eps * pos_eps;
    let mut changed_count = 0usize;

    for i in 0..count {
        let b = i * 4;
        let qx = quantize_f64(curr[b], pos_step);
        let qy = quantize_f64(curr[b + 1], pos_step);
        let qz = quantize_f64(curr[b + 2], pos_step);
        let qry = quantize_f64(curr[b + 3], rot_step);

        let changed = if init[i] == 0 {
            true
        } else {
            let dx = qx - shadow[b];
            let dy = qy - shadow[b + 1];
            let dz = qz - shadow[b + 2];
            let moved = (dx * dx + dy * dy + dz * dz) > pos_eps_sq;
            let turned = angle_delta_f64(shadow[b + 3], qry).abs() > rot_eps;
            moved || turned
        };

        if changed {
            init[i] = 1;
            shadow[b] = qx;
            shadow[b + 1] = qy;
            shadow[b + 2] = qz;
            shadow[b + 3] = qry;

            idxs[changed_count] = i as u32;
            let ob = changed_count * 4;
            out_q[ob] = qx;
            out_q[ob + 1] = qy;
            out_q[ob + 2] = qz;
            out_q[ob + 3] = qry;
            changed_count += 1;
        }
    }

    changed_count as u32
}

/// Validates and reconciles `count` movement steps against authoritative speed,
/// vertical step, teleport, and world-bounds thresholds.
///
/// - `prev_pos`: `count * 3` floats `[px, py, pz]`
/// - `reported_pos`: `count * 3` floats `[nx, ny, nz]`
/// - `elapsed_ms`: `count` floats
/// - `limits`: 10 floats `[max_speed, max_vertical, max_teleport, has_bounds, min_x, max_x, min_y, max_y, min_z, max_z]`
/// - `out_pos`: `count * 3` floats reconciled position
/// - `out_status`: `count` bytes (`0` = accepted, `1` = non-finite, `2` = teleport, `3` = speed, `4` = bounds)
///
/// Returns the number of accepted reports.
pub fn reconcile_movement_batch(
    prev_pos: *const f32,
    reported_pos: *const f32,
    elapsed_ms: *const f32,
    count: usize,
    limits: *const f32,
    out_pos: *mut f32,
    out_status: *mut u8,
) -> u32 {
    if prev_pos.is_null()
        || reported_pos.is_null()
        || elapsed_ms.is_null()
        || limits.is_null()
        || out_pos.is_null()
        || out_status.is_null()
        || count == 0
    {
        return 0;
    }

    let prev = unsafe { std::slice::from_raw_parts(prev_pos, count * 3) };
    let rep = unsafe { std::slice::from_raw_parts(reported_pos, count * 3) };
    let dt_ms = unsafe { std::slice::from_raw_parts(elapsed_ms, count) };
    let lim = unsafe { std::slice::from_raw_parts(limits, 10) };
    let out_p = unsafe { std::slice::from_raw_parts_mut(out_pos, count * 3) };
    let out_s = unsafe { std::slice::from_raw_parts_mut(out_status, count) };

    let max_speed = lim[0];
    let max_vert = lim[1];
    let max_tele = lim[2];
    let has_bounds = lim[3] > 0.5;
    let (min_x, max_x, min_y, max_y, min_z, max_z) = (lim[4], lim[5], lim[6], lim[7], lim[8], lim[9]);

    let mut accepted = 0u32;

    for i in 0..count {
        let b = i * 3;
        let px = if prev[b].is_finite() { prev[b] } else { 0.0 };
        let py = if prev[b + 1].is_finite() { prev[b + 1] } else { 0.0 };
        let pz = if prev[b + 2].is_finite() { prev[b + 2] } else { 0.0 };

        let nx = rep[b];
        let ny = rep[b + 1];
        let nz = rep[b + 2];
        if !nx.is_finite() || !ny.is_finite() || !nz.is_finite() {
            out_p[b] = px;
            out_p[b + 1] = py;
            out_p[b + 2] = pz;
            out_s[i] = 1;
            continue;
        }

        let raw_ms = dt_ms[i];
        let clamped_ms = if raw_ms.is_finite() && raw_ms > 50.0 { raw_ms } else { 50.0 };
        let dt = clamped_ms * 0.001;

        let dx = nx - px;
        let dz = nz - pz;
        let horiz = (dx * dx + dz * dz).sqrt();
        let vert = (ny - py).abs();
        let total = (horiz * horiz + vert * vert).sqrt();

        if total > max_tele || vert > max_vert {
            out_p[b] = px;
            out_p[b + 1] = py;
            out_p[b + 2] = pz;
            out_s[i] = 2;
            continue;
        }

        let allowed = max_speed * dt;
        if horiz > allowed {
            let scale = allowed / horiz;
            out_p[b] = px + dx * scale;
            out_p[b + 1] = ny;
            out_p[b + 2] = pz + dz * scale;
            out_s[i] = 3;
            continue;
        }

        if has_bounds
            && (nx < min_x || nx > max_x || ny < min_y || ny > max_y || nz < min_z || nz > max_z)
        {
            out_p[b] = nx.max(min_x).min(max_x);
            out_p[b + 1] = ny.max(min_y).min(max_y);
            out_p[b + 2] = nz.max(min_z).min(max_z);
            out_s[i] = 4;
            continue;
        }

        out_p[b] = nx;
        out_p[b + 1] = ny;
        out_p[b + 2] = nz;
        out_s[i] = 0;
        accepted += 1;
    }

    accepted
}
