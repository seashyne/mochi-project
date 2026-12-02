// Safe native mesh LOD decimation API over `crate::mesh_simplify`.

use crate::mesh_simplify;

pub struct SimplifiedMeshResult {
    pub positions: Vec<f32>,
    pub indices: Vec<u32>,
    pub sources: Vec<u32>,
    pub vertex_count: u32,
    pub index_count: u32,
}

pub fn simplify_mesh_safe(
    positions: &[f32],
    indices: &[u32],
    cell_size: f32,
) -> SimplifiedMeshResult {
    let vertex_count = positions.len() / 3;
    let index_count = indices.len();
    if vertex_count == 0
        || index_count < 3
        || index_count % 3 != 0
        || !(cell_size > 0.0)
        || !cell_size.is_finite()
    {
        return SimplifiedMeshResult {
            positions: Vec::new(),
            indices: Vec::new(),
            sources: Vec::new(),
            vertex_count: 0,
            index_count: 0,
        };
    }

    let mut out_positions = vec![0.0f32; vertex_count * 3];
    let mut out_indices = vec![0u32; index_count];
    let mut out_sources = vec![0u32; vertex_count];
    let mut out_counts = [0u32; 2];

    let tris = mesh_simplify::simplify_mesh(
        positions.as_ptr(),
        vertex_count,
        indices.as_ptr(),
        index_count,
        cell_size,
        out_positions.as_mut_ptr(),
        out_indices.as_mut_ptr(),
        out_sources.as_mut_ptr(),
        out_counts.as_mut_ptr(),
    );

    let out_v = out_counts[0] as usize;
    let out_i = out_counts[1] as usize;
    if tris == 0 || out_v == 0 || out_i == 0 {
        return SimplifiedMeshResult {
            positions: Vec::new(),
            indices: Vec::new(),
            sources: Vec::new(),
            vertex_count: 0,
            index_count: 0,
        };
    }

    out_positions.truncate(out_v * 3);
    out_indices.truncate(out_i);
    out_sources.truncate(out_v);
    SimplifiedMeshResult {
        positions: out_positions,
        indices: out_indices,
        sources: out_sources,
        vertex_count: out_counts[0],
        index_count: out_counts[1],
    }
}
