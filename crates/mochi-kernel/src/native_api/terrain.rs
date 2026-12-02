// Safe native terrain meshing, collider scanning, and Rayon-parallel chunk generation.

use crate::terrain;

pub struct TerrainMeshResult {
    pub quad_count: u32,
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
    pub colors: Vec<f32>,
}

#[derive(Clone, Copy)]
pub struct TerrainChunkSpec {
    pub start_x: i32,
    pub start_z: i32,
    pub cells: usize,
    pub step: i32,
    pub biome: u32,
    pub seed: i32,
    pub water_level: f32,
}

pub struct TerrainChunkOutput {
    pub heights: Vec<u8>,
    pub materials: Vec<u8>,
}

pub fn build_terrain_mesh_safe(
    heights: &[u8],
    materials: &[u8],
    palette_rgb: &[f32],
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    greedy: bool,
) -> TerrainMeshResult {
    let cells = width.saturating_mul(depth);
    if cells == 0 || heights.len() < cells || materials.len() < cells || palette_rgb.len() < 3 {
        return TerrainMeshResult {
            quad_count: 0,
            positions: Vec::new(),
            normals: Vec::new(),
            colors: Vec::new(),
        };
    }
    let max_quads = cells.saturating_mul(6).max(64);
    let mut positions = vec![0.0f32; max_quads * 18];
    let mut normals = vec![0.0f32; max_quads * 18];
    let mut colors = vec![0.0f32; max_quads * 18];
    let quad_count = terrain::build_terrain_mesh(
        heights.as_ptr(),
        materials.as_ptr(),
        palette_rgb.as_ptr(),
        palette_rgb.len() / 3,
        width,
        depth,
        cell_size,
        voxel_height,
        u32::from(greedy),
        max_quads,
        positions.as_mut_ptr(),
        normals.as_mut_ptr(),
        colors.as_mut_ptr(),
    );
    let used = (quad_count as usize) * 18;
    positions.truncate(used);
    normals.truncate(used);
    colors.truncate(used);
    TerrainMeshResult { quad_count, positions, normals, colors }
}

pub fn build_terrain_colliders_safe(heights: &[u8], width: usize, depth: usize) -> Vec<u32> {
    let cells = width.saturating_mul(depth);
    if cells == 0 || heights.len() < cells {
        return Vec::new();
    }
    let max_rects = cells.max(1);
    let mut rects = vec![0u32; max_rects * 5];
    let count = terrain::build_terrain_colliders(
        heights.as_ptr(),
        width,
        depth,
        max_rects,
        rects.as_mut_ptr(),
    ) as usize;
    rects.truncate(count * 5);
    rects
}

pub fn generate_terrain_chunk_safe(
    start_x: i32,
    start_z: i32,
    cells: usize,
    step: i32,
    biome: u32,
    seed: i32,
    water_level: f32,
) -> (Vec<u8>, Vec<u8>) {
    let total = cells.saturating_mul(cells);
    if total == 0 || step <= 0 {
        return (Vec::new(), Vec::new());
    }
    let mut heights = vec![0u8; total];
    let mut materials = vec![0u8; total];
    let wl = water_level as f64;

    #[cfg(feature = "parallel")]
    {
        use rayon::prelude::*;
        heights
            .par_chunks_mut(cells)
            .zip(materials.par_chunks_mut(cells))
            .enumerate()
            .for_each(|(lz, (h_row, m_row))| {
                let wz = (start_z + (lz as i32) * step) as f64;
                for lx in 0..cells {
                    let wx = (start_x + (lx as i32) * step) as f64;
                    let (h, m) = terrain::evaluate_world_cell(wx, wz, biome, seed, wl);
                    h_row[lx] = h;
                    m_row[lx] = m;
                }
            });
    }
    #[cfg(not(feature = "parallel"))]
    {
        terrain::generate_terrain_chunk(
            start_x, start_z, cells, step, biome, seed, water_level,
            heights.as_mut_ptr(), materials.as_mut_ptr(),
        );
        let _ = wl;
    }

    (heights, materials)
}

/// Generates a batch of open-world terrain chunks in parallel across all CPU cores (Rayon).
pub fn generate_terrain_chunks_batch_safe(specs: &[TerrainChunkSpec]) -> Vec<TerrainChunkOutput> {
    let gen_one = |s: &TerrainChunkSpec| {
        let total = s.cells.saturating_mul(s.cells);
        if total == 0 || s.step <= 0 {
            return TerrainChunkOutput { heights: Vec::new(), materials: Vec::new() };
        }
        let mut heights = vec![0u8; total];
        let mut materials = vec![0u8; total];
        terrain::generate_terrain_chunk(
            s.start_x, s.start_z, s.cells, s.step, s.biome, s.seed, s.water_level,
            heights.as_mut_ptr(), materials.as_mut_ptr(),
        );
        TerrainChunkOutput { heights, materials }
    };

    #[cfg(feature = "parallel")]
    {
        use rayon::prelude::*;
        specs.par_iter().map(gen_one).collect()
    }
    #[cfg(not(feature = "parallel"))]
    {
        specs.iter().map(gen_one).collect()
    }
}
