// Mochi Platform - WebAssembly FFI Shell over `mochi-kernel`
// Keeps every exported C-ABI symbol directly in this cdylib so wasm-ld never
// strips exports, while sharing 100% of compute code with native clients.
// Proprietary and Confidential - Copyright (c) 2026 Mochi Platform

mod core_ffi;
mod memory;
mod ugc_ffi;
pub use core_ffi::{
    apply_terrain_brush, astar_find_path, cull_and_lod_batch, generate_terrain_chunk,
    sample_animation_batch, smooth_nav_path, solve_constraints,
};
pub use ugc_ffi::audit_accessory_mesh;
pub use memory::{
    alloc_f32_buffer, alloc_u8_buffer, free_f32_buffer, free_u8_buffer, scratch_alloc,
    scratch_reset,
};

#[no_mangle]
pub extern "C" fn vec3_length(x: f32, y: f32, z: f32) -> f32 {
    mochi_kernel::physics_primitives::vec3_length(x, y, z)
}

#[no_mangle]
pub extern "C" fn vec3_distance(ax: f32, ay: f32, az: f32, bx: f32, by: f32, bz: f32) -> f32 {
    mochi_kernel::physics_primitives::vec3_distance(ax, ay, az, bx, by, bz)
}

#[no_mangle]
pub extern "C" fn vec3_dot(ax: f32, ay: f32, az: f32, bx: f32, by: f32, bz: f32) -> f32 {
    mochi_kernel::physics_primitives::vec3_dot(ax, ay, az, bx, by, bz)
}

#[no_mangle]
pub extern "C" fn integrate_body(
    pos_ptr: *mut f32, vel_ptr: *mut f32,
    accel_x: f32, accel_y: f32, accel_z: f32, dt: f32, damping: f32,
) {
    mochi_kernel::physics_primitives::integrate_body(
        pos_ptr, vel_ptr, accel_x, accel_y, accel_z, dt, damping,
    )
}

#[no_mangle]
pub extern "C" fn test_sphere_sphere(
    ax: f32, ay: f32, az: f32, ar: f32,
    bx: f32, by: f32, bz: f32, br: f32, out_contact: *mut f32,
) -> i32 {
    mochi_kernel::physics_primitives::test_sphere_sphere(
        ax, ay, az, ar, bx, by, bz, br, out_contact,
    )
}

#[no_mangle]
pub extern "C" fn test_sphere_aabb(
    sx: f32, sy: f32, sz: f32, sr: f32,
    min_x: f32, min_y: f32, min_z: f32,
    max_x: f32, max_y: f32, max_z: f32, out_contact: *mut f32,
) -> i32 {
    mochi_kernel::physics_primitives::test_sphere_aabb(
        sx, sy, sz, sr, min_x, min_y, min_z, max_x, max_y, max_z, out_contact,
    )
}

#[no_mangle]
pub extern "C" fn test_aabb_aabb(
    min_ax: f32, min_ay: f32, min_az: f32, max_ax: f32, max_ay: f32, max_az: f32,
    min_bx: f32, min_by: f32, min_bz: f32, max_bx: f32, max_by: f32, max_bz: f32,
) -> i32 {
    mochi_kernel::physics_primitives::test_aabb_aabb(
        min_ax, min_ay, min_az, max_ax, max_ay, max_az,
        min_bx, min_by, min_bz, max_bx, max_by, max_bz,
    )
}

#[no_mangle]
pub extern "C" fn ray_intersect_aabb(
    orig_x: f32, orig_y: f32, orig_z: f32, dir_x: f32, dir_y: f32, dir_z: f32,
    min_x: f32, min_y: f32, min_z: f32, max_x: f32, max_y: f32, max_z: f32, max_dist: f32,
) -> f32 {
    mochi_kernel::physics_primitives::ray_intersect_aabb(
        orig_x, orig_y, orig_z, dir_x, dir_y, dir_z,
        min_x, min_y, min_z, max_x, max_y, max_z, max_dist,
    )
}

