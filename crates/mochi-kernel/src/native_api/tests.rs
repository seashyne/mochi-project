use super::*;
use crate::{lightmap, terrain};

#[test]
fn lightmap_safe_matches_single_threaded_kernel_bit_exact() {
    let widths = [8u32, 12, 6, 10];
    let heights = [8u32, 10, 6, 8];
    let packed = pack_lightmap_atlas_safe(&widths, &heights, 64, 2);
    assert_eq!(packed.packed_count, 4);

    let charts: Vec<f32> = vec![
        -4.0, 0.0, -4.0, 8.0, 0.0, 0.0, 0.0, 0.0, 8.0, 0.0, 1.0, 0.0,
         0.0, 0.0,  0.0, 4.0, 0.0, 0.0, 0.0, 4.0, 0.0, 0.0, 0.0, 1.0,
         2.0, 1.0, -2.0, 3.0, 0.0, 0.0, 0.0, 0.0, 3.0, 0.0, 1.0, 0.0,
        -2.0, 0.0,  2.0, 5.0, 0.0, 0.0, 0.0, 3.0, 0.0, 0.0, 0.0, -1.0,
    ];
    let occluders: Vec<f32> = vec![
        -1.0, 0.0, -1.0, 1.0, 3.0, 1.0,
         1.5, 0.0,  1.5, 2.5, 2.0, 2.5,
    ];
    let lp = [0.6f32, 0.8, 0.4, 1.0, 0.95, 0.85, 0.25, 0.28, 0.35];

    let mut raw_rgba = vec![0u8; 64 * 64 * 4];
    let raw_texels = lightmap::bake_lightmap(
        charts.as_ptr(),
        packed.rects.as_ptr(),
        4,
        occluders.as_ptr(),
        2,
        lp.as_ptr(),
        16,
        4.0,
        64,
        raw_rgba.as_mut_ptr(),
    );

    let safe = bake_lightmap_safe(&charts, &packed.rects, &occluders, &lp, 16, 4.0, 64);
    assert_eq!(safe.texels_baked, raw_texels);
    assert_eq!(safe.rgba, raw_rgba);
}

#[test]
fn greedy_terrain_collapses_flat_field_to_six_quads() {
    let heights = vec![2u8; 16 * 16];
    let materials = vec![0u8; 16 * 16];
    let palette = [0.25f32, 0.65, 0.3];
    let mesh = build_terrain_mesh_safe(&heights, &materials, &palette, 16, 16, 1.0, 1.0, true);
    assert_eq!(mesh.quad_count, 6);
    assert_eq!(mesh.positions.len(), 6 * 18);

    let rects = build_terrain_colliders_safe(&heights, 16, 16);
    // Layout is [x0, x1, z0, z1, height]
    assert_eq!(rects, vec![0, 16, 0, 16, 2]);
}

#[test]
fn terrain_chunk_batch_matches_single_chunk_bit_exact() {
    let specs: Vec<TerrainChunkSpec> = (0..4)
        .map(|i| TerrainChunkSpec {
            start_x: i * 16,
            start_z: -i * 16,
            cells: 16,
            step: 1,
            biome: (i as u32) % 8,
            seed: 42,
            water_level: 2.0,
        })
        .collect();
    let batch = generate_terrain_chunks_batch_safe(&specs);
    assert_eq!(batch.len(), 4);
    for (spec, out) in specs.iter().zip(batch.iter()) {
        let mut h = vec![0u8; 256];
        let mut m = vec![0u8; 256];
        terrain::generate_terrain_chunk(
            spec.start_x, spec.start_z, spec.cells, spec.step, spec.biome, spec.seed,
            spec.water_level, h.as_mut_ptr(), m.as_mut_ptr(),
        );
        assert_eq!(out.heights, h);
        assert_eq!(out.materials, m);
    }
}

#[test]
fn simplify_mesh_safe_decimates_grid_cleanly() {
    // 4x4 vertex grid = 18 triangles; clustering at cell_size=1.5 merges vertices
    let mut positions = Vec::new();
    for z in 0..4 {
        for x in 0..4 {
            positions.extend_from_slice(&[x as f32, 0.0, z as f32]);
        }
    }
    let mut indices = Vec::new();
    for z in 0..3u32 {
        for x in 0..3u32 {
            let i0 = z * 4 + x;
            let i1 = i0 + 1;
            let i2 = i0 + 4;
            let i3 = i2 + 1;
            indices.extend_from_slice(&[i0, i2, i1, i1, i2, i3]);
        }
    }
    let res = simplify_mesh_safe(&positions, &indices, 1.5);
    assert!(res.vertex_count > 0 && res.vertex_count < 16);
    assert!(res.index_count > 0 && res.index_count < indices.len() as u32);
}
