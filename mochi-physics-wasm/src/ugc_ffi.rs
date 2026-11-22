#[no_mangle]
pub extern "C" fn audit_accessory_mesh(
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
    mochi_kernel::ugc_audit::audit_accessory_mesh(
        positions,
        vertex_count,
        indices,
        index_count,
        max_triangles,
        max_extent_x,
        max_extent_y,
        max_extent_z,
        out_metrics,
    )
}
