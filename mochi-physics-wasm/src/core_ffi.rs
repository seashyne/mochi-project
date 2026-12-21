// Extended C-ABI WebAssembly exports for procedural terrain streaming,
// terrain brush sculpting, generation-stamped Grid A*, animation track batching,
// and SoA frustum/distance LOD culling.

#[no_mangle]
pub extern "C" fn generate_terrain_chunk(
    start_x: i32,
    start_z: i32,
    cells: usize,
    step: i32,
    biome: u32,
    seed: i32,
    water_level: f32,
    out_heights: *mut u8,
    out_materials: *mut u8,
) -> u32 {
    mochi_kernel::terrain::generate_terrain_chunk(
        start_x, start_z, cells, step, biome, seed, water_level, out_heights, out_materials,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn apply_terrain_brush(
    heights_ptr: *mut u8,
    materials_ptr: *mut u8,
    cave_floors_ptr: *mut u8,
    cave_ceilings_ptr: *mut u8,
    width: usize,
    depth: usize,
    centre_x: i32,
    centre_z: i32,
    tool: u32,
    radius_in: i32,
    strength_in: f32,
    material_index: u8,
    flatten_height: f32,
) -> u32 {
    mochi_kernel::terrain::apply_terrain_brush(
        heights_ptr, materials_ptr, cave_floors_ptr, cave_ceilings_ptr,
        width, depth, centre_x, centre_z, tool, radius_in, strength_in,
        material_index, flatten_height,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn astar_find_path(
    walkable_ptr: *const u8,
    width: usize,
    height: usize,
    start_x: i32,
    start_y: i32,
    goal_x: i32,
    goal_y: i32,
    allow_diagonal: u32,
    prevent_corner_cutting: u32,
    max_iterations: u32,
    out_xy: *mut u32,
    max_points: usize,
) -> u32 {
    mochi_kernel::navigation::astar_find_path(
        walkable_ptr, width, height, start_x, start_y, goal_x, goal_y,
        allow_diagonal, prevent_corner_cutting, max_iterations, out_xy, max_points,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn sample_animation_batch(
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
    mochi_kernel::animation::sample_animation_batch(
        times_ptr, values_xyz_ptr, easings_ptr, beziers_4f_ptr, total_keys,
        track_offsets_ptr, track_counts_ptr, eval_times_ptr, track_count, out_xyz_ptr,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn cull_and_lod_batch(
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
    mochi_kernel::culling::cull_and_lod_batch(
        spheres_ptr, count, frustum_planes_ptr, cam_x, cam_y, cam_z,
        lod0_dist, lod1_dist, out_status_ptr,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn solve_constraints(
    pos: *mut f32,
    vel: *mut f32,
    inv_mass: *const f32,
    is_dyn: *const u8,
    body_count: usize,
    pairs: *const u32,
    kinds: *const u8,
    params: *const f32,
    axes: *const f32,
    anchors: *mut f32,
    constraint_count: usize,
    iterations: u32,
) -> u32 {
    mochi_kernel::constraints::solve_constraints(
        pos, vel, inv_mass, is_dyn, body_count,
        pairs, kinds, params, axes, anchors, constraint_count, iterations,
    )
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn smooth_nav_path(
    blocked_ptr: *const u8,
    width: usize,
    height: usize,
    in_xy: *const u32,
    in_len: usize,
    simplify_collinear: u32,
    out_xy: *mut u32,
    max_out: usize,
) -> u32 {
    mochi_kernel::navigation::smooth_nav_path(
        blocked_ptr, width, height, in_xy, in_len, simplify_collinear, out_xy, max_out,
    )
}

/// One packed pair (32 doubles), followed by the four output doubles.
/// Safety: the caller owns an aligned, writable record in linear memory.
#[no_mangle]
pub unsafe extern "C" fn convex_cast(record: *mut f64) {
    let data = std::slice::from_raw_parts_mut(record, 36);
    let hit = mochi_kernel::ccd::cast(&data[..32]);
    data[32..].copy_from_slice(&hit);
}
