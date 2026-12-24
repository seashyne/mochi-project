// Use the same Rust surface nets as Studio. No terrain work on the frame loop.
use super::{parts, Vertex};
use crate::world::{terrain::Grid, Block};
use glam::Vec3;
use mochi_kernel::terrain::Volume;

fn srgb(v: f32) -> f32 {
    if v <= 0.0031308 {
        v * 12.92
    } else {
        1.055 * v.powf(1. / 2.4) - 0.055
    }
}

// Return the boundary between solid terrain and translucent water.
pub(super) fn append(
    out: &mut Vec<Vertex>,
    grid: &Grid,
    block: &Block,
    limit: usize,
) -> Option<usize> {
    let start = out.len();
    let volume = Volume {
        columns: &grid.columns,
        materials: &grid.materials,
        colors: grid.palette.as_flattened(),
        width: grid.width,
        depth: grid.depth,
        cell: grid.cell,
        rise: grid.rise,
        mode: u32::from(grid.smooth),
    };
    let header = grid.columns.len() + 1;
    let mut raw = vec![0.; header];
    let size = volume.emit(&mut raw);
    if size < header || (size - header) / 9 > limit.checked_sub(start)? {
        return None;
    }
    raw.resize(size, 0.);
    volume.emit(&mut raw);
    for v in raw[header..].as_chunks::<9>().0 {
        let shade = if !grid.classic || v[4] > 0. {
            1.
        } else if v[4] < 0. {
            0.48
        } else {
            0.72
        };
        out.push(Vertex {
            position: [v[0], v[1], v[2]],
            normal: [v[3], v[4], v[5]],
            color: [v[6], v[7], v[8]].map(|c| srgb(c * shade)),
            pbr: [0.92, 0.02, 1.],
            surface: [block.opacity, 0.],
            ..Vertex::white()
        });
    }
    drop(raw);
    let solid_end = out.len();
    if grid.opacity > 0. {
        for (i, span) in grid.water.iter().enumerate() {
            let Some((floor, top)) = *span else { continue };
            let x = i % grid.width;
            let z = i / grid.width;
            let a = Vec3::new(
                (x as f32 - grid.width as f32 * 0.5) * grid.cell,
                top,
                (z as f32 - grid.depth as f32 * 0.5) * grid.cell,
            );
            let b = a + Vec3::Z * grid.cell;
            let c = b + Vec3::X * grid.cell;
            let d = a + Vec3::X * grid.cell;
            let mut quad = |points: [Vec3; 4], normal: Vec3| {
                if out.len() + 6 > limit {
                    return None;
                }
                let surface = normal == Vec3::Y;
                let depth = (top - floor).max(if surface { 0.5 } else { 1.5 });
                let color = Vec3::new(0.31, 0.82, 0.91)
                    .lerp(Vec3::new(0.08, 0.31, 0.65), (depth / 6.).min(1.))
                    * Vec3::from_array(grid.tint)
                    * if surface { 1. } else { 0.85 };
                let vertex = Vertex {
                    color: color.to_array().map(srgb),
                    normal: normal.to_array(),
                    surface: [grid.opacity * block.opacity, 0.],
                    // A negative environment weight marks a moving water top. The
                    // vertex shader restores its magnitude after displacing it.
                    pbr: [grid.roughness, 0.18, if surface { -1. } else { 1. }],
                    uv: grid.waves,
                    ..Vertex::white()
                };
                out.extend([0, 1, 2, 0, 2, 3].map(|j| Vertex {
                    position: points[j].to_array(),
                    ..vertex
                }));
                Some(())
            };
            quad([a, b, c, d], Vec3::Y)?;
            if top > floor + 0.05 {
                for (edge, p, q, n) in [
                    (x == 0, b, a, Vec3::NEG_X),
                    (x + 1 == grid.width, d, c, Vec3::X),
                    (z == 0, a, d, Vec3::NEG_Z),
                    (z + 1 == grid.depth, c, b, Vec3::Z),
                ] {
                    if edge {
                        quad([p.with_y(floor), p, q, q.with_y(floor)], n)?;
                    }
                }
            }
        }
    }
    parts::transform(&mut out[start..], block.transform);
    Some(solid_end)
}
