use super::{parts, Batch, Motion, Vertex};
use crate::world::World;
use std::{ops::Range, sync::Arc};
use wgpu::{util::DeviceExt, Buffer, Device, Queue, RenderPass};

#[derive(Default)]
pub(super) struct Cache {
    current: Option<(u64, Arc<Mesh>)>,
}

#[derive(Default)]
pub(super) struct Mesh {
    vertices: Vec<Vertex>,
    parts: Vec<(usize, Range<u32>)>,
    casters: Vec<Range<u32>>,
    batches: Vec<Batch>,
}

pub(super) struct RuntimeParts {
    mesh: Arc<Mesh>,
    motion: Motion,
}

pub(super) struct Uploaded {
    mesh: Arc<Mesh>,
    vertices: Buffer,
    offsets: Buffer,
}

impl Cache {
    pub fn frame(&mut self, world: &World) -> Option<RuntimeParts> {
        if self
            .current
            .as_ref()
            .is_none_or(|(version, _)| *version != world.runtime_revision)
        {
            let mut mesh = Mesh::default();
            for (index, block) in world.blocks.iter().enumerate().skip(world.runtime_from) {
                if block.id.is_empty() || block.opacity <= 0. {
                    continue;
                }
                let start = mesh.vertices.len();
                parts::append(&mut mesh.vertices, block);
                let end = mesh.vertices.len();
                let span = start as u32..end as u32;
                mesh.parts.push((index, span.clone()));
                Batch::push(&mut mesh.batches, start..end, 0, block.opacity < 1.);
                if block.cast_shadow {
                    mesh.casters.push(span);
                }
            }
            self.current = Some((world.runtime_revision, Arc::new(mesh)));
        }
        let (_, mesh) = self.current.as_ref()?;
        (!mesh.vertices.is_empty()).then(|| RuntimeParts {
            mesh: mesh.clone(),
            motion: Motion::for_parts(&mesh.parts, world),
        })
    }
}

impl RuntimeParts {
    pub fn prepare(&self, current: &mut Option<Uploaded>, device: &Device, queue: &Queue) {
        if current
            .as_ref()
            .is_none_or(|old| !Arc::ptr_eq(&old.mesh, &self.mesh))
        {
            *current = Some(Uploaded {
                mesh: self.mesh.clone(),
                vertices: device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("Spawned part geometry"),
                    contents: bytemuck::cast_slice(&self.mesh.vertices),
                    usage: wgpu::BufferUsages::VERTEX,
                }),
                offsets: device.create_buffer(&wgpu::BufferDescriptor {
                    label: Some("Spawned part transforms"),
                    size: ((self.mesh.parts.len() + 1) * 64) as u64,
                    usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                    mapped_at_creation: false,
                }),
            });
        }
        queue.write_buffer(
            &current.as_ref().unwrap().offsets,
            0,
            bytemuck::cast_slice(&self.motion.offsets),
        );
    }

    pub fn draw(&self, pass: &mut RenderPass<'_>, data: &Uploaded, transparent: bool) {
        self.bind(pass, data);
        for batch in self
            .mesh
            .batches
            .iter()
            .filter(|batch| batch.transparent == transparent)
        {
            self.motion
                .draw(pass, batch.range.start as u32..batch.range.end as u32);
        }
    }

    pub fn shadows(&self, pass: &mut RenderPass<'_>, data: &Uploaded) {
        self.bind(pass, data);
        for range in &self.mesh.casters {
            self.motion.draw(pass, range.clone());
        }
    }

    fn bind(&self, pass: &mut RenderPass<'_>, data: &Uploaded) {
        pass.set_vertex_buffer(0, data.vertices.slice(..));
        pass.set_vertex_buffer(1, data.offsets.slice(..));
    }
}
