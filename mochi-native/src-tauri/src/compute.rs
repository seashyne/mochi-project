// Native multithreaded Rust compute IPC commands backed directly by `mochi-kernel`.
// Heavy Studio/authoring workloads (lightmap baking, large terrain meshing) execute on
// Tokio's blocking thread pool + Rayon instead of blocking the WebView UI thread.

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use mochi_kernel::native_api::{
    bake_lightmap_safe, build_terrain_colliders_safe, build_terrain_mesh_safe,
    pack_lightmap_atlas_safe,
};
use serde::{Deserialize, Serialize};

const MAX_ATLAS_SIZE: usize = 4096;
const MAX_TERRAIN_DIM: usize = 512;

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

#[cfg(test)]
mod tests {
    use super::*;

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
