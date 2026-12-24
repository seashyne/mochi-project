use super::{assets, model, parts, terrain, Batch, Scene, Vertex};
use crate::{
    environment::Lighting,
    world::{Shape, World},
};
use image::RgbaImage;
use std::{collections::HashMap, sync::Arc};

pub(super) struct Stage {
    pub runtime: std::sync::Mutex<super::runtime_parts::Cache>,
    pub vertices: Vec<Vertex>,
    pub parts: Vec<(usize, std::ops::Range<u32>)>,
    pub animated_models: Vec<AnimatedModel>,
    pub casters: Vec<std::ops::Range<u32>>,
    pub batches: Vec<Batch>,
    pub images: Vec<RgbaImage>,
    pub panorama: Option<RgbaImage>,
    pub lighting: Lighting,
}

pub(super) struct AnimatedModel {
    pub index: usize,
    pub start: usize,
    pub model: Arc<(super::model_rig::Rig, Vec<Vertex>)>,
}

const MAX_ANIMATED_VERTICES: usize = 150_000;

const MAX_VERTICES: usize = 1_200_000;
const TOO_LARGE: &str = "This scene exceeds the native preview's geometry budget.";

// Executed once on the catalog worker. No file I/O or mesh generation in the frame loop.
pub fn scene_vertices(world: &mut World) -> Result<Scene, String> {
    let mut downloads = assets::Downloads::new();
    let env = &world.environment;
    let wants_sky = env.celestial_enabled == Some(false) || env.panorama().is_some();
    let panorama = if wants_sky {
        assets::panorama(env, &mut downloads)
    } else {
        None
    };
    world.sky_unavailable = wants_sky && panorama.is_none();
    let lighting = env.lighting(panorama.is_some());
    let mut vertices = Vec::with_capacity(world.blocks.len().min(2048) * 36);
    let mut batches = Vec::new();
    let mut casters: Vec<std::ops::Range<u32>> = Vec::new();
    let mut images = Vec::new();
    let mut models = HashMap::new();
    let mut cached_vertices = 0;
    let mut spans = Vec::new();
    let mut animated_models = Vec::new();
    let mut animated_vertices = 0;
    for (index, block) in world.blocks.iter_mut().enumerate() {
        if !block.visible
            && (world.scripts.is_empty() || block.id.is_empty())
            && !matches!(block.shape, Shape::Model(_))
        {
            continue;
        }
        let start = vertices.len();
        let mut shadow_end = None;
        if let Shape::Model(key) = &block.shape {
            let model = models.entry(key.clone()).or_insert_with(|| {
                let bytes = downloads.asset(key)?;
                let model = model::load(&bytes, &mut images, MAX_VERTICES - cached_vertices)?;
                cached_vertices += model.vertices.len();
                Some(model)
            });
            let Some(model) = model else {
                world.skipped += 1;
                block.solid = false;
                continue;
            };
            if start + model.vertices.len() > MAX_VERTICES {
                return Err(TOO_LARGE.into());
            }
            vertices.extend_from_slice(&model.vertices);
            let placed = &mut vertices[start..];
            parts::transform(placed, block.transform);
            block.bounds_origin = model::bounds(placed).ok_or("Invalid model transform.")?;
            (block.min, block.max) = block.bounds_origin;
            if block.opacity <= 0. || !block.visible && world.scripts.is_empty() {
                vertices.truncate(start);
                continue;
            }
            if block
                .model_animation
                .is_some_and(|clip| model.skin.0.has_clip(clip))
                || world.clips.iter().any(|clip| clip.has_bones(&block.id))
            {
                if animated_vertices + model.vertices.len() > MAX_ANIMATED_VERTICES {
                    world.skipped += 1;
                } else {
                    world.model_nodes.insert(index, model.skin.0.rest_nodes());
                    animated_models.push(AnimatedModel {
                        index,
                        start,
                        model: Arc::clone(&model.skin),
                    });
                    animated_vertices += model.vertices.len();
                }
            }
            for v in placed {
                v.surface[0] *= block.opacity
            }
            for b in &model.batches {
                Batch::push(
                    &mut batches,
                    start + b.range.start..start + b.range.end,
                    b.image,
                    b.transparent || block.opacity < 1.,
                );
            }
        } else if block.opacity > 0. {
            if let Shape::Terrain(grid) = &block.shape {
                let end =
                    terrain::append(&mut vertices, grid, block, MAX_VERTICES).ok_or(TOO_LARGE)?;
                Batch::push(&mut batches, start..end, 0, block.opacity < 1.);
                Batch::push(&mut batches, end..vertices.len(), 0, true);
                shadow_end = Some(end);
            } else {
                parts::append(&mut vertices, block);
                Batch::push(&mut batches, start..vertices.len(), 0, block.opacity < 1.);
            }
        }
        if vertices.len() > start {
            spans.push((index, start as u32..vertices.len() as u32));
        }
        let end = shadow_end.unwrap_or(vertices.len());
        if block.cast_shadow && end > start {
            if let Some(last) = casters.last_mut().filter(|r| r.end == start as u32) {
                last.end = end as u32;
            } else {
                casters.push(start as u32..end as u32);
            }
        }
        if vertices.len() > MAX_VERTICES || batches.len() > 20_000 {
            return Err(TOO_LARGE.into());
        }
    }
    if !world.has_spawn {
        if let Some(b) = world.blocks.iter().find(|b| b.solid && !b.dynamic) {
            world.spawn = (b.min + b.max) * 0.5;
            world.spawn.y = b.max.y + 0.08;
        }
    }
    Ok(Scene(Arc::new(Stage {
        runtime: Default::default(),
        vertices,
        parts: spans,
        animated_models,
        casters,
        batches,
        images,
        panorama,
        lighting,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn scene(objects: serde_json::Value) -> (World, Scene) {
        let manifest = json!({"scenes":{"scenes/main.json":{"objects":objects}}});
        let mut world = World::from_manifest("Studio".into(), &manifest.to_string()).unwrap();
        let mesh = scene_vertices(&mut world).unwrap();
        (world, mesh)
    }

    #[test]
    fn uses_studio_dimensions_and_saved_coin_rotation() {
        let (world, mesh) = scene(json!([
            {"type":"spawn","scale":{"x":3,"y":0.2,"z":3},"material":"neon"},
            {"type":"coin","position":{"x":0,"y":1,"z":0},"castShadow":false}
        ]));
        assert_eq!(world.skipped, 0);
        let pad = 48 * 12;
        assert_eq!(mesh.0.vertices.len(), pad + 36 * 12);
        assert_eq!(mesh.0.casters.len(), 1);
        assert_eq!(mesh.0.casters[0], 0..pad as u32);
        for v in &mesh.0.vertices[..pad] {
            assert!(v.position[0].hypot(v.position[2]) <= 1.5001);
            assert_eq!(v.surface, [1., 0.58]);
        }
        let (lo, hi) = model::bounds(&mesh.0.vertices[pad..]).unwrap();
        assert!((hi.y - lo.y - 0.2).abs() < 1e-5);
        assert!((hi.x - lo.x - 1.).abs() < 1e-5);
    }

    #[test]
    fn hidden_parts_still_collide_and_broken_models_do_not_create_boxes() {
        let (world, mesh) = scene(json!([
            {"type":"block","visible":false},
            {"type":"block","serviceId":"replicated_storage"},
            {"type":"model","assetUrl":"file:///unknown.glb"},
            {"type":"ramp","material":"glass"},
            {"type":"block","csgMesh":{"positions":[0,0,0,1,0,0,0,1,0]}},
            {"type":"block","csgMesh":{"positions":[1,2,3]}}
        ]));
        assert_eq!(world.skipped, 2);
        assert!(world.blocks[0].solid && !world.blocks[1].solid);
        assert_eq!(mesh.0.vertices.len(), 24 + 3);
        assert!(mesh.0.batches[0].transparent);
        assert_eq!(mesh.0.vertices[24].normal, [0., 0., 1.]);
    }

    #[test]
    fn respects_authored_transforms_and_does_not_drop_studio_primitives() {
        let types = [
            "sphere",
            "cylinder",
            "ramp",
            "corner_wedge",
            "truss",
            "jump_pad",
            "seat",
            "vehicle_seat",
        ];
        for kind in types {
            let (world, mesh) = scene(
                json!([{"type":kind,"position":{"x":9,"y":2,"z":5},"rotation":{"x":0,"y":1.57,"z":0},"scale":{"x":-2,"y":3,"z":1}}]),
            );
            assert_eq!(world.skipped, 0);
            assert!(!mesh.0.vertices.is_empty());
            for v in &mesh.0.vertices {
                assert!((v.position[0] - 9.).abs() < 0.8);
                assert!(glam::Vec3::from_array(v.normal).is_normalized());
            }
        }
    }
}

#[cfg(test)]
mod terrain_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn matches_terrain_cutouts_palette_and_water_batches() {
        let data = json!({"objects":[{"type":"terrain","position":{"x":-3,"y":4,"z":0},"terrain":{
            "width":1,"depth":1,"cellSize":2,"voxelHeight":1,"heights":"5*1","materials":"0*1",
            "cuts":"4*1","palette":["#ff8000"],"waterLevel":7,"waterOpacity":0.35
        }}]});
        let mut world = World::from_manifest("Terrain".into(), &data.to_string()).unwrap();
        let mesh = scene_vertices(&mut world).unwrap().0;
        let spans: Vec<_> = world
            .blocks
            .iter()
            .filter(|b| b.solid)
            .map(|b| (b.min.y, b.max.y))
            .collect();
        assert_eq!(spans, [(7., 9.), (4., 6.)]);
        let (ground, water) = (&mesh.batches[0], &mesh.batches[1]);
        assert!(!ground.transparent && water.transparent);
        assert_eq!(mesh.casters[0].end as usize, water.range.start);
        let top = mesh.vertices[ground.range.clone()]
            .iter()
            .find(|v| v.position[1] == 9.)
            .unwrap();
        assert!((top.color[1] - 128. / 255.).abs() < 1e-5);
        let wave = mesh.vertices[water.range.start];
        assert!((wave.position[1] - 10.92).abs() < 1e-5);
        assert_eq!(wave.surface[0], 0.35);
        assert_eq!(wave.uv, [0.12, 2.2]);
        assert_eq!(world.skipped, 0);
    }

    #[test]
    fn validates_grid_budget_and_keeps_maximum_height_columns() {
        let mut data = json!({"objects":[{"type":"terrain","terrain":{
            "width":1,"depth":1,"cellSize":1,"voxelHeight":1,"heights":"32*1",
            "materials":"2*1","caveFloors":"1*1","caveCeilings":"31*1","smooth":true
        }}]});
        let mut world = World::from_manifest("Terrain".into(), &data.to_string()).unwrap();
        assert_eq!(world.blocks[0].max.y, 32.);
        assert_eq!(world.blocks[1].max.y, 1.);
        let mesh = scene_vertices(&mut world).unwrap();
        assert!(mesh
            .0
            .vertices
            .iter()
            .all(|v| glam::Vec3::from_array(v.position).is_finite()));
        let block = world.blocks.last().unwrap();
        let Shape::Terrain(grid) = &block.shape else {
            panic!()
        };
        assert!(terrain::append(&mut vec![], grid, block, 1).is_none());
        for raw in ["1*999999999999999999", "33*1", "1*0", "2*1,3*1"] {
            data["objects"][0]["terrain"]["heights"] = json!(raw);
            assert!(World::from_manifest("Invalid".into(), &data.to_string()).is_err());
        }
    }
}
