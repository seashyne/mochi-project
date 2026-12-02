// Bulk SoA keyframe & CSS cubic-bezier animation channel sampler.
// Evaluates N animation channel tracks in one zero-allocation pass matching sampling.ts & bezier.ts.

const EASE_STEP: u8 = 1;
const EASE_BEZIER: u8 = 2;

#[inline]
fn sample_curve(c1: f32, c2: f32, t: f32) -> f32 {
    let inv = 1.0 - t;
    3.0 * inv * inv * t * c1 + 3.0 * inv * t * t * c2 + t * t * t
}

#[inline]
fn sample_slope(c1: f32, c2: f32, t: f32) -> f32 {
    let inv = 1.0 - t;
    3.0 * inv * inv * c1 + 6.0 * inv * t * (c2 - c1) + 3.0 * t * t * (1.0 - c2)
}

pub fn cubic_bezier_ease(x1: f32, y1: f32, x2: f32, y2: f32, progress: f32) -> f32 {
    let target = progress.clamp(0.0, 1.0);
    if target == 0.0 || target == 1.0 || (x1 == y1 && x2 == y2) {
        return target;
    }

    let mut t = target;
    for _ in 0..8 {
        let x = sample_curve(x1, x2, t) - target;
        if x.abs() < 1e-6 {
            return sample_curve(y1, y2, t);
        }
        let slope = sample_slope(x1, x2, t);
        if slope.abs() < 1e-6 {
            break;
        }
        t = (t - x / slope).clamp(0.0, 1.0);
    }

    let (mut low, mut high) = (0.0f32, 1.0f32);
    t = target;
    for _ in 0..24 {
        let x = sample_curve(x1, x2, t);
        if (x - target).abs() < 1e-6 {
            break;
        }
        if x < target {
            low = t;
        } else {
            high = t;
        }
        t = (low + high) * 0.5;
    }
    sample_curve(y1, y2, t)
}

#[allow(clippy::too_many_arguments)]
pub fn sample_animation_batch(
    times_ptr: *const f32,
    values_xyz_ptr: *const f32,
    easings_ptr: *const u8,
    beziers_4f_ptr: *const f32,
    total_keys: usize,
    track_offsets_ptr: *const u32,
    track_counts_ptr: *const u32,
    eval_times_ptr: *const f32,
    track_count: usize,
    out_xyz_ptr: *mut f32,
) -> u32 {
    if track_count == 0
        || total_keys == 0
        || times_ptr.is_null()
        || values_xyz_ptr.is_null()
        || easings_ptr.is_null()
        || beziers_4f_ptr.is_null()
        || track_offsets_ptr.is_null()
        || track_counts_ptr.is_null()
        || eval_times_ptr.is_null()
        || out_xyz_ptr.is_null()
    {
        return 0;
    }

    let mut sampled = 0u32;
    unsafe {
        for ti in 0..track_count {
            let off = *track_offsets_ptr.add(ti) as usize;
            let len = *track_counts_ptr.add(ti) as usize;
            let out = out_xyz_ptr.add(ti * 3);
            if len == 0 || off + len > total_keys {
                *out = 0.0;
                *out.add(1) = 0.0;
                *out.add(2) = 0.0;
                continue;
            }
            sampled += 1;
            let time = *eval_times_ptr.add(ti);
            let t0 = *times_ptr.add(off);
            let last_local = len - 1;
            if len == 1 || time <= t0 {
                let v = values_xyz_ptr.add(off * 3);
                *out = *v;
                *out.add(1) = *v.add(1);
                *out.add(2) = *v.add(2);
                continue;
            }
            if time >= *times_ptr.add(off + last_local) {
                let v = values_xyz_ptr.add((off + last_local) * 3);
                *out = *v;
                *out.add(1) = *v.add(1);
                *out.add(2) = *v.add(2);
                continue;
            }

            let mut lo = 0usize;
            let mut hi = last_local;
            while lo < hi {
                let mid = (lo + hi) >> 1;
                if *times_ptr.add(off + mid) <= time {
                    lo = mid + 1;
                } else {
                    hi = mid;
                }
            }
            let right_idx = off + lo.clamp(1, last_local);
            let left_idx = right_idx - 1;
            let lv = values_xyz_ptr.add(left_idx * 3);
            let ease_kind = *easings_ptr.add(left_idx);
            if ease_kind == EASE_STEP {
                *out = *lv;
                *out.add(1) = *lv.add(1);
                *out.add(2) = *lv.add(2);
                continue;
            }

            let t_left = *times_ptr.add(left_idx);
            let span = *times_ptr.add(right_idx) - t_left;
            let linear = if span > 0.0 { (time - t_left) / span } else { 0.0 };
            let alpha = if ease_kind == EASE_BEZIER {
                let b = beziers_4f_ptr.add(left_idx * 4);
                cubic_bezier_ease(*b, *b.add(1), *b.add(2), *b.add(3), linear)
            } else {
                linear
            };
            let rv = values_xyz_ptr.add(right_idx * 3);
            *out = *lv + (*rv - *lv) * alpha;
            *out.add(1) = *lv.add(1) + (*rv.add(1) - *lv.add(1)) * alpha;
            *out.add(2) = *lv.add(2) + (*rv.add(2) - *lv.add(2)) * alpha;
        }
    }

    sampled
}