#[no_mangle]
pub extern "C" fn ray_intersect_aabb_normal(
    orig_x: f32, orig_y: f32, orig_z: f32, dir_x: f32, dir_y: f32, dir_z: f32,
    min_x: f32, min_y: f32, min_z: f32, max_x: f32, max_y: f32, max_z: f32,
    max_dist: f32, out_normal: *mut f32,
) -> f32 {
    mochi_kernel::physics_primitives::ray_intersect_aabb_normal(
        orig_x, orig_y, orig_z, dir_x, dir_y, dir_z,
        min_x, min_y, min_z, max_x, max_y, max_z, max_dist, out_normal,
    )
}

#[no_mangle]
pub extern "C" fn resolve_character_box_collision(
    px: f32, py: f32, pz: f32, radius: f32, half_height: f32,
    min_x: f32, min_y: f32, min_z: f32, max_x: f32, max_y: f32, max_z: f32, out_pos: *mut f32,
) -> i32 {
    mochi_kernel::physics_primitives::resolve_character_box_collision(
        px, py, pz, radius, half_height, min_x, min_y, min_z, max_x, max_y, max_z, out_pos,
    )
}

#[no_mangle]
pub extern "C" fn bp_create(cell_size: f32) -> u32 {
    mochi_kernel::broadphase::bp_create(cell_size)
}

#[no_mangle]
pub extern "C" fn bp_destroy(handle: u32) {
    mochi_kernel::broadphase::bp_destroy(handle)
}

#[no_mangle]
pub extern "C" fn bp_sync_all(
    handle: u32, aabbs: *const f32, flags: *const u8, shapes: *const f32, count: usize,
) -> u32 {
    mochi_kernel::broadphase::bp_sync_all(handle, aabbs, flags, shapes, count)
}

#[no_mangle]
pub extern "C" fn bp_update_dirty(
    handle: u32, indices: *const u32, aabbs: *const f32, flags: *const u8,
    shapes: *const f32, dirty_count: usize,
) {
    mochi_kernel::broadphase::bp_update_dirty(handle, indices, aabbs, flags, shapes, dirty_count)
}

#[no_mangle]
pub extern "C" fn bp_pairs(handle: u32, out_pairs: *mut u32, max_pairs: usize) -> u32 {
    mochi_kernel::broadphase::bp_pairs(handle, out_pairs, max_pairs)
}

#[no_mangle]
pub extern "C" fn bp_raycast_batch(
    handle: u32, rays: *const f32, ray_count: usize, filter_flags: u32, ignore_index: i32,
    exclude_bits: *const u8, include_bits: *const u8,
    out_hit_indices: *mut i32, out_hit_data: *mut f32,
) -> u32 {
    mochi_kernel::broadphase::bp_raycast_batch(
        handle, rays, ray_count, filter_flags, ignore_index,
        exclude_bits, include_bits, out_hit_indices, out_hit_data,
    )
}

#[no_mangle]
pub extern "C" fn pack_lightmap_atlas(
    widths: *const u32, heights: *const u32, count: usize,
    atlas_size: u32, padding: u32, out_rects: *mut u32,
) -> u32 {
    mochi_kernel::lightmap::pack_lightmap_atlas(widths, heights, count, atlas_size, padding, out_rects)
}

#[no_mangle]
pub extern "C" fn bake_lightmap(
    charts: *const f32, chart_rects: *const u32, chart_count: usize,
    occluders: *const f32, occluder_count: usize, lighting_params: *const f32,
    ao_samples: u32, ao_radius: f32, atlas_size: usize, out_rgba: *mut u8,
) -> u32 {
    mochi_kernel::lightmap::bake_lightmap(
        charts, chart_rects, chart_count, occluders, occluder_count,
        lighting_params, ao_samples, ao_radius, atlas_size, out_rgba,
    )
}

