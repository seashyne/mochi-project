// Raycast intersection kernels against axis-aligned bounding boxes.

/// Fast Ray vs AABB slab intersection test.
pub fn ray_intersect_aabb(
    orig_x: f32, orig_y: f32, orig_z: f32,
    dir_x: f32, dir_y: f32, dir_z: f32,
    min_x: f32, min_y: f32, min_z: f32,
    max_x: f32, max_y: f32, max_z: f32,
    max_dist: f32,
) -> f32 {
    let mut tmin = 0.0f32;
    let mut tmax = max_dist;

    if dir_x.abs() > 0.000001 {
        let inv_d = 1.0 / dir_x;
        let mut t1 = (min_x - orig_x) * inv_d;
        let mut t2 = (max_x - orig_x) * inv_d;
        if t1 > t2 { std::mem::swap(&mut t1, &mut t2); }
        tmin = tmin.max(t1);
        tmax = tmax.min(t2);
        if tmin > tmax { return -1.0; }
    } else if orig_x < min_x || orig_x > max_x {
        return -1.0;
    }

    if dir_y.abs() > 0.000001 {
        let inv_d = 1.0 / dir_y;
        let mut t1 = (min_y - orig_y) * inv_d;
        let mut t2 = (max_y - orig_y) * inv_d;
        if t1 > t2 { std::mem::swap(&mut t1, &mut t2); }
        tmin = tmin.max(t1);
        tmax = tmax.min(t2);
        if tmin > tmax { return -1.0; }
    } else if orig_y < min_y || orig_y > max_y {
        return -1.0;
    }

    if dir_z.abs() > 0.000001 {
        let inv_d = 1.0 / dir_z;
        let mut t1 = (min_z - orig_z) * inv_d;
        let mut t2 = (max_z - orig_z) * inv_d;
        if t1 > t2 { std::mem::swap(&mut t1, &mut t2); }
        tmin = tmin.max(t1);
        tmax = tmax.min(t2);
        if tmin > tmax { return -1.0; }
    } else if orig_z < min_z || orig_z > max_z {
        return -1.0;
    }

    if tmin >= 0.0 { tmin } else { -1.0 }
}

/// Ray vs AABB returning both entry distance and outward face normal.
pub fn ray_intersect_aabb_normal(
    orig_x: f32, orig_y: f32, orig_z: f32,
    dir_x: f32, dir_y: f32, dir_z: f32,
    min_x: f32, min_y: f32, min_z: f32,
    max_x: f32, max_y: f32, max_z: f32,
    max_dist: f32,
    out_normal: *mut f32,
) -> f32 {
    match ray_aabb_inline(
        orig_x, orig_y, orig_z, dir_x, dir_y, dir_z,
        min_x, min_y, min_z, max_x, max_y, max_z, max_dist,
    ) {
        Some((t, nx, ny, nz)) => {
            if !out_normal.is_null() {
                unsafe {
                    *out_normal = nx;
                    *out_normal.add(1) = ny;
                    *out_normal.add(2) = nz;
                }
            }
            t
        }
        None => -1.0,
    }
}

#[inline]
pub(crate) fn ray_aabb_inline(
    orig_x: f32, orig_y: f32, orig_z: f32,
    dir_x: f32, dir_y: f32, dir_z: f32,
    min_x: f32, min_y: f32, min_z: f32,
    max_x: f32, max_y: f32, max_z: f32,
    max_dist: f32,
) -> Option<(f32, f32, f32, f32)> {
    let mut tmin = 0.0f32;
    let mut tmax = max_dist;
    let mut axis = 0usize;
    let mut sign = 1.0f32;

    macro_rules! slab {
        ($o:expr, $d:expr, $mn:expr, $mx:expr, $idx:expr) => {{
            if $d.abs() > 0.000001 {
                let inv_d = 1.0 / $d;
                let mut t1 = ($mn - $o) * inv_d;
                let mut t2 = ($mx - $o) * inv_d;
                let mut face_sign = -1.0f32;
                if t1 > t2 {
                    std::mem::swap(&mut t1, &mut t2);
                    face_sign = 1.0;
                }
                if t1 > tmin {
                    tmin = t1;
                    axis = $idx;
                    sign = face_sign;
                }
                tmax = tmax.min(t2);
                if tmin > tmax {
                    return None;
                }
            } else if $o < $mn || $o > $mx {
                return None;
            }
        }};
    }

    slab!(orig_x, dir_x, min_x, max_x, 0);
    slab!(orig_y, dir_y, min_y, max_y, 1);
    slab!(orig_z, dir_z, min_z, max_z, 2);

    if tmin < 0.0 {
        return None;
    }

    let nx = if axis == 0 { sign } else { 0.0 };
    let ny = if axis == 1 { sign } else { 0.0 };
    let nz = if axis == 2 { sign } else { 0.0 };
    Some((tmin, nx, ny, nz))
}
