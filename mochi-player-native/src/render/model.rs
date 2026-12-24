// GLB, normalized like engine/assets/modelLoader.ts. Each instance keeps its
// authored transform. All data must be embedded in the GLB's single BIN chunk.
use super::{
    assets,
    model_rig::{Influence, Morph, Pose, Rig, Segment},
    Batch, Vertex,
};
use glam::{Mat4, Vec3};
use gltf::{mesh::Mode, Gltf};
use image::RgbaImage;
use std::collections::HashMap;

pub(super) struct Model {
    pub vertices: Vec<Vertex>,
    pub batches: Vec<Batch>,
    pub skin: std::sync::Arc<(Rig, Vec<Vertex>)>,
}

pub(super) fn bounds(vertices: &[Vertex]) -> Option<(Vec3, Vec3)> {
    if vertices.is_empty() {
        return None;
    }
    let mut low = Vec3::splat(f32::INFINITY);
    let mut high = -low;
    for v in vertices {
        let p = Vec3::from_array(v.position);
        if !p.is_finite() {
            return None;
        }
        low = low.min(p);
        high = high.max(p)
    }
    Some((low, high))
}

fn read(bytes: &[u8], images: &mut Vec<RgbaImage>, budget: usize) -> Option<Model> {
    let doc = Gltf::from_slice(bytes).ok()?;
    let blob = doc.blob.as_deref()?;
    if doc.buffers().len() != 1
        || !matches!(doc.buffers().next()?.source(), gltf::buffer::Source::Bin)
        || doc.nodes().len() > 4096
        || doc.extensions_required().len() > 0
    {
        return None;
    }
    for view in doc.views() {
        if view.offset().checked_add(view.length())? > blob.len() {
            return None;
        }
    }
    for acc in doc.accessors() {
        let stride = acc.view()?.stride().unwrap_or(acc.size());
        if acc.count() == 0
            || acc.count() > 500_000
            || acc.sparse().is_some()
            || stride < acc.size()
            || acc
                .offset()
                .checked_add((acc.count() - 1).checked_mul(stride)?)?
                .checked_add(acc.size())?
                > acc.view()?.length()
        {
            return None;
        }
    }
    let mut rig = Rig::read(&doc, blob)?;
    let scene = doc.default_scene().or_else(|| doc.scenes().next())?;
    let mut stack = scene
        .nodes()
        .map(|node| (node, Mat4::IDENTITY))
        .collect::<Vec<_>>();
    let mut visited = vec![false; doc.nodes().len()];
    let mut vertices = Vec::new();
    let mut batches = Vec::new();
    let mut textures = HashMap::new();
    let mut inputs = 0;
    let mut morph_inputs = 0usize;
    while let Some((node, parent)) = stack.pop() {
        if std::mem::replace(visited.get_mut(node.index())?, true) {
            return None;
        }
        let matrix = parent * Mat4::from_cols_array_2d(&node.transform().matrix());
        if !matrix.is_finite() || matrix.determinant() == 0. {
            return None;
        }
        if stack.len() + node.children().len() > visited.len() {
            return None;
        }
        stack.extend(node.children().map(|child| (child, matrix)));
        let Some(mesh) = node.mesh() else { continue };
        for part in mesh.primitives() {
            if part.mode() != Mode::Triangles || part.morph_targets().len() > 32 {
                return None;
            }
            let reader = part.reader(|_| Some(blob));
            let start = vertices.len();
            let positions = reader.read_positions()?;
            inputs += positions.len();
            if inputs > 600_000 {
                return None;
            }
            let points = positions.map(Vec3::from_array).collect::<Vec<_>>();
            morph_inputs += part.morph_targets().len() * points.len();
            if morph_inputs > 400_000 {
                return None;
            }
            let morphs = reader
                .read_morph_targets()
                .map(|(positions, normals, _)| {
                    let read = |i: Option<_>| {
                        i.map(|v: gltf::accessor::Iter<[f32; 3]>| v.map(Vec3::from_array).collect())
                            .unwrap_or_default()
                    };
                    Morph {
                        positions: read(positions),
                        normals: read(normals),
                    }
                })
                .collect::<Vec<_>>();
            if morphs
                .iter()
                .flat_map(|m| m.positions.iter().chain(&m.normals))
                .any(|v| !v.is_finite())
            {
                return None;
            }
            let indices = reader
                .read_indices()
                .map(|v| v.into_u32().collect::<Vec<_>>())
                .unwrap_or_else(|| (0..points.len() as u32).collect());
            if indices.len() % 3 != 0 || start + indices.len() > budget.min(500_000) {
                return None;
            }
            let normals = reader.read_normals().map(|v| v.collect::<Vec<_>>());
            let colors = reader
                .read_colors(0)
                .map(|v| v.into_rgba_f32().collect::<Vec<_>>());
            let material = part.material();
            let pbr = material.pbr_metallic_roughness();
            let base = pbr.base_color_factor();
            let opaque = material.alpha_mode() == gltf::material::AlphaMode::Opaque;
            let (image, uv) = if let Some(info) = pbr.base_color_texture() {
                let source = info.texture().source();
                let index = if let Some(index) = textures.get(&source.index()) {
                    *index
                } else {
                    let gltf::image::Source::View { view, .. } = source.source() else {
                        return None;
                    };
                    if images.len() >= 32 {
                        return None;
                    }
                    let pixels =
                        assets::texture(blob.get(view.offset()..view.offset() + view.length())?)?;
                    if images.iter().map(|i| i.as_raw().len()).sum::<usize>()
                        + pixels.as_raw().len()
                        > 32 * 1024 * 1024
                    {
                        return None;
                    }
                    images.push(pixels);
                    textures.insert(source.index(), images.len());
                    images.len()
                };
                (
                    index,
                    Some(
                        reader
                            .read_tex_coords(info.tex_coord())?
                            .into_f32()
                            .collect::<Vec<_>>(),
                    ),
                )
            } else {
                (0, None)
            };
            let skin = node.skin().map(|skin| skin.index());
            let mut influences = Vec::new();
            if let Some(skin_id) = skin {
                let joints = reader.read_joints(0)?.into_u16().collect::<Vec<_>>();
                let weights = reader.read_weights(0)?.into_f32().collect::<Vec<_>>();
                for &index in &indices {
                    let joint = *joints.get(index as usize)?;
                    let weights = *weights.get(index as usize)?;
                    if joint
                        .iter()
                        .any(|&j| j as usize >= rig.joint_count(skin_id))
                        || weights.iter().any(|w| !w.is_finite() || *w < 0.)
                    {
                        return None;
                    }
                    let sum: f32 = weights.iter().sum();
                    if sum <= 0. {
                        return None;
                    }
                    influences.push(Influence {
                        joints: joint,
                        weights: weights.map(|w| w / sum),
                    });
                }
            }
            for triangle in indices.as_chunks::<3>().0 {
                let mut face = [Vertex::white(); 3];
                for (v, index) in face.iter_mut().zip(triangle) {
                    let i = *index as usize;
                    v.position = points.get(i)?.to_array();
                    v.pbr = [pbr.roughness_factor(), pbr.metallic_factor(), 1.];
                    if let Some(n) = &normals {
                        v.normal = *n.get(i)?
                    }
                    if let Some(coords) = &uv {
                        v.uv = *coords.get(i)?
                    }
                    let tint = if let Some(c) = &colors {
                        *c.get(i)?
                    } else {
                        [1.; 4]
                    };
                    v.color =
                        std::array::from_fn(|j| (base[j] * tint[j]).clamp(0., 1.).powf(1. / 2.2));
                    if !opaque {
                        v.surface[0] = (base[3] * tint[3]).clamp(0., 1.)
                    }
                }
                if normals.is_none() {
                    let [a, b, c] = face.map(|v| Vec3::from_array(v.position));
                    let normal = (b - a).cross(c - a).normalize_or_zero().to_array();
                    for v in &mut face {
                        v.normal = normal
                    }
                }
                vertices.extend(face)
            }
            rig.segments.push(Segment {
                node: node.index(),
                skin,
                range: start..vertices.len(),
                influences,
                sources: if morphs.is_empty() {
                    Vec::new()
                } else {
                    indices
                },
                morphs,
            });
            Batch::push(&mut batches, start..vertices.len(), image, !opaque);
        }
    }
    let local = vertices.clone();
    rig.place(
        &local,
        &mut vertices,
        Pose {
            named: &Default::default(),
            animation: None,
        },
        Mat4::IDENTITY,
        1.,
    );
    let (lo, hi) = bounds(&vertices)?;
    let size = (hi - lo).max_element();
    if !size.is_finite() || size <= 0. {
        return None;
    }
    let mid = (lo + hi) * 0.5;
    let origin = Vec3::new(mid.x, lo.y, mid.z);
    rig.normalizer = Mat4::from_scale(Vec3::splat(1. / size)) * Mat4::from_translation(-origin);
    for v in &mut vertices {
        v.position = rig
            .normalizer
            .transform_point3(Vec3::from_array(v.position))
            .to_array();
    }
    Some(Model {
        vertices,
        batches,
        skin: std::sync::Arc::new((rig, local)),
    })
}

pub(super) fn load(bytes: &[u8], images: &mut Vec<RgbaImage>, budget: usize) -> Option<Model> {
    let before = images.len();
    // A malformed accessory must not terminate the background scene loader.
    let result =
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| read(bytes, images, budget)))
            .ok()
            .flatten();
    if result.is_none() {
        images.truncate(before)
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn project_glb_preserves_colors_and_fits_on_ground() {
        let bytes = include_bytes!("../../../mochi/public/models/avatar_male.glb");
        let model = load(bytes, &mut vec![], 500_000).unwrap();
        let (lo, hi) = bounds(&model.vertices).unwrap();
        assert!(lo.y.abs() < 1e-5 && (lo.x + hi.x).abs() < 1e-5 && (lo.z + hi.z).abs() < 1e-5);
        assert!(((hi - lo).max_element() - 1.).abs() < 1e-5);
        assert!(model
            .vertices
            .iter()
            .any(|v| v.color != model.vertices[0].color));
        assert!(load(bytes, &mut vec![], 30).is_none());
        assert!(load(&bytes[..100], &mut vec![], 500_000).is_none());
    }
}

#[cfg(test)]
#[path = "model_skin_tests.rs"]
mod skin_tests;
