use super::*;

pub(super) struct Frame {
    pub scene: Option<Scene>,
    pub camera: Camera,
    pub avatar: Vec<Vec<Range<u32>>>,
    pub motion: Motion,
    pub runtime: Option<runtime_parts::RuntimeParts>,
    pub skinned: Vec<(usize, Vec<Vertex>)>,
}

impl CallbackTrait for Frame {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _: &ScreenDescriptor,
        encoder: &mut wgpu::CommandEncoder,
        resources: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        let Some(graphics) = resources.get_mut::<Graphics>() else {
            return Vec::new();
        };
        if let Some(current) = &self.scene {
            if graphics
                .stage
                .as_ref()
                .is_none_or(|loaded| !Arc::ptr_eq(&loaded.scene.0, &current.0))
            {
                let buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("Published scene"),
                    contents: bytemuck::cast_slice(&current.0.vertices),
                    usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                });
                let upload = |img, sky| texture_group(device, queue, &graphics.textures, img, sky);
                let images = current
                    .0
                    .images
                    .iter()
                    .map(|img| upload(img, false))
                    .collect();
                let panorama = current.0.panorama.as_ref().map(|img| upload(img, true));
                let offsets = device.create_buffer(&wgpu::BufferDescriptor {
                    label: Some("Part translations"),
                    size: ((current.0.parts.len() + 1) * 64) as u64,
                    usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                    mapped_at_creation: false,
                });
                graphics.stage = Some(Uploaded {
                    offsets,
                    scene: current.clone(),
                    buffer,
                    images,
                    panorama,
                });
            }
        } else {
            graphics.stage = None;
        }
        if let Some(parts) = &self.runtime {
            parts.prepare(&mut graphics.runtime, device, queue);
        } else {
            graphics.runtime = None;
        }
        if let Some(stage) = &graphics.stage {
            for (start, vertices) in &self.skinned {
                queue.write_buffer(
                    &stage.buffer,
                    (*start * size_of::<Vertex>()) as u64,
                    bytemuck::cast_slice(vertices),
                );
            }
            queue.write_buffer(
                &stage.offsets,
                0,
                bytemuck::cast_slice(&self.motion.offsets),
            );
        }
        queue.write_buffer(&graphics.camera, 0, bytemuck::bytes_of(&self.camera));

        graphics.shadows.draw(encoder, self, graphics);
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
        pass.set_bind_group(2, &graphics.shadows.binding, &[]);
        pass.set_bind_group(0, &graphics.binding, &[]);
        let stage = graphics.stage.as_ref().filter(|_| self.scene.is_some());
        let draw_parts = |pass: &mut wgpu::RenderPass<'static>, stage: &Uploaded, alpha: bool| {
            if stage.scene.0.vertices.is_empty() {
                return;
            }
            pass.set_vertex_buffer(0, stage.buffer.slice(..));
            pass.set_vertex_buffer(1, stage.offsets.slice(..));
            for batch in stage
                .scene
                .0
                .batches
                .iter()
                .filter(|b| b.transparent == alpha)
            {
                let image = if batch.image == 0 {
                    &graphics.white
                } else {
                    &stage.images[batch.image - 1]
                };
                pass.set_bind_group(1, image, &[]);
                self.motion
                    .draw(pass, batch.range.start as u32..batch.range.end as u32);
            }
        };
        if let Some(stage) = stage {
            draw_parts(pass, stage, false)
        }
        pass.set_bind_group(1, &graphics.white, &[]);
        if let (Some(parts), Some(uploaded)) = (&self.runtime, &graphics.runtime) {
            parts.draw(pass, uploaded, false);
        }
        pass.set_vertex_buffer(0, graphics.avatar.slice(..));
        pass.set_vertex_buffer(1, graphics.zero_offset.slice(..));
        self.draw_avatars(pass);
        if let Some(stage) = stage {
            pass.set_pipeline(&graphics.sky);
            pass.set_bind_group(1, stage.panorama.as_ref().unwrap_or(&graphics.white), &[]);
            pass.draw(0..3, 0..1);
            pass.set_pipeline(&graphics.transparent);
            draw_parts(pass, stage, true);
            if let (Some(parts), Some(uploaded)) = (&self.runtime, &graphics.runtime) {
                pass.set_bind_group(1, &graphics.white, &[]);
                parts.draw(pass, uploaded, true);
            }
        }
    }
}

impl Frame {
    pub(super) fn draw_avatars(&self, pass: &mut wgpu::RenderPass<'_>) {
        for (index, ranges) in self.avatar.iter().enumerate() {
            for range in ranges {
                pass.draw(range.clone(), index as u32..index as u32 + 1);
            }
        }
    }
}
