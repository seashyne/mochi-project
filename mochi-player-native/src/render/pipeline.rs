use super::{avatar, shadow, Camera, Graphics, RenderState, Vertex};
use wgpu::util::DeviceExt;

pub(super) fn texture_group(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    layout: &wgpu::BindGroupLayout,
    pixels: &image::RgbaImage,
    sky: bool,
) -> wgpu::BindGroup {
    let texture = device.create_texture_with_data(
        queue,
        &wgpu::TextureDescriptor {
            label: Some("Studio image"),
            size: wgpu::Extent3d {
                width: pixels.width(),
                height: pixels.height(),
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8UnormSrgb,
            usage: wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        },
        wgpu::util::TextureDataOrder::LayerMajor,
        pixels.as_raw(),
    );
    let view = texture.create_view(&Default::default());
    let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
        address_mode_u: wgpu::AddressMode::Repeat,
        address_mode_v: if sky {
            wgpu::AddressMode::ClampToEdge
        } else {
            wgpu::AddressMode::Repeat
        },
        mag_filter: wgpu::FilterMode::Linear,
        min_filter: wgpu::FilterMode::Linear,
        ..Default::default()
    });
    device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("Studio surface"),
        layout,
        entries: &[
            wgpu::BindGroupEntry {
                binding: 0,
                resource: wgpu::BindingResource::TextureView(&view),
            },
            wgpu::BindGroupEntry {
                binding: 1,
                resource: wgpu::BindingResource::Sampler(&sampler),
            },
        ],
    })
}

pub fn setup(state: &RenderState) {
    let device = &state.device;
    let camera = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("Player camera"),
        size: size_of::<Camera>() as u64,
        usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });
    let avatar = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("Explorer and wardrobe"),
        contents: avatar::vertices(),
        usage: wgpu::BufferUsages::VERTEX,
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
        source: wgpu::ShaderSource::Wgsl(include_str!("../scene.wgsl").into()),
    });
    let textures = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("Studio surface layout"),
        entries: &[
            wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Texture {
                    sample_type: wgpu::TextureSampleType::Float { filterable: true },
                    view_dimension: wgpu::TextureViewDimension::D2,
                    multisampled: false,
                },
                count: None,
            },
            wgpu::BindGroupLayoutEntry {
                binding: 1,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                count: None,
            },
        ],
    });
    let white = texture_group(
        device,
        &state.queue,
        &textures,
        &image::RgbaImage::from_pixel(1, 1, image::Rgba([255; 4])),
        false,
    );
    let attributes = wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x3, 3=>Float32x2,4=>Float32x3,5=>Float32x2];
    let zero_offset = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("Avatar translation"),
        contents: bytemuck::cast_slice(&[glam::Mat4::IDENTITY.to_cols_array_2d(); 17]),
        usage: wgpu::BufferUsages::VERTEX,
    });
    let instance = wgpu::vertex_attr_array![6 => Float32x4,7=>Float32x4,8=>Float32x4,9=>Float32x4];
    let buffers = [
        Some(wgpu::VertexBufferLayout {
            array_stride: size_of::<Vertex>() as u64,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &attributes,
        }),
        Some(wgpu::VertexBufferLayout {
            array_stride: 64,
            step_mode: wgpu::VertexStepMode::Instance,
            attributes: &instance,
        }),
    ];
    let shadows = shadow::Shadows::new(device, &layout, &shader, &buffers);
    let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some("Player scene layout"),
        bind_group_layouts: &[Some(&layout), Some(&textures), Some(&shadows.layout)],
        immediate_size: 0,
    });
    let make = |sky: bool, alpha: bool| {
        device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some(if sky { "Studio sky" } else { "Player scene" }),
            layout: Some(&pipeline_layout),
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some(if sky { "sky_vertex" } else { "vertex" }),
                compilation_options: Default::default(),
                buffers: if sky { &[] } else { &buffers },
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some(if sky { "sky_fragment" } else { "fragment" }),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format: state.target_format,
                    blend: alpha.then_some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: Default::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth24Plus,
                depth_write_enabled: Some(!sky && !alpha),
                depth_compare: Some(if sky {
                    wgpu::CompareFunction::LessEqual
                } else {
                    wgpu::CompareFunction::Less
                }),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: Default::default(),
            multiview_mask: None,
            cache: None,
        })
    };
    let pipeline = make(false, false);
    let sky = make(true, false);
    let transparent = make(false, true);
    state.renderer.write().callback_resources.insert(Graphics {
        shadows,
        pipeline,
        sky,
        transparent,
        textures,
        white,
        binding,
        camera,
        avatar,
        zero_offset,
        stage: None,
        runtime: None,
    });
}
