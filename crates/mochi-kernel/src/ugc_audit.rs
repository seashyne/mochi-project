// UGC 3D accessory mesh validation & bounding-box audit for avatar wearables.
// Verifies finite vertices, valid index range, triangle count <= budget,
// and AABB extents within anatomical slot limits.

pub fn audit_accessory_mesh(
    positions: *const f32,
    vertex_count: usize,
    indices: *const u32,
    index_count: usize,
    max_triangles: u32,
    max_extent_x: f32,
    max_extent_y: f32,
    max_extent_z: f32,
    out_metrics: *mut f32,
) -> i32 {
    if positions.is_null() || out_metrics.is_null() || vertex_count == 0 {
        return -1;
    }
    if !(max_extent_x > 0.0 && max_extent_y > 0.0 && max_extent_z > 0.0) {
        return -1;
    }

    let verts = unsafe { std::slice::from_raw_parts(positions, vertex_count * 3) };
    let metrics = unsafe { std::slice::from_raw_parts_mut(out_metrics, 4) };

    let mut min_v = [f32::INFINITY; 3];
    let mut max_v = [f32::NEG_INFINITY; 3];

    for i in 0..vertex_count {
        let base = i * 3;
        for axis in 0..3 {
            let v = verts[base + axis];
            if !v.is_finite() {
                return -2;
            }
            if v < min_v[axis] {
                min_v[axis] = v;
            }
            if v > max_v[axis] {
                max_v[axis] = v;
            }
        }
    }

    let tri_count: u32 = if !indices.is_null() && index_count > 0 {
        if index_count % 3 != 0 {
            return -2;
        }
        let idx = unsafe { std::slice::from_raw_parts(indices, index_count) };
        for &entry in idx {
            if (entry as usize) >= vertex_count {
                return -2;
            }
        }
        (index_count / 3) as u32
    } else {
        if vertex_count % 3 != 0 {
            return -2;
        }
        (vertex_count / 3) as u32
    };

    let ex = (max_v[0] - min_v[0]).max(0.0);
    let ey = (max_v[1] - min_v[1]).max(0.0);
    let ez = (max_v[2] - min_v[2]).max(0.0);

    metrics[0] = tri_count as f32;
    metrics[1] = ex;
    metrics[2] = ey;
    metrics[3] = ez;

    if tri_count == 0 || tri_count > max_triangles {
        return -3;
    }
    if ex > max_extent_x || ey > max_extent_y || ez > max_extent_z {
        return -4;
    }
    0
}
