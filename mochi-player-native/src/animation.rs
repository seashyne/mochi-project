mod graph;

use crate::world::World;
use glam::{EulerRot, Mat4, Quat, Vec3};
pub use graph::Graph;
use mochi_kernel::animation::cubic_bezier_ease;
use serde::Deserialize;
use std::collections::BTreeMap;

#[derive(Deserialize)]
pub struct Clip {
    id: String,
    duration: f32,
    #[serde(rename = "loop")]
    repeating: bool,
    tracks: Vec<Track>,
}

#[derive(Deserialize)]
struct Track {
    target: String,
    keyframes: Vec<Key>,
}

#[derive(Deserialize)]
struct Key {
    time: f32,
    position: Option<Coordinates>,
    rotation: Option<Coordinates>,
    scale: Option<Coordinates>,
    easing: Option<String>,
    ease: Option<[f32; 4]>,
}

#[derive(Clone, Copy, Deserialize)]
struct Coordinates {
    x: f32,
    y: f32,
    z: f32,
}

impl From<Coordinates> for Vec3 {
    fn from(v: Coordinates) -> Self {
        Vec3::new(v.x, v.y, v.z)
    }
}

type Channel = fn(&Key) -> Option<Coordinates>;

impl Clip {
    pub fn parse(value: serde_json::Value) -> Option<Self> {
        let mut clip: Self = serde_json::from_value(value).ok()?;
        if clip.id.is_empty()
            || clip.duration <= 0.
            || clip.duration > 3600.
            || clip.tracks.len() > 256
        {
            return None;
        }
        clip.tracks.retain(|track| {
            !track.target.is_empty()
                && !track.keyframes.is_empty()
                && track.keyframes.len() <= 10_000
                && track
                    .keyframes
                    .windows(2)
                    .all(|keys| keys[0].time < keys[1].time)
                && track.keyframes.iter().all(|key| {
                    (0. ..=clip.duration).contains(&key.time)
                        && [key.position, key.rotation, key.scale]
                            .into_iter()
                            .flatten()
                            .all(|v| {
                                let vector = Vec3::from(v);
                                vector.is_finite() && vector.abs().max_element() <= 1e5
                            })
                })
        });
        Some(clip)
    }

    pub fn has_bones(&self, id: &str) -> bool {
        self.tracks.iter().any(|track| {
            track
                .target
                .split_once('/')
                .is_some_and(|(root, _)| root == id)
        })
    }

    fn time(&self, elapsed: f32, repeat: bool) -> f32 {
        if repeat {
            elapsed.rem_euclid(self.duration)
        } else {
            elapsed.clamp(0., self.duration)
        }
    }
}

struct Frames(Vec<(f32, Vec3, Option<[f32; 4]>, bool)>);

impl Frames {
    fn bind(keys: &[Key], channel: Channel) -> Self {
        Self(
            keys.iter()
                .filter_map(|k| {
                    let value = Vec3::from(channel(k)?);
                    let ease = k.easing.as_deref();
                    let curve = (ease == Some("bezier")).then(|| {
                        k.ease
                            .filter(|p| {
                                p.iter().all(|x| x.is_finite())
                                    && (0. ..=1.).contains(&p[0])
                                    && (0. ..=1.).contains(&p[2])
                            })
                            .unwrap_or([0.25, 0.1, 0.25, 1.])
                    });
                    Some((k.time, value, curve, ease == Some("step")))
                })
                .collect(),
        )
    }

    fn sample(&self, time: f32) -> Option<Vec3> {
        let end = self.0.partition_point(|(t, _, _, _)| *t <= time);
        let &(start, from, curve, step) = self.0.get(end.saturating_sub(1))?;
        let Some(&(finish, to, _, _)) = self.0.get(end) else {
            return Some(from);
        };
        if end == 0 || step {
            return Some(from);
        }
        let progress = (time - start) / (finish - start);
        let t = curve.map_or(progress, |[a, b, c, d]| {
            cubic_bezier_ease(a, b, c, d, progress)
        });
        let value = from.lerp(to, t);
        value.is_finite().then_some(value)
    }
}