#[no_mangle]
pub extern "C" fn image_dimensions(data: *const u8, len: usize, out: *mut u32) -> u32 {
    mochi_kernel::media::image_dimensions(data, len, out)
}

#[no_mangle]
pub extern "C" fn audio_duration_ms(data: *const u8, len: usize) -> u32 {
    mochi_kernel::media::audio_duration_ms(data, len)
}

#[no_mangle]
pub extern "C" fn scan_json_array(
    data: *const u8, len: usize, from: usize, out_ranges: *mut u32, max_ranges: usize,
) -> u32 {
    mochi_kernel::media::scan_json_array(data, len, from, out_ranges, max_ranges)
}

#[no_mangle]
pub extern "C" fn simplify_mesh(
    positions: *const f32, vertex_count: usize, indices: *const u32, index_count: usize,
    cell_size: f32, out_positions: *mut f32, out_indices: *mut u32,
    out_source: *mut u32, out_counts: *mut u32,
) -> u32 {
    mochi_kernel::mesh_simplify::simplify_mesh(
        positions, vertex_count, indices, index_count, cell_size,
        out_positions, out_indices, out_source, out_counts,
    )
}

#[no_mangle]
pub extern "C" fn bake_nav_grid(
    boxes: *const f32, box_count: usize, origin_x: f32, origin_z: f32, cell_size: f32,
    width: usize, height: usize, agent_radius: f32, walkable_out: *mut u8, region_out: *mut u32,
) -> u32 {
    mochi_kernel::navigation::bake_nav_grid(
        boxes, box_count, origin_x, origin_z, cell_size,
        width, height, agent_radius, walkable_out, region_out,
    )
}

#[no_mangle]
pub extern "C" fn decompose_navmesh(
    walkable: *const u8, width: usize, height: usize, rect_out: *mut u32, max_rects: usize,
) -> u32 {
    mochi_kernel::navigation::decompose_navmesh(walkable, width, height, rect_out, max_rects)
}

#[no_mangle]
pub extern "C" fn orca_solve(
    positions: *const f32, velocities: *const f32, radii: *const f32, weights: *const f32,
    max_speeds: *const f32, count: usize, time_horizon: f32, time_step: f32, out_velocities: *mut f32,
) -> u32 {
    mochi_kernel::navigation::orca_solve(
        positions, velocities, radii, weights, max_speeds, count,
        time_horizon, time_step, out_velocities,
    )
}

#[no_mangle]
pub extern "C" fn resolve_overlaps(
    positions: *mut f32, radii: *const f32, weights: *const f32,
    count: usize, max_step: f32, iterations: u32,
) -> u32 {
    mochi_kernel::navigation::resolve_overlaps(positions, radii, weights, count, max_step, iterations)
}

#[no_mangle]
pub extern "C" fn rasterize_occluders(
    boxes: *const f32, box_count: usize, view_proj: *const f32,
    width: usize, height: usize, depth_out: *mut f32,
) -> u32 {
    mochi_kernel::occlusion::rasterize_occluders(boxes, box_count, view_proj, width, height, depth_out)
}

#[no_mangle]
pub extern "C" fn test_occlusion(
    boxes: *const f32, box_count: usize, view_proj: *const f32, width: usize, height: usize,
    depth: *const f32, depth_bias: f32, inset: u32, max_pixels: u32, out_flags: *mut u8,
) -> u32 {
    mochi_kernel::occlusion::test_occlusion(
        boxes, box_count, view_proj, width, height, depth, depth_bias, inset, max_pixels, out_flags,
    )
}

#[no_mangle]
pub extern "C" fn step_particles(
    positions: *mut f32, colors: *mut f32, velocities: *mut f32, life: *mut f32, max_life: *mut f32,
    capacity: usize, origin_x: f32, origin_y: f32, origin_z: f32,
    base_r: f32, base_g: f32, base_b: f32, spread: f32, speed: f32, gravity: f32,
    lifetime: f32, spawn_count: u32, cursor_in: u32, seed_in: u32, dt: f32, out_state: *mut u32,
) -> u32 {
    mochi_kernel::particles::step_particles(
        positions, colors, velocities, life, max_life, capacity,
        origin_x, origin_y, origin_z, base_r, base_g, base_b,
        spread, speed, gravity, lifetime, spawn_count, cursor_in, seed_in, dt, out_state,
    )
}

