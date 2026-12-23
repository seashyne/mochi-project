mod avatar;
use crate::{play::Player, world::World};
pub use avatar::Look;
use bytemuck::{Pod, Zeroable};
use eframe::egui::{PaintCallbackInfo, Rect, Ui};
use eframe::egui_wgpu::{
    Callback, CallbackResources, CallbackTrait, RenderState, ScreenDescriptor,
};
use glam::{Mat4, Quat, Vec3};
use std::sync::Arc;
use wgpu::util::DeviceExt;

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Vertex {
    position: [f32; 3],
    normal: [f32; 3],
    color: [f32; 3],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Camera {
    view_projection: [[f32; 4]; 4],
    eye: [f32; 4],
}

const AVATAR_VERTICES: u64 = 36 * 48;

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
        }));
    }
}

pub fn scene_vertices(world: &World) -> Scene {
    let mut vertices = Vec::with_capacity(world.blocks.len() * 36);
    for block in &world.blocks {
        cuboid(&mut vertices, block.transform, block.color);
    }
    Scene(Arc::new(vertices))
}

#[derive(Clone)]
pub struct Scene(Arc<Vec<Vertex>>);

struct Graphics {
    pipeline: wgpu::RenderPipeline,
    binding: wgpu::BindGroup,
    camera: wgpu::Buffer,
    avatar: wgpu::Buffer,
    stage: Option<(Scene, wgpu::Buffer)>,
}

pub fn setup(state: &RenderState) {
    let device = &state.device;
    let camera = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("Player camera"),
        size: size_of::<Camera>() as u64,
        usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });
    let avatar = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("Player avatar"),
        size: AVATAR_VERTICES * size_of::<Vertex>() as u64,
        usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });
    let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("Player camera layout"),
        entries: &[wgpu::BindGroupLayoutEntry {
            binding: 0,
            visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
            ty: wgpu::BindingType::Buffer {
                ty: wgpu::BufferBindingType::Uniform,
                has_dynamic_offset: false,
                min_binding_size: None,
            },
            count: None,
        }],
    });
    let binding = device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("Player camera group"),
        layout: &layout,
        entries: &[wgpu::BindGroupEntry {
            binding: 0,
            resource: camera.as_entire_binding(),
        }],
    });
    let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some("Player blocks"),
        source: wgpu::ShaderSource::Wgsl(include_str!("scene.wgsl").into()),
    });
    let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some("Player scene layout"),
        bind_group_layouts: &[Some(&layout)],
        immediate_size: 0,
    });
    let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("Player scene"), layout: Some(&pipeline_layout),
        vertex: wgpu::VertexState {
            module: &shader, entry_point: Some("vertex"),
            compilation_options: Default::default(),
            buffers: &[Some(wgpu::VertexBufferLayout {
                array_stride: size_of::<Vertex>() as u64,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x3],
            })],
        },
        fragment: Some(wgpu::FragmentState {
            module: &shader, entry_point: Some("fragment"),
            compilation_options: Default::default(),
            targets: &[Some(state.target_format.into())],
        }),
        primitive: Default::default(),
        depth_stencil: Some(wgpu::DepthStencilState {
            format: wgpu::TextureFormat::Depth24Plus, depth_write_enabled: Some(true),
            depth_compare: Some(wgpu::CompareFunction::Less),
            stencil: Default::default(), bias: Default::default(),
        }),
        multisample: Default::default(),
        multiview_mask: None,
        cache: None,
    });
    state.renderer.write().callback_resources.insert(Graphics {
        pipeline,
        binding,
        camera,
        avatar,
        stage: None,
    });
}

struct Frame {
    scene: Option<Scene>,
    camera: Camera,
    avatar: Vec<Vertex>,
}

impl CallbackTrait for Frame {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _: &ScreenDescriptor,
        _: &mut wgpu::CommandEncoder,
        resources: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        let Some(graphics) = resources.get_mut::<Graphics>() else {
            return Vec::new();
        };
        if let Some(current) = &self.scene {
            if graphics
                .stage
                .as_ref()
                .is_none_or(|(loaded, _)| !Arc::ptr_eq(&loaded.0, &current.0))
            {
                let buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("Published scene"),
                    contents: bytemuck::cast_slice(&current.0),
                    usage: wgpu::BufferUsages::VERTEX,
                });
                graphics.stage = Some((current.clone(), buffer));
            }
        }
        queue.write_buffer(&graphics.camera, 0, bytemuck::bytes_of(&self.camera));
        queue.write_buffer(&graphics.avatar, 0, bytemuck::cast_slice(&self.avatar));
        Vec::new()
    }

    fn paint(
        &self,
        _: PaintCallbackInfo,
        pass: &mut wgpu::RenderPass<'static>,
        resources: &CallbackResources,
    ) {
        let Some(graphics) = resources.get::<Graphics>() else {
            return;
        };

        pass.set_pipeline(&graphics.pipeline);
        pass.set_bind_group(0, &graphics.binding, &[]);
        if let (Some(_), Some((scene, buffer))) = (&self.scene, &graphics.stage) {
            pass.set_vertex_buffer(0, buffer.slice(..));
            pass.draw(0..scene.0.len() as u32, 0..1);
        }
        pass.set_vertex_buffer(0, graphics.avatar.slice(..));
        pass.draw(0..self.avatar.len() as u32, 0..1);
    }
}

pub fn draw(ui: &Ui, rect: Rect, scene: &Scene, player: &Player, world: &World, look: &Look) {
    if !rect.is_positive() {
        return;
    }
    let (view_projection, eye) = player.camera(world, rect.width() / rect.height());
    ui.painter().add(Callback::new_paint_callback(
        rect,
        Frame {
            scene: Some(scene.clone()),
            camera: Camera {
                view_projection: view_projection.to_cols_array_2d(),
                eye: eye.extend(1.0).to_array(),
            },
            avatar: avatar::vertices(player.feet, player.facing, player.stride, look),
        },
    ));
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
            camera: Camera {
                view_projection: (projection * view).to_cols_array_2d(),
                // The portrait has its own front-facing light.
                eye: eye.extend(0.).to_array(),
            },
            avatar: avatar::vertices(Vec3::ZERO, angle, 0., look),
        },
    ));
}
