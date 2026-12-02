// Bulk SoA frustum + distance visibility culling and 3-tier LOD classifier.
// Evaluates thousands of scene objects in a single cache-friendly Rust loop.

/// Classifies `count` bounding spheres against camera distance, optional 6 frustum planes,
/// and 2 LOD split distances (`lod0_dist`, `lod1_dist`).
/// Output `out_status`: 0=culled, 1=LOD0, 2=LOD1, 3=LOD2. Returns visible count.
#[allow(clippy::too_many_arguments)]
pub fn cull_and_lod_batch(
    spheres_ptr: *const f32,
    count: usize,
    frustum_planes_ptr: *const f32,
    cam_x: f32,
    cam_y: f32,
    cam_z: f32,
    lod0_dist: f32,
    lod1_dist: f32,
    out_status_ptr: *mut u8,
) -> u32 {
    if count == 0 || spheres_ptr.is_null() || out_status_ptr.is_null() {
        return 0;
    }
    let has_planes = !frustum_planes_ptr.is_null();
    let lod0_sq = lod0_dist * lod0_dist;
    let lod1_sq = lod1_dist * lod1_dist;
    let mut visible_count = 0u32;

    unsafe {
        for i in 0..count {
            let s = spheres_ptr.add(i * 5);
            let x = *s;
            let y = *s.add(1);
            let z = *s.add(2);
            let radius = *s.add(3);
            let max_dist = *s.add(4);

            let dx = x - cam_x;
            let dy = y - cam_y;
            let dz = z - cam_z;
            let dist_sq = dx * dx + dy * dy + dz * dz;

            if dist_sq > max_dist * max_dist {
                *out_status_ptr.add(i) = 0;
                continue;
            }

            if has_planes {
                let mut inside = true;
                for plane_idx in 0..6 {
                    let p = frustum_planes_ptr.add(plane_idx * 4);
                    let signed = *p * x + *p.add(1) * y + *p.add(2) * z + *p.add(3);
                    if signed < -radius {
                        inside = false;
                        break;
                    }
                }
                if !inside {
                    *out_status_ptr.add(i) = 0;
                    continue;
                }
            }

            *out_status_ptr.add(i) = if dist_sq <= lod0_sq {
                1
            } else if dist_sq <= lod1_sq {
                2
            } else {
                3
            };
            visible_count += 1;
        }
    }

    visible_count
}
