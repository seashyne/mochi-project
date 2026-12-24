use super::Scene;
use crate::world::World;
use std::ops::Range;

#[derive(Default)]
pub(super) struct Motion {
    pub offsets: Vec<[[f32; 4]; 4]>,
    overrides: Vec<(Range<u32>, Option<u32>)>,
}

impl Motion {
    pub fn new(scene: &Scene, world: &World) -> Self {
        Self::for_parts(&scene.0.parts, world)
    }

    pub fn for_parts(parts: &[(usize, Range<u32>)], world: &World) -> Self {
        let mut motion = Self {
            offsets: vec![glam::Mat4::IDENTITY.to_cols_array_2d()],
            overrides: Vec::new(),
        };
        for (index, range) in parts {
            let block = &world.blocks[*index];
            let instance = if !block.visible {
                None
            } else if block.offset != glam::Vec3::ZERO || block.animated != block.transform {
                let index = motion.offsets.len() as u32;
                motion.offsets.push(block.render_delta().to_cols_array_2d());
                Some(index)
            } else {
                continue;
            };
            motion.overrides.push((range.clone(), instance));
        }
        motion
    }

    // Keep the static batches and split them only where a part has changed.
    // The same ranges drive the color and depth passes.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>, range: Range<u32>) {
        let first = self
            .overrides
            .partition_point(|(part, _)| part.end <= range.start);
        let mut cursor = range.start;
        for (part, instance) in &self.overrides[first..] {
            if part.start >= range.end {
                break;
            }
            if cursor < part.start {
                pass.draw(cursor..part.start, 0..1);
            }
            let end = part.end.min(range.end);
            if let Some(instance) = instance {
                pass.draw(cursor.max(part.start)..end, *instance..*instance + 1);
            }
            cursor = end;
        }
        if cursor < range.end {
            pass.draw(cursor..range.end, 0..1);
        }
    }
}
