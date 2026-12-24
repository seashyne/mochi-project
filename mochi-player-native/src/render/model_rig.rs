use super::{
    model_animation::{Clip, NodePose},
    parts, Vertex,
};
use glam::{Mat4, Vec3};
use gltf::Gltf;
use std::{collections::BTreeMap, ops::Range};

struct Node {
    name: Option<String>,
    parent: Option<usize>,
    local: Mat4,
    weights: Vec<f32>,
}

struct Skin {
    joints: Vec<usize>,
    inverse_bind: Vec<Mat4>,
}

#[derive(Clone, Copy)]
pub(super) struct Influence {
    pub joints: [u16; 4],
    pub weights: [f32; 4],
}

pub(super) struct Segment {
    pub node: usize,
    pub skin: Option<usize>,
    pub range: Range<usize>,
    pub influences: Vec<Influence>,
    pub morphs: Vec<Morph>,
    pub sources: Vec<u32>,
}

pub(super) struct Morph {
    pub positions: Vec<Vec3>,
    pub normals: Vec<Vec3>,
}

#[derive(Clone, Copy)]
pub(super) struct Pose<'a> {
    pub named: &'a BTreeMap<String, Mat4>,
    pub animation: Option<(usize, f32)>,
}

pub(super) struct Rig {
    nodes: Vec<Node>,
    order: Vec<usize>,
    skins: Vec<Skin>,
    clips: Vec<Option<Clip>>,
    pub segments: Vec<Segment>,
    pub normalizer: Mat4,
}

impl Rig {
    pub fn read(doc: &Gltf, blob: &[u8]) -> Option<Self> {
        let mut nodes: Vec<_> = doc
            .nodes()
            .map(|node| Node {
                name: node.name().map(str::to_owned),
                parent: None,
                local: Mat4::from_cols_array_2d(&node.transform().matrix()),
                weights: node
                    .weights()
                    .map(<[f32]>::to_vec)
                    .or_else(|| node.mesh()?.weights().map(<[f32]>::to_vec))
                    .unwrap_or_default(),
            })
            .collect();
        for node in doc.nodes() {
            for child in node.children() {
                if nodes[child.index()].parent.replace(node.index()).is_some() {
                    return None;
                }
            }
        }
        let mut order = Vec::with_capacity(nodes.len());
        let mut stack: Vec<_> = doc
            .nodes()
            .filter(|n| nodes[n.index()].parent.is_none())
            .collect();
        while let Some(node) = stack.pop() {
            if order.len() >= nodes.len() {
                return None;
            }
            order.push(node.index());
            stack.extend(node.children());
        }
        if order.len() != nodes.len()
            || nodes
                .iter()
                .any(|n| !n.local.is_finite() || n.local.determinant().abs() < 1e-12)
        {
            return None;
        }
        let mut skins = Vec::new();
        let mut total_joints = 0;
        for skin in doc.skins() {
            let joints: Vec<_> = skin.joints().map(|n| n.index()).collect();
            total_joints += joints.len();
            if total_joints > 8192 {
                return None;
            }
            let inverse_bind: Vec<_> = skin
                .reader(|_| Some(blob))
                .read_inverse_bind_matrices()
                .map(|iter| {
                    iter.map(|matrix| Mat4::from_cols_array_2d(&matrix))
                        .collect()
                })
                .unwrap_or_else(|| vec![Mat4::IDENTITY; joints.len()]);
            if inverse_bind.len() != joints.len() || inverse_bind.iter().any(|m| !m.is_finite()) {
                return None;
            }
            skins.push(Skin {
                joints,
                inverse_bind,
            });
        }
        Some(Self {
            nodes,
            order,
            skins,
            clips: Clip::read_all(doc, blob),
            segments: Vec::new(),
            normalizer: Mat4::IDENTITY,
        })
    }