#[no_mangle]
pub extern "C" fn filter_transform_deltas(
    shadow_transforms: *mut f64, has_shadow: *mut u8, curr_transforms: *const f64, count: usize,
    pos_step: f64, rot_step: f64, pos_eps: f64, rot_eps: f64,
    out_indices: *mut u32, out_quantized: *mut f64,
) -> u32 {
    mochi_kernel::replication::filter_transform_deltas(
        shadow_transforms, has_shadow, curr_transforms, count,
        pos_step, rot_step, pos_eps, rot_eps, out_indices, out_quantized,
    )
}

#[no_mangle]
pub extern "C" fn reconcile_movement_batch(
    prev_pos: *const f32, reported_pos: *const f32, elapsed_ms: *const f32, count: usize,
    limits: *const f32, out_pos: *mut f32, out_status: *mut u8,
) -> u32 {
    mochi_kernel::replication::reconcile_movement_batch(
        prev_pos, reported_pos, elapsed_ms, count, limits, out_pos, out_status,
    )
}

#[no_mangle]
pub extern "C" fn test_obb_obb(box_a: *const f64, box_b: *const f64, out_hit: *mut f64) -> u32 {
    mochi_kernel::solver::test_obb_obb(box_a, box_b, out_hit)
}

#[no_mangle]
pub extern "C" fn solve_velocity_contacts(
    velocities: *mut f32, body_props: *const f32, is_dynamic: *const u8, body_count: usize,
    pairs: *const u32, normals: *const f32, manifold_count: usize,
    vel_iterations: u32, restitution_threshold: f32,
) -> u32 {
    mochi_kernel::solver::solve_velocity_contacts(
        velocities, body_props, is_dynamic, body_count,
        pairs, normals, manifold_count, vel_iterations, restitution_threshold,
    )
}

#[no_mangle]
pub extern "C" fn step_vehicle_suspension(
    chassis_vel: *mut f32, wheel_offsets: *const f32, wheel_hit_dists: *const f32,
    params: *const f32, forward_xz: *const f32, dt: f32, out_compressions: *mut f32,
) -> u32 {
    mochi_kernel::solver::step_vehicle_suspension(
        chassis_vel, wheel_offsets, wheel_hit_dists, params, forward_xz, dt, out_compressions,
    )
}

#[no_mangle]
pub extern "C" fn build_terrain_mesh(
    heights: *const u8, materials: *const u8, palette_rgb: *const f32, palette_len: usize,
    width: usize, depth: usize, cell_size: f32, voxel_height: f32, greedy: u32, max_quads: usize,
    out_positions: *mut f32, out_normals: *mut f32, out_colors: *mut f32,
) -> u32 {
    mochi_kernel::terrain::build_terrain_mesh(
        heights, materials, palette_rgb, palette_len, width, depth,
        cell_size, voxel_height, greedy, max_quads, out_positions, out_normals, out_colors,
    )
}

#[no_mangle]
pub extern "C" fn build_terrain_colliders(
    heights: *const u8, width: usize, depth: usize, max_rects: usize, out_rects: *mut u32,
) -> u32 {
    mochi_kernel::terrain::build_terrain_colliders(heights, width, depth, max_rects, out_rects)
}

/// GLB inspector: counts meshes, triangles and embedded images from the GLB
/// JSON chunk without allocating. `out` receives [triangles, meshes, images].
#[no_mangle]
pub extern "C" fn glb_inspect(data: *const u8, len: usize, out: *mut u32) -> u32 {
    mochi_kernel::glb_inspect::glb_inspect(data, len, out)
}
