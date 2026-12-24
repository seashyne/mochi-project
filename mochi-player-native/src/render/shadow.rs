use super::{Frame, Graphics};
use glam::{Mat4, Vec3};
use wgpu::*;

const SIZE: u32 = 2048;

// Match SceneEnvironment's directional light and texel-aligned shadow camera.
pub(super) fn matrix(focus: Vec3, light: [f32; 4], distance: f32) -> Mat4 {
    let dir = Vec3::new(light[0], light[1], light[2]).normalize();
    let extent = ((distance * 0.75 / 16.).ceil() * 16.).clamp(32., 160.);
    let up = if dir.y.abs() > 0.99 { Vec3::Z } else { Vec3::Y };
    let mut view = glam::camera::rh::view::look_at_mat4(focus + dir * 100., focus, up);
    let step = extent * 2. / SIZE as f32;
    view.w_axis.x = (view.w_axis.x / step).round() * step;
    view.w_axis.y = (view.w_axis.y / step).round() * step;
    glam::camera::rh::proj::directx::orthographic(-extent, extent, -extent, extent, 1., 280.) * view
}

pub(super) struct Shadows {
    pub layout: BindGroupLayout,
    pub binding: BindGroup,
    view: TextureView,
    pipeline: RenderPipeline,
}
impl Shadows {
    pub fn new(
        device: &Device,
        camera: &BindGroupLayout,
        shader: &ShaderModule,
        buffers: &[Option<VertexBufferLayout<'_>>],
    ) -> Self {
        let view = device
            .create_texture(&TextureDescriptor {
                label: Some("Environment sun"),
                size: Extent3d {
                    width: SIZE,
                    height: SIZE,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: 1,
                dimension: TextureDimension::D2,
                format: TextureFormat::Depth24Plus,
                usage: TextureUsages::TEXTURE_BINDING | TextureUsages::RENDER_ATTACHMENT,
                view_formats: &[],
            })
            .create_view(&Default::default());
        let sampler = device.create_sampler(&SamplerDescriptor {
            mag_filter: FilterMode::Linear,
            min_filter: FilterMode::Linear,
            compare: Some(CompareFunction::LessEqual),
            ..Default::default()
        });
        let layout = device.create_bind_group_layout(&BindGroupLayoutDescriptor {
            label: Some("Sun shadow map"),
            entries: &[
                BindGroupLayoutEntry {
                    binding: 0,
                    visibility: ShaderStages::FRAGMENT,
                    ty: BindingType::Texture {
                        sample_type: TextureSampleType::Depth,
                        view_dimension: TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
                BindGroupLayoutEntry {
                    binding: 1,
                    visibility: ShaderStages::FRAGMENT,
                    ty: BindingType::Sampler(SamplerBindingType::Comparison),
                    count: None,
                },
            ],
        });
        let binding = device.create_bind_group(&BindGroupDescriptor {
            label: Some("Sun shadow"),
            layout: &layout,
            entries: &[
                BindGroupEntry {
                    binding: 0,
                    resource: BindingResource::TextureView(&view),
                },
                BindGroupEntry {
                    binding: 1,
                    resource: BindingResource::Sampler(&sampler),
                },
            ],
        });
        let pipeline_layout = device.create_pipeline_layout(&PipelineLayoutDescriptor {
            label: Some("Depth pass"),
            bind_group_layouts: &[Some(camera)],
            immediate_size: 0,
        });
        let pipeline = device.create_render_pipeline(&RenderPipelineDescriptor {
            label: Some("Shadow casters"),
            layout: Some(&pipeline_layout),
            vertex: VertexState {
                module: shader,
                entry_point: Some("shadow_vertex"),
                compilation_options: Default::default(),
                buffers,
            },
            depth_stencil: Some(DepthStencilState {
                format: TextureFormat::Depth24Plus,
                depth_write_enabled: Some(true),
                depth_compare: Some(CompareFunction::Less),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            fragment: None,
            primitive: PrimitiveState {
                cull_mode: Some(Face::Front),
                ..Default::default()
            },
            multisample: Default::default(),
            multiview_mask: None,
            cache: None,
        });
        Self {
            view,
            binding,
            layout,
            pipeline,
        }
    }

    pub fn draw(&self, encoder: &mut CommandEncoder, frame: &Frame, graphics: &Graphics) {
        let Some(stage) = &graphics.stage else { return };
        let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
            label: Some("Directional shadows"),
            depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                view: &self.view,
                depth_ops: Some(Operations {
                    load: LoadOp::Clear(1.),
                    store: StoreOp::Store,
                }),
                stencil_ops: None,
            }),
            ..Default::default()
        });
        pass.set_pipeline(&self.pipeline);
        pass.set_bind_group(0, &graphics.binding, &[]);
        if !stage.scene.0.casters.is_empty() {
            pass.set_vertex_buffer(0, stage.buffer.slice(..));
            pass.set_vertex_buffer(1, stage.offsets.slice(..));
            for range in &stage.scene.0.casters {
                frame.motion.draw(&mut pass, range.clone());
            }
        }
        if let (Some(parts), Some(uploaded)) = (&frame.runtime, &graphics.runtime) {
            parts.shadows(&mut pass, uploaded);
        }
        pass.set_vertex_buffer(0, graphics.avatar.slice(..));
        pass.set_vertex_buffer(1, graphics.zero_offset.slice(..));
        frame.draw_avatars(&mut pass);
    }
}