    pub fn rest_nodes(&self) -> BTreeMap<String, Mat4> {
        self.nodes
            .iter()
            .filter_map(|n| Some((n.name.clone()?, n.local)))
            .collect()
    }

    pub fn joint_count(&self, skin: usize) -> usize {
        self.skins[skin].joints.len()
    }

    pub fn has_clip(&self, index: usize) -> bool {
        self.clips.get(index).is_some_and(Option::is_some)
    }

    pub fn place(
        &self,
        local: &[Vertex],
        out: &mut [Vertex],
        pose: Pose<'_>,
        placement: Mat4,
        opacity: f32,
    ) {
        let mut global = vec![Mat4::IDENTITY; self.nodes.len()];
        let mut animated = Vec::new();
        if let Some((index, time)) = pose.animation {
            if let Some(Some(clip)) = self.clips.get(index) {
                animated.resize_with(self.nodes.len(), NodePose::default);
                clip.apply(time, &mut animated);
            }
        }
        for &i in &self.order {
            let node = &self.nodes[i];
            let mut local = node.local;
            if let Some(update) = animated.get(i) {
                if update.translation.is_some()
                    || update.rotation.is_some()
                    || update.scale.is_some()
                {
                    let (scale, rotation, translation) = local.to_scale_rotation_translation();
                    local = Mat4::from_scale_rotation_translation(
                        update.scale.unwrap_or(scale),
                        update.rotation.unwrap_or(rotation),
                        update.translation.unwrap_or(translation),
                    );
                }
            }
            local = *node
                .name
                .as_ref()
                .and_then(|n| pose.named.get(n))
                .unwrap_or(&local);
            global[i] = node.parent.map_or(Mat4::IDENTITY, |p| global[p]) * local;
        }
        let root = placement * self.normalizer;
        let palettes: Vec<Vec<_>> = self
            .skins
            .iter()
            .map(|skin| {
                skin.joints
                    .iter()
                    .zip(&skin.inverse_bind)
                    .map(|(&i, b)| root * global[i] * *b)
                    .collect()
            })
            .collect();
        out.copy_from_slice(local);
        for segment in &self.segments {
            let verts = &mut out[segment.range.clone()];
            let weights = animated
                .get(segment.node)
                .and_then(|pose| pose.weights.as_deref())
                .unwrap_or(&self.nodes[segment.node].weights);
            if !segment.morphs.is_empty() {
                for (v, &source) in verts.iter_mut().zip(&segment.sources) {
                    let mut p = Vec3::from_array(v.position);
                    let mut n = Vec3::from_array(v.normal);
                    for (morph, &weight) in segment.morphs.iter().zip(weights) {
                        p += morph
                            .positions
                            .get(source as usize)
                            .copied()
                            .unwrap_or_default()
                            * weight;
                        n += morph
                            .normals
                            .get(source as usize)
                            .copied()
                            .unwrap_or_default()
                            * weight;
                    }
                    v.position = p.to_array();
                    v.normal = n.normalize_or_zero().to_array();
                }
            }
            if let Some(skin) = segment.skin {
                let palette = &palettes[skin];
                for (v, influence) in verts.iter_mut().zip(&segment.influences) {
                    let p = Vec3::from_array(v.position);
                    let n = Vec3::from_array(v.normal);
                    let mut position = Vec3::ZERO;
                    let mut normal = Vec3::ZERO;
                    for (joint, weight) in influence.joints.into_iter().zip(influence.weights) {
                        if weight <= 0. {
                            continue;
                        }
                        let matrix = palette[joint as usize];
                        position += matrix.transform_point3(p) * weight;
                        normal += matrix.transform_vector3(n) * weight;
                    }
                    v.position = position.to_array();
                    v.normal = normal.normalize_or_zero().to_array();
                }
            } else {
                parts::transform(verts, root * global[segment.node]);
            }
            for v in verts {
                v.surface[0] *= opacity;
            }
        }
    }
}
