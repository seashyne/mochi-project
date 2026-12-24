use glam::{Quat, Vec3, Vec4};
use gltf::animation::{util::ReadOutputs, Interpolation};
use gltf::Gltf;

#[derive(Default)]
pub(super) struct NodePose {
    pub translation: Option<Vec3>,
    pub rotation: Option<Quat>,
    pub scale: Option<Vec3>,
    pub weights: Option<Vec<f32>>,
}

enum Property {
    Translation,
    Rotation,
    Scale,
    Weights,
}

struct Channel {
    node: usize,
    property: Property,
    mode: Interpolation,
    times: Vec<f32>,
    values: Vec<f32>,
    width: usize,
}

pub(super) struct Clip {
    channels: Vec<Channel>,
    duration: f32,
}

impl Clip {
    pub fn read_all(document: &Gltf, blob: &[u8]) -> Vec<Option<Self>> {
        let mut budget = 750_000;
        document
            .animations()
            .take(128)
            .map(|animation| {
                let mut channels = Vec::new();
                let mut duration = 0_f32;
                for source in animation.channels() {
                    let reader = source.reader(|_| Some(blob));
                    let times: Vec<_> = reader.read_inputs()?.collect();
                    let mode = source.sampler().interpolation();
                    let stride = if mode == Interpolation::CubicSpline {
                        3
                    } else {
                        1
                    };
                    let raw_len = source.sampler().output().count();
                    let count = raw_len
                        .checked_mul(source.sampler().output().dimensions().multiplicity())?;
                    if count > budget || channels.len() >= 4096 {
                        return None;
                    }
                    budget -= count;
                    let (property, values): (_, Vec<f32>) = match reader.read_outputs()? {
                        ReadOutputs::Translations(values) => {
                            (Property::Translation, values.flatten().collect())
                        }
                        ReadOutputs::Rotations(values) => {
                            (Property::Rotation, values.into_f32().flatten().collect())
                        }
                        ReadOutputs::Scales(values) => {
                            (Property::Scale, values.flatten().collect())
                        }
                        ReadOutputs::MorphTargetWeights(values) => {
                            (Property::Weights, values.into_f32().collect())
                        }
                    };
                    let frames = times.len().checked_mul(stride)?;
                    if frames == 0
                        || !values.len().is_multiple_of(frames)
                        || times.iter().any(|time| !time.is_finite() || *time < 0.)
                        || times.windows(2).any(|pair| pair[0] >= pair[1])
                        || values.iter().any(|value| !value.is_finite())
                    {
                        return None;
                    }
                    let width = values.len() / frames;
                    let valid_width = match property {
                        Property::Rotation => width == 4,
                        Property::Weights => (1..=32).contains(&width),
                        _ => width == 3,
                    };
                    if !valid_width {
                        return None;
                    }
                    duration = duration.max(*times.last()?);
                    channels.push(Channel {
                        node: source.target().node().index(),
                        property,
                        mode,
                        times,
                        values,
                        width,
                    });
                }
                Some(Self { channels, duration })
            })
            .collect()
    }

    pub fn apply(&self, time: f32, poses: &mut [NodePose]) {
        let time = if self.duration > 0. {
            time.rem_euclid(self.duration)
        } else {
            0.
        };
        for channel in &self.channels {
            channel.apply(time, &mut poses[channel.node]);
        }
    }
}

impl Channel {
    fn apply(&self, time: f32, pose: &mut NodePose) {
        let len = self.times.len();
        let right = self.times.partition_point(|&t| t <= time).min(len - 1);
        let left = if time >= self.times[len - 1] {
            right
        } else {
            right.saturating_sub(1)
        };
        let duration = self.times[right] - self.times[left];
        let t = if duration > 0. {
            ((time - self.times[left]) / duration).clamp(0., 1.)
        } else {
            0.
        };
        let cubic = self.mode == Interpolation::CubicSpline;
        let read = |frame: usize, slot: usize| {
            let start = if cubic {
                (3 * frame + slot) * self.width
            } else {
                frame * self.width
            };
            &self.values[start..start + self.width]
        };
        let from = read(left, 1);
        let to = read(right, 1);
        let sample = |i: usize| {
            if cubic && left != right {
                let t2 = t * t;
                let t3 = t2 * t;
                (2. * t3 - 3. * t2 + 1.) * from[i]
                    + (t3 - 2. * t2 + t) * duration * read(left, 2)[i]
                    + (3. * t2 - 2. * t3) * to[i]
                    + (t3 - t2) * duration * read(right, 0)[i]
            } else if self.mode == Interpolation::Step {
                from[i]
            } else {
                from[i] + (to[i] - from[i]) * t
            }
        };
        match self.property {
            Property::Translation => {
                pose.translation = Some(Vec3::new(sample(0), sample(1), sample(2)))
            }
            Property::Scale => pose.scale = Some(Vec3::new(sample(0), sample(1), sample(2))),
            Property::Weights => pose.weights = Some((0..self.width).map(sample).collect()),
            Property::Rotation => {
                let q = |slice: &[f32]| {
                    let q = Quat::from_vec4(Vec4::from_slice(slice));
                    if q.is_finite() && q.length_squared() > 1e-12 {
                        q.normalize()
                    } else {
                        Quat::IDENTITY
                    }
                };
                pose.rotation = Some(if self.mode == Interpolation::Linear {
                    q(from).slerp(q(to), t)
                } else {
                    q(&std::array::from_fn::<_, 4, _>(sample))
                });
            }
        }
    }
}
