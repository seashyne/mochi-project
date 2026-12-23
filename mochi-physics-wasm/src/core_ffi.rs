// Extended C-ABI WebAssembly exports for procedural terrain streaming,
// terrain brush sculpting, generation-stamped Grid A*, animation track batching,
// and SoA frustum/distance LOD culling.

/// # Safety
/// Inputs and output must be disjoint, sized and aligned scratch allocations.
#[no_mangle]
pub unsafe extern "C" fn volume_mesh(
    columns: *const u32, materials: *const u8, colors: *const f32, width: usize, depth: usize,
    cell: f32, rise: f32, mode: u32, output: *mut f32, capacity: usize,
) -> usize {
    if width == 0 || depth == 0 || width > 64 || depth > 64 || columns.is_null() ||
        materials.is_null() || colors.is_null() || output.is_null() || capacity > 24_000_000 {
        return 0;
    }
    let n = width * depth;
    let input = mochi_kernel::terrain::Volume {
        columns: std::slice::from_raw_parts(columns, n),
        materials: std::slice::from_raw_parts(materials, n),
        colors: std::slice::from_raw_parts(colors, 33),
        width, depth, cell, rise, mode,
    };
    input.emit(std::slice::from_raw_parts_mut(output, capacity))
}

/// # Safety
/// The caller supplies disjoint scratch allocations for the RGBA inputs, RGB palette and output.
#[no_mangle]
pub unsafe extern "C" fn rasterize_terrain(
    pixels: *const u8, colors: *const u8, palette: *const u8,
    count: usize, peak: u8, base: u8, out: *mut u8,
) -> usize {
    if count == 0 || count > 4096 || pixels.is_null() || palette.is_null() || out.is_null() {
        return 0;
    }
    let colors = if colors.is_null() { &[] } else { std::slice::from_raw_parts(colors, count * 4) };
    mochi_kernel::terrain::rasterize(
        std::slice::from_raw_parts(pixels, count * 4), colors, std::slice::from_raw_parts(palette, 33),
        peak, base, std::slice::from_raw_parts_mut(out, count * 2),
    );
    count
}

/// # Safety
/// A, B and output point to disjoint scratch grids with four channels per cell.
#[no_mangle]
pub unsafe extern "C" fn mix_biomes(
    a: *const u8, b: *const u8, width: usize, depth: usize, band: u32, seed: u32, out: *mut u8,
) -> usize {
    if width == 0 || depth == 0 || width > 64 || depth > 64 || a.is_null() || b.is_null() || out.is_null() {
        return 0;
    }
    let len = width * depth * 4;
    mochi_kernel::terrain::mix_biomes(
        std::slice::from_raw_parts(a, len), std::slice::from_raw_parts(b, len), width, band, seed,
        std::slice::from_raw_parts_mut(out, len),
    );
    len
}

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

/// # Safety
/// Three disjoint scratch slices of width*depth, 14 and dx*dz*3 entries.
#[no_mangle]
pub unsafe extern "C" fn rotate_voxels(columns:*const u32,width:usize,depth:usize,
    dx:usize,dz:usize,matrix:*const f64,out:*mut u32)->u32 {
    if width>64 || depth>64 || dx>64 || dz>64 || columns.is_null() || matrix.is_null() || out.is_null() {return 0;}
    mochi_kernel::terrain::resample(std::slice::from_raw_parts(columns,width*depth),width,depth,dx,
        std::slice::from_raw_parts(matrix,14),std::slice::from_raw_parts_mut(out,dx*dz*3)) as u32
}
