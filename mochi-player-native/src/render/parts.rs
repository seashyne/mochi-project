// Local unit meshes follow studioPrimitiveMeshes.ts and partGeometries.ts.
use super::{cuboid, Vertex};
use crate::world::{Block, Shape};
use glam::{Mat3, Mat4, Vec3};
use std::f32::consts::{FRAC_PI_2, PI, TAU};

fn vertex(p: Vec3, n: Vec3) -> Vertex {
    Vertex {
        position: p.to_array(),
        normal: n.to_array(),
        ..Vertex::white()
    }
}

fn face(out: &mut Vec<Vertex>, a: Vec3, b: Vec3, c: Vec3) {
    let n = (b - a).cross(c - a).normalize_or_zero();
    out.extend([a, b, c].map(|p| vertex(p, n)));
}

fn circle(i: usize, count: usize) -> Vec3 {
    let (s, c) = (TAU * i as f32 / count as f32).sin_cos();
    Vec3::new(s, 0., c)
}

fn cylinder(out: &mut Vec<Vertex>, top: f32, bottom: f32, height: f32, sides: usize) {
    let h = Vec3::Y * (height * 0.5);
    let normal = |v: Vec3| (v + Vec3::Y * ((bottom - top) / height)).normalize();
    for i in 0..sides {
        let (a, b) = (circle(i, sides), circle(i + 1, sides));
        let (u, v, w, x) = (a * bottom - h, b * bottom - h, b * top + h, a * top + h);
        face(out, -h, v, u);
        if top > 0. {
            face(out, h, x, w)
        }
        let (n, m) = (normal(a), normal(b));
        out.extend([vertex(u, n), vertex(v, m), vertex(x, n)]);
        if top > 0. {
            out.extend([vertex(x, n), vertex(v, m), vertex(w, m)])
        }
    }
}

fn sphere(out: &mut Vec<Vertex>) {
    let point = |i, j| {
        let (s, c) = (PI * j as f32 / 24.).sin_cos();
        let n = circle(i, 32) * s + Vec3::Y * c;
        vertex(n * 0.5, n)
    };
    for j in 0..24 {
        for i in 0..32 {
            let (a, b, c, d) = (
                point(i, j),
                point(i + 1, j),
                point(i + 1, j + 1),
                point(i, j + 1),
            );
            if j != 0 {
                out.extend([a, d, b]);
            }
            if j != 23 {
                out.extend([b, d, c]);
            }
        }
    }
}

fn wedge(out: &mut Vec<Vertex>, corner: bool) {
    let a = Vec3::splat(-0.5);
    let (b, c, d) = (a + Vec3::X, a + Vec3::X + Vec3::Z, a + Vec3::Z);
    let (e, f) = (b + Vec3::Y, c + Vec3::Y);
    face(out, a, b, c);
    face(out, a, c, d);
    face(out, b, f, c);
    face(out, c, f, d);
    face(out, d, f, a);
    if corner {
        face(out, a, f, b)
    } else {
        face(out, a, e, b);
        face(out, b, e, f);
        face(out, a, f, e);
    }
}

fn truss(out: &mut Vec<Vertex>) {
    let mut bar = |p, s| {
        cuboid(
            out,
            Mat4::from_translation(p) * Mat4::from_scale(s),
            [1.; 3],
        )
    };
    let ends = [-0.43, 0.43];
    for x in ends {
        for z in ends {
            bar(Vec3::new(x, 0., z), Vec3::new(0.14, 1., 0.14))
        }
        for y in [-0.43, 0., 0.43] {
            bar(Vec3::new(0., y, x), Vec3::new(1., 0.14, 0.14));
            bar(Vec3::new(x, y, 0.), Vec3::new(0.14, 0.14, 1.));
        }
    }
}

pub(super) fn transform(vertices: &mut [Vertex], matrix: Mat4) {
    let normals = Mat3::from_mat4(matrix).inverse().transpose();
    for v in vertices {
        v.position = matrix.transform_point3(v.position.into()).to_array();
        v.normal = (normals * Vec3::from_array(v.normal))
            .normalize_or_zero()
            .to_array();
    }
}

pub(super) fn append(out: &mut Vec<Vertex>, block: &Block) {
    let start = out.len();
    let matrix = block.transform;
    let mut painted = None;
    match &block.shape {
        Shape::Box => cuboid(out, Mat4::IDENTITY, [1.; 3]),
        Shape::Sphere => sphere(out),
        Shape::Cylinder => cylinder(out, 0.5, 0.5, 1., 36),
        Shape::Spawn => cylinder(out, 0.5, 0.5, 1., 48),
        // studioSceneObjects applies the saved Euler rotation after mesh construction.
        Shape::Coin => cylinder(out, 0.5, 0.5, 0.2, 36),
        Shape::Ramp => wedge(out, false),
        Shape::CornerWedge => wedge(out, true),
        Shape::Truss => truss(out),
        Shape::JumpPad => {
            cylinder(out, 0.6, 0.7, 0.2, 32);
            let y = Vec3::Y * 0.11;
            let ring = out.len();
            for i in 0..32 {
                let (a, b) = (circle(i, 32), circle(i + 1, 32));
                face(out, a * 0.2 + y, a * 0.5 + y, b * 0.5 + y);
                face(out, a * 0.2 + y, b * 0.5 + y, b * 0.2 + y);
            }
            for v in &mut out[ring..] {
                v.surface[1] = 1.;
            }
        }
        Shape::Seat { vehicle } => {
            cuboid(out, Mat4::IDENTITY, [1.; 3]);
            cuboid(
                out,
                Mat4::from_translation(Vec3::new(0., 0.75, -0.4))
                    * Mat4::from_scale(Vec3::new(1., 0.75, 0.2)),
                [1.; 3],
            );
            if *vehicle {
                let mark = out.len();
                cylinder(out, 0., 0.18, 0.4, 8);
                transform(
                    &mut out[mark..],
                    Mat4::from_translation(Vec3::new(0., 0.65, 0.45))
                        * Mat4::from_rotation_x(FRAC_PI_2),
                );
                painted = Some(mark);
                for v in &mut out[mark..] {
                    v.color = [250. / 255., 204. / 255., 21. / 255.];
                    v.surface[1] = 1.;
                }
            }
        }
        Shape::Csg(mesh) => {
            let read = |v: &[f32]| Vec3::new(v[0], v[1], v[2]);
            if mesh.normals.len() == mesh.positions.len() {
                for (p, n) in mesh
                    .positions
                    .as_chunks::<3>()
                    .0
                    .iter()
                    .zip(mesh.normals.as_chunks::<3>().0)
                {
                    out.push(vertex(read(p), read(n)));
                }
            } else {
                for p in mesh.positions.as_chunks::<9>().0 {
                    face(out, read(p), read(&p[3..]), read(&p[6..]))
                }
            }
        }
        Shape::Terrain(_) | Shape::Model(_) => unreachable!("handled by scene loader"),
    }
    transform(&mut out[start..], matrix);
    let end = painted.unwrap_or(out.len());
    for v in &mut out[start..end] {
        v.color = block.color;
        v.pbr = block.surface.pbr;
        if v.surface[1] != 1. {
            v.surface[1] = block.surface.emission;
        }
    }
    for v in &mut out[start..] {
        v.surface[0] = block.opacity;
    }
}
