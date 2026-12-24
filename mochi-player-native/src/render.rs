pub(crate) mod assets;
mod frame;
pub(crate) mod lights;
mod motion;
use frame::Frame;
use motion::Motion;
mod avatar;
mod model;
mod model_animation;
mod model_rig;
mod parts;
mod pipeline;
mod runtime_parts;
mod terrain;
pub use pipeline::setup;
use pipeline::texture_group;
mod shadow;
mod stage;
use crate::environment::Lighting;
use crate::{play::Player, world::World};
pub use avatar::Look;
use bytemuck::{Pod, Zeroable};
use eframe::egui::{self, PaintCallbackInfo, Rect, Ui};
use eframe::egui_wgpu::{
    Callback, CallbackResources, CallbackTrait, RenderState, ScreenDescriptor,
};
use glam::{Mat4, Quat, Vec3};
pub use stage::scene_vertices;
use std::ops::Range;
use std::sync::Arc;
use wgpu::util::DeviceExt;

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Vertex {
    position: [f32; 3],
    normal: [f32; 3],
    color: [f32; 3],
    uv: [f32; 2],
    pbr: [f32; 3],
    surface: [f32; 2], // opacity and emission
}

impl Vertex {
    fn white() -> Self {
        Self {
            color: [1.; 3],
            surface: [1., 0.],
            ..Self::zeroed()
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Camera {
    view_projection: [[f32; 4]; 4],
    eye: [f32; 4],
    inverse: [[f32; 4]; 4],
    lighting: Lighting,
    clock: [f32; 4],
    poses: [avatar::Pose; 17],
    lights: [lights::Uniform; lights::MAX_LIGHTS],
    sun_matrix: [[f32; 4]; 4],
}

fn cuboid(out: &mut Vec<Vertex>, transform: Mat4, color: [f32; 3]) {
    let faces = [
        (Vec3::X, Vec3::Y, Vec3::Z),
        (Vec3::NEG_X, Vec3::Y, Vec3::NEG_Z),
        (Vec3::Y, Vec3::Z, Vec3::X),
        (Vec3::NEG_Y, Vec3::Z, Vec3::NEG_X),
        (Vec3::Z, Vec3::X, Vec3::Y),
        (Vec3::NEG_Z, Vec3::X, Vec3::NEG_Y),
    ];
    for (normal, u, v) in faces {
        let points = [
            (normal - u - v) * 0.5,
            (normal + u - v) * 0.5,
            (normal + u + v) * 0.5,
            (normal - u + v) * 0.5,
        ];
        let normal = transform
            .transform_vector3(normal)
            .normalize_or_zero()
            .to_array();
        out.extend([0, 1, 2, 0, 2, 3].map(|i| Vertex {
            position: transform.transform_point3(points[i]).to_array(),
            normal,
            color,
            ..Vertex::white()
        }));
    }
}

struct Batch {
    range: Range<usize>,
    image: usize,
    transparent: bool,
}
impl Batch {
    fn push(batches: &mut Vec<Self>, range: Range<usize>, image: usize, transparent: bool) {
        if range.is_empty() {
            return;
        }
        if let Some(last) = batches.last_mut().filter(|b| {
            b.range.end == range.start && b.image == image && b.transparent == transparent
        }) {
            last.range.end = range.end;
        } else {
            batches.push(Self {
                range,
                image,
                transparent,
            });
        }
    }
}

#[derive(Clone)]
pub struct Scene(Arc<stage::Stage>);

struct Uploaded {
    scene: Scene,
    buffer: wgpu::Buffer,
    images: Vec<wgpu::BindGroup>,
    panorama: Option<wgpu::BindGroup>,
    offsets: wgpu::Buffer,
}

struct Graphics {
    shadows: shadow::Shadows,
    pipeline: wgpu::RenderPipeline,
    binding: wgpu::BindGroup,
    camera: wgpu::Buffer,
    avatar: wgpu::Buffer,
    zero_offset: wgpu::Buffer,
    stage: Option<Uploaded>,
    runtime: Option<runtime_parts::Uploaded>,
    textures: wgpu::BindGroupLayout,
    white: wgpu::BindGroup,
    sky: wgpu::RenderPipeline,
    transparent: wgpu::RenderPipeline,
}

pub fn release_scene(state: &RenderState) {
    if let Some(g) = state
        .renderer
        .write()
        .callback_resources
        .get_mut::<Graphics>()
    {
        g.stage = None;
        g.runtime = None;
    }
}

pub fn draw(
    ui: &Ui,
    rect: Rect,
    scene: &Scene,
    player: &Player,
    world: &World,
    look: &Look,
    room: &crate::room::Room,
) {
    if !rect.is_positive() {
        return;
    }
    let time = ui.input(|i| i.time as f32);
    let (view_projection, eye) = player.camera(world, rect.width() / rect.height());
    let mut poses = [avatar::Pose::zeroed(); 17];
    poses[0] = look.pose(
        player.feet,
        player.facing,
        player.stride,
        !player.grounded,
        time,
        world.avatar_scale,
    );
    let mut avatar = vec![if world.first_person {
        Vec::new()
    } else {
        look.ranges()
    }];
    let default_look = Look::new(None, None, &[]);
    let mut labels = Vec::new();
    for (index, peer) in room.peers.values().take(16).enumerate() {
        poses[index + 1] = default_look.pose(
            peer.feet,
            peer.yaw,
            peer.stride,
            false,
            time,
            world.avatar_scale,
        );
        avatar.push(default_look.ranges());
        let clip = view_projection * (peer.feet + Vec3::Y * (2.45 * world.avatar_scale)).extend(1.);
        if clip.w > 0. {
            let pos = clip.truncate() / clip.w;
            if pos.x.abs() <= 1. && pos.y.abs() <= 1. && (0. ..=1.).contains(&pos.z) {
                labels.push((
                    egui::pos2(
                        rect.center().x + pos.x * rect.width() * 0.5,
                        rect.center().y - pos.y * rect.height() * 0.5,
                    ),
                    &peer.name,
                ));
            }
        }
    }
    ui.painter().add(Callback::new_paint_callback(
        rect,
        Frame {
            scene: Some(scene.clone()),
            motion: Motion::new(scene, world),
            runtime: scene
                .0
                .runtime
                .lock()
                .ok()
                .and_then(|mut cache| cache.frame(world)),
            skinned: skin_vertices(scene, world),
            camera: Camera {
                view_projection: view_projection.to_cols_array_2d(),
                eye: eye.extend(1.0).to_array(),
                inverse: view_projection.inverse().to_cols_array_2d(),
                lighting: scene.0.lighting,
                sun_matrix: shadow::matrix(
                    player.feet,
                    scene.0.lighting.light,
                    eye.distance(player.feet),
                )
                .to_cols_array_2d(),
                clock: [time, 0., 0., 0.],
                poses,
                lights: lights::uniforms(&world.lights, time),
            },
            avatar,
        },
    ));
    for (position, name) in labels {
        ui.painter().text(
            position + egui::vec2(0., 1.),
            egui::Align2::CENTER_BOTTOM,
            name,
            egui::FontId::proportional(13.),
            egui::Color32::BLACK,
        );
        ui.painter().text(
            position,
            egui::Align2::CENTER_BOTTOM,
            name,
            egui::FontId::proportional(13.),
            egui::Color32::WHITE,
        );
    }
}

pub fn preview(ui: &Ui, rect: Rect, angle: f32, look: &Look) {
    if !ui.is_rect_visible(rect) || !rect.is_positive() {
        return;
    }
    let target = Vec3::new(0., 1.13, 0.);
    let eye = Vec3::new(0., 1.61, 3.6);
    let view = glam::camera::rh::view::look_at_mat4(eye, target, Vec3::Y);
    let projection = glam::camera::rh::proj::directx::perspective(
        42_f32.to_radians(),
        rect.aspect_ratio(),
        0.05,
        40.,
    );
    ui.painter().add(Callback::new_paint_callback(
        rect,
        Frame {
            scene: None,
            motion: Motion::default(),
            runtime: None,
            skinned: Vec::new(),
            camera: Camera {
                view_projection: (projection * view).to_cols_array_2d(),
                // The portrait has its own front-facing light.
                eye: eye.extend(0.).to_array(),
                poses: {
                    let mut poses = [avatar::Pose::zeroed(); 17];
                    poses[0] = look.pose(Vec3::ZERO, angle, 0., false, 0., 1.);
                    poses
                },
                ..Camera::zeroed()
            },
            avatar: vec![look.ranges()],
        },
    ));
}

fn skin_vertices(scene: &Scene, world: &World) -> Vec<(usize, Vec<Vertex>)> {
    scene
        .0
        .animated_models
        .iter()
        .filter_map(|entry| {
            let block = &world.blocks[entry.index];
            if !block.visible {
                return None;
            }
            let (rig, local) = &*entry.model;
            let mut posed = vec![Vertex::white(); local.len()];
            rig.place(
                local,
                &mut posed,
                model_rig::Pose {
                    named: &block.bones,
                    animation: block
                        .model_animation
                        .map(|clip| (clip, world.animation_time)),
                },
                block.transform,
                block.opacity,
            );
            Some((entry.start, posed))
        })
        .collect()
}
