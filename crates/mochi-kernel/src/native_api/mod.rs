// Safe, idiomatic Rust native APIs over mochi-kernel for desktop and Android apps.
// When the `parallel` feature is enabled, lightmap baking and open-world chunk
// generation parallelize across CPU cores via Rayon with bit-exact WASM parity.

pub use crate::terrain::{Volume,resample};
mod csg;
mod lightmap;
mod mesh;
mod terrain;

pub use csg::{csg_boolean_safe, CsgMeshInput, CsgMeshOutput, CsgOp};
pub use lightmap::{
    bake_lightmap_safe, pack_lightmap_atlas_safe, AtlasPackResult, LightmapBakeResult,
};
pub use crate::terrain::{mix_biomes as mix_biomes_safe, rasterize as rasterize_terrain_safe};
pub use mesh::{simplify_mesh_safe, SimplifiedMeshResult};
pub use terrain::{
    build_terrain_colliders_safe, build_terrain_mesh_safe, generate_terrain_chunk_safe,
    generate_terrain_chunks_batch_safe, TerrainChunkOutput, TerrainChunkSpec, TerrainMeshResult,
};

#[cfg(test)]
mod tests;