struct BoundTrack {
    target: Target,
    channels: [Frames; 3],
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
enum Target {
    Part(usize),
    Bone(usize, String),
}

#[derive(Clone, Copy)]
struct Pose {
    scale: Vec3,
    rotation: Quat,
    position: Vec3,
}

impl Pose {
    fn new(matrix: Mat4) -> Self {
        let (scale, rotation, position) = matrix.to_scale_rotation_translation();
        Self {
            scale,
            rotation,
            position,
        }
    }
    fn mix(self, other: Self, weight: f32) -> Self {
        Self {
            position: self.position.lerp(other.position, weight),
            scale: self.scale.lerp(other.scale, weight),
            rotation: self.rotation.slerp(other.rotation, weight),
        }
    }
    fn matrix(self) -> Mat4 {
        Mat4::from_scale_rotation_translation(self.scale, self.rotation, self.position)
    }
}

struct BoundClip {
    clip: Clip,
    tracks: Vec<BoundTrack>,
}

pub struct Animations {
    clips: Vec<BoundClip>,
    elapsed: f32,
    graph: Option<graph::Machine>,
    base: BTreeMap<Target, Pose>,
    poses: BTreeMap<Target, Pose>,
}

impl Animations {
    pub fn new(world: &mut World) -> Self {
        let by_id: BTreeMap<_, _> = world
            .blocks
            .iter()
            .enumerate()
            .filter(|(_, b)| !b.id.is_empty())
            .map(|(i, b)| (b.id.clone(), i))
            .collect();
        let mut base = BTreeMap::new();
        let clips: Vec<_> = std::mem::take(&mut world.clips)
            .into_iter()
            .map(|mut clip| {
                let tracks = std::mem::take(&mut clip.tracks)
                    .into_iter()
                    .filter_map(|track| {
                        let (root, bone) = track
                            .target
                            .split_once('/')
                            .map_or((track.target.as_str(), None), |(root, bone)| {
                                (root, Some(bone))
                            });
                        let index = *by_id.get(root)?;
                        if matches!(world.blocks[index].shape, crate::world::Shape::Terrain(_)) {
                            return None;
                        }
                        let (target, matrix) = if let Some(bone) = bone {
                            let matrix = world.model_nodes.get(&index)?.get(bone)?;
                            (Target::Bone(index, bone.to_owned()), *matrix)
                        } else {
                            (Target::Part(index), world.blocks[index].transform)
                        };
                        base.entry(target.clone())
                            .or_insert_with(|| Pose::new(matrix));
                        Some(BoundTrack {
                            target,
                            channels: [
                                Frames::bind(&track.keyframes, |k| k.position),
                                Frames::bind(&track.keyframes, |k| k.rotation),
                                Frames::bind(&track.keyframes, |k| k.scale),
                            ],
                        })
                    })
                    .collect();
                BoundClip { clip, tracks }
            })
            .collect();
        let graph = world
            .animation_graph
            .take()
            .and_then(|def| graph::Machine::new(def, &clips));
        Self {
            clips,
            graph,
            base,
            poses: BTreeMap::new(),
            elapsed: 0.,
        }
    }

    pub fn indices(&self) -> impl Iterator<Item = usize> + '_ {
        self.base.keys().filter_map(|target| match target {
            Target::Part(index) => Some(*index),
            _ => None,
        })
    }

    pub fn state(&self) -> Option<&str> {
        self.graph.as_ref().map(graph::Machine::name)
    }

    pub fn parameter(&mut self, name: &str, value: serde_json::Value, trigger: bool) {
        if let Some(graph) = &mut self.graph {
            graph.set(name, value, trigger);
        }
    }

    pub fn step(&mut self, world: &mut World, dt: f32) {
        if self.base.is_empty() {
            return;
        }
        self.elapsed += dt;
        self.poses.clone_from(&self.base);
        if let Some(graph) = &mut self.graph {
            for (index, time, weight) in graph.step(dt, &self.clips) {
                apply(
                    &self.clips[index],
                    time,
                    weight,
                    &self.base,
                    &mut self.poses,
                );
            }
        } else {
            for bound in &self.clips {
                apply(
                    bound,
                    bound.clip.time(self.elapsed, bound.clip.repeating),
                    1.,
                    &self.base,
                    &mut self.poses,
                );
            }
        }
        for (target, &pose) in &self.poses {
            if pose.scale.abs().min_element() < 0.0001 {
                continue;
            }
            match target {
                Target::Part(index) if !world.blocks[*index].remote_body => {
                    world.blocks[*index].animate(pose.matrix())
                }
                Target::Part(_) => {}
                Target::Bone(index, name) => {
                    world.blocks[*index]
                        .bones
                        .insert(name.clone(), pose.matrix());
                }
            }
        }
    }
}

fn apply(
    bound: &BoundClip,
    time: f32,
    weight: f32,
    base: &BTreeMap<Target, Pose>,
    poses: &mut BTreeMap<Target, Pose>,
) {
    for track in &bound.tracks {
        let [translation, rotation, scale] = &track.channels;
        let previous = poses[&track.target];
        let mut target = base[&track.target];
        if let Some(v) = translation.sample(time) {
            target.position = v;
        }
        if let Some(v) = scale.sample(time) {
            target.scale = v;
        }
        if let Some(v) = rotation.sample(time) {
            target.rotation = Quat::from_euler(EulerRot::XYZ, v.x, v.y, v.z);
        }
        poses.insert(track.target.clone(), previous.mix(target, weight));
    }
}
