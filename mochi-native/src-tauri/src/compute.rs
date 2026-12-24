// Native multithreaded Rust compute IPC commands backed directly by `mochi-kernel`.
// Heavy Studio/authoring workloads (lightmap baking, large terrain meshing) execute on
// Tokio's blocking thread pool + Rayon instead of blocking the WebView UI thread.

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use mochi_kernel::native_api::{
    bake_lightmap_safe, build_terrain_colliders_safe, build_terrain_mesh_safe,
    generate_terrain_chunk_safe, generate_terrain_chunks_batch_safe, pack_lightmap_atlas_safe,
    simplify_mesh_safe, TerrainChunkSpec,
};
use serde::{Deserialize, Serialize};

const MAX_ATLAS_SIZE: usize = 4096;
const MAX_TERRAIN_DIM: usize = 512;
const MAX_CHUNK_BATCH: usize = 64;
const MAX_MESH_INDICES: usize = 3_000_000;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackAtlasRequest {
    pub widths: Vec<u32>,
    pub heights: Vec<u32>,
    pub atlas_size: u32,
    pub padding: u32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackAtlasResponse {
    pub packed_count: u32,
    pub rects: Vec<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BakeLightmapRequest {
    pub charts: Vec<f32>,
    pub chart_rects: Vec<u32>,
    pub occluders: Vec<f32>,
    pub lighting_params: [f32; 9],
    pub ao_samples: u32,
    pub ao_radius: f32,
    pub atlas_size: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BakeLightmapResponse {
    pub texels_baked: u32,
    pub rgba_base64: String,
    pub atlas_size: usize,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainMeshRequest {
    pub heights: Vec<u8>,
    pub materials: Vec<u8>,
    pub palette_rgb: Vec<f32>,
    pub width: usize,
    pub depth: usize,
    pub cell_size: f32,
    pub voxel_height: f32,
    pub greedy: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainMeshResponse {
    pub quad_count: u32,
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
    pub colors: Vec<f32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainCollidersRequest {
    pub heights: Vec<u8>,
    pub width: usize,
    pub depth: usize,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainChunkRequest {
    pub start_x: i32,
    pub start_z: i32,
    pub cells: usize,
    pub step: i32,
    pub biome: u32,
    pub seed: i32,
    pub water_level: f32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainChunkResponse {
    pub heights: Vec<u8>,
    pub materials: Vec<u8>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimplifyMeshRequest {
    pub positions: Vec<f32>,
    pub indices: Vec<u32>,
    pub cell_size: f32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SimplifyMeshResponse {
    pub positions: Vec<f32>,
    pub indices: Vec<u32>,
    pub sources: Vec<u32>,
    pub vertex_count: u32,
    pub index_count: u32,
}

#[tauri::command]
pub async fn mochi_pack_lightmap_atlas(req: PackAtlasRequest) -> Result<PackAtlasResponse, String> {
    if req.atlas_size as usize > MAX_ATLAS_SIZE {
        return Err(format!("Atlas size exceeds cap ({MAX_ATLAS_SIZE})"));
    }
    tokio::task::spawn_blocking(move || {
        let res = pack_lightmap_atlas_safe(&req.widths, &req.heights, req.atlas_size, req.padding);
        PackAtlasResponse {
            packed_count: res.packed_count,
            rects: res.rects,
        }
    })
    .await
    .map_err(|e| format!("Compute worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_bake_lightmap(req: BakeLightmapRequest) -> Result<BakeLightmapResponse, String> {
    if req.atlas_size == 0 || req.atlas_size > MAX_ATLAS_SIZE {
        return Err(format!("Atlas size must be in 1..={MAX_ATLAS_SIZE}"));
    }
    tokio::task::spawn_blocking(move || {
        let res = bake_lightmap_safe(
            &req.charts,
            &req.chart_rects,
            &req.occluders,
            &req.lighting_params,
            req.ao_samples,
            req.ao_radius,
            req.atlas_size,
        );
        BakeLightmapResponse {
            texels_baked: res.texels_baked,
            rgba_base64: BASE64.encode(&res.rgba),
            atlas_size: req.atlas_size,
        }
    })
    .await
    .map_err(|e| format!("Lightmap bake worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_build_terrain_mesh(req: TerrainMeshRequest) -> Result<TerrainMeshResponse, String> {
    if req.width > MAX_TERRAIN_DIM || req.depth > MAX_TERRAIN_DIM {
        return Err(format!("Terrain dimensions exceed cap ({MAX_TERRAIN_DIM}x{MAX_TERRAIN_DIM})"));
    }
    tokio::task::spawn_blocking(move || {
        let res = build_terrain_mesh_safe(
            &req.heights,
            &req.materials,
            &req.palette_rgb,
            req.width,
            req.depth,
            req.cell_size,
            req.voxel_height,
            req.greedy,
        );
        TerrainMeshResponse {
            quad_count: res.quad_count,
            positions: res.positions,
            normals: res.normals,
            colors: res.colors,
        }
    })
    .await
    .map_err(|e| format!("Terrain mesher worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_build_terrain_colliders(req: TerrainCollidersRequest) -> Result<Vec<u32>, String> {
    if req.width > MAX_TERRAIN_DIM || req.depth > MAX_TERRAIN_DIM {
        return Err(format!("Terrain dimensions exceed cap ({MAX_TERRAIN_DIM}x{MAX_TERRAIN_DIM})"));
    }
    tokio::task::spawn_blocking(move || build_terrain_colliders_safe(&req.heights, req.width, req.depth))
        .await
        .map_err(|e| format!("Terrain collider worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_mix_biomes(
    a: Vec<u8>, b: Vec<u8>, width: usize, band: u32, seed: u32,
) -> Result<Vec<u8>, String> {
    if width == 0 || width > 64 || a.is_empty() || a.len() > width * 64 * 4 ||
        a.len() % (width * 4) != 0 || b.len() != a.len() {
        return Err("Invalid biome dimensions".into());
    }
    tokio::task::spawn_blocking(move || {
        let mut out = vec![0; a.len()];
        mochi_kernel::native_api::mix_biomes_safe(&a, &b, width, band, seed, &mut out);
        out
    }).await.map_err(|e| format!("Biome worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_rasterize_terrain(
    pixels: Vec<u8>, colors: Vec<u8>, palette: Vec<u8>, peak: u8, base: u8,
) -> Result<Vec<u8>, String> {
    if pixels.is_empty() || pixels.len() > 64 * 64 * 4 || pixels.len() % 4 != 0 ||
        (!colors.is_empty() && pixels.len() != colors.len()) || palette.len() != 33 || peak > 32 || base > 10 {
        return Err("Invalid terrain raster".into());
    }
    tokio::task::spawn_blocking(move || {
        let mut out = vec![0; pixels.len() / 2];
        mochi_kernel::native_api::rasterize_terrain_safe(&pixels, &colors, &palette, peak, base, &mut out);
        out
    }).await.map_err(|e| format!("Terrain image worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_generate_terrain_chunk(req: TerrainChunkRequest) -> Result<TerrainChunkResponse, String> {
    if req.cells == 0 || req.cells > MAX_TERRAIN_DIM {
        return Err(format!("Chunk cells must be in 1..={MAX_TERRAIN_DIM}"));
    }
    tokio::task::spawn_blocking(move || {
        let (heights, materials) = generate_terrain_chunk_safe(
            req.start_x, req.start_z, req.cells, req.step, req.biome, req.seed, req.water_level,
        );
        TerrainChunkResponse { heights, materials }
    })
    .await
    .map_err(|e| format!("Terrain chunk worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_generate_terrain_chunks_batch(
    chunks: Vec<TerrainChunkRequest>,
) -> Result<Vec<TerrainChunkResponse>, String> {
    if chunks.len() > MAX_CHUNK_BATCH {
        return Err(format!("Batch size exceeds cap ({MAX_CHUNK_BATCH})"));
    }
    for req in &chunks {
        if req.cells == 0 || req.cells > MAX_TERRAIN_DIM {
            return Err(format!("Chunk cells must be in 1..={MAX_TERRAIN_DIM}"));
        }
    }
    tokio::task::spawn_blocking(move || {
        let specs: Vec<TerrainChunkSpec> = chunks
            .iter()
            .map(|r| TerrainChunkSpec {
                start_x: r.start_x,
                start_z: r.start_z,
                cells: r.cells,
                step: r.step,
                biome: r.biome,
                seed: r.seed,
                water_level: r.water_level,
            })
            .collect();
        generate_terrain_chunks_batch_safe(&specs)
            .into_iter()
            .map(|out| TerrainChunkResponse { heights: out.heights, materials: out.materials })
            .collect()
    })
    .await
    .map_err(|e| format!("Terrain batch worker failed: {e}"))
}

#[tauri::command]
pub async fn mochi_simplify_mesh(req: SimplifyMeshRequest) -> Result<SimplifyMeshResponse, String> {
    if req.indices.len() > MAX_MESH_INDICES {
        return Err(format!("Mesh index count exceeds cap ({MAX_MESH_INDICES})"));
    }
    tokio::task::spawn_blocking(move || {
        let res = simplify_mesh_safe(&req.positions, &req.indices, req.cell_size);
        SimplifyMeshResponse {
            positions: res.positions,
            indices: res.indices,
            sources: res.sources,
            vertex_count: res.vertex_count,
            index_count: res.index_count,
        }
    })
    .await
    .map_err(|e| format!("Mesh simplification worker failed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn terrain_editor_commands() {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let a = vec![10,10,10,1,1,1,1,1,1,8,8,8];
            let b = vec![2,2,2,3,3,3,0,0,0,0,0,0];
            let grid = mochi_mix_biomes(a,b,3,2,8).await.unwrap();
            assert_eq!(grid, [10,6,2,1,3,3,1,0,0,8,0,0]);
            assert!(mochi_mix_biomes(vec![],vec![],0,2,8).await.is_err());
            let raster = mochi_rasterize_terrain(vec![255;4],vec![],vec![0;33],12,5).await.unwrap();
            assert_eq!(raster, [12,5]);
            assert!(mochi_rasterize_terrain(vec![1],vec![],vec![],12,5).await.is_err());
        });
    }

    #[test]
    fn native_compute_pack_and_bake_roundtrip() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let packed = mochi_pack_lightmap_atlas(PackAtlasRequest {
                widths: vec![8],
                heights: vec![8],
                atlas_size: 32,
                padding: 2,
            })
            .await
            .unwrap();
            assert_eq!(packed.packed_count, 1);

            let baked = mochi_bake_lightmap(BakeLightmapRequest {
                charts: vec![-2.0, 0.0, -2.0, 4.0, 0.0, 0.0, 0.0, 0.0, 4.0, 0.0, 1.0, 0.0],
                chart_rects: packed.rects,
                occluders: vec![],
                lighting_params: [0.0, 1.0, 0.0, 1.0, 1.0, 1.0, 0.2, 0.2, 0.2],
                ao_samples: 8,
                ao_radius: 3.0,
                atlas_size: 32,
            })
            .await
            .unwrap();
            assert_eq!(baked.texels_baked, 64);
            assert_eq!(BASE64.decode(&baked.rgba_base64).unwrap().len(), 32 * 32 * 4);
        });
    }
}
