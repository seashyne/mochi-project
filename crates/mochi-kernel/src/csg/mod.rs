// Pure-Rust BSP-tree CSG Boolean engine (Union / Subtract) for Mochi Studio Parts.
// Shared inside `mochi-kernel` for multithreaded native desktop execution via Tokio
// `spawn_blocking` without consuming WASM bundle budget. Zero external crates.

mod geom;

use geom::{Plane, Polygon, Vertex, V3};

const MAX_BSP_DEPTH: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CsgOp {
    Union = 0,
    Subtract = 1,
}

#[derive(Debug, Clone)]
pub struct CsgMeshInput {
    /// Flat world-space triangle vertex positions (9 floats per triangle).
    pub positions: Vec<f32>,
    /// Flat world-space triangle vertex normals (same length as `positions`).
    pub normals: Vec<f32>,
}

#[derive(Debug, Clone)]
pub struct CsgMeshOutput {
    /// Normalized local-space positions in [-0.5, 0.5] relative to `center` and `scale`.
    pub positions: Vec<f32>,
    /// Unit normals matching `positions`.
    pub normals: Vec<f32>,
    /// World-space bounding box center.
    pub center: [f32; 3],
    /// World-space bounding box extents (clamped >= 0.05).
    pub scale: [f32; 3],
}

struct BspNode {
    plane: Option<Plane>,
    front: Option<Box<BspNode>>,
    back: Option<Box<BspNode>>,
    polygons: Vec<Polygon>,
}

impl BspNode {
    fn new(polygons: Vec<Polygon>) -> Self {
        let mut node = Self { plane: None, front: None, back: None, polygons: Vec::new() };
        if !polygons.is_empty() { node.build(polygons, 0); }
        node
    }

    fn invert(&mut self) {
        for p in &mut self.polygons { p.flip(); }
        if let Some(ref mut pl) = self.plane { pl.flip(); }
        if let Some(ref mut f) = self.front { f.invert(); }
        if let Some(ref mut b) = self.back { b.invert(); }
        core::mem::swap(&mut self.front, &mut self.back);
    }

    fn clip_polygons(&self, polygons: Vec<Polygon>) -> Vec<Polygon> {
        let Some(plane) = self.plane else { return polygons; };
        let mut front = Vec::new();
        let mut back = Vec::new();
        for p in polygons {
            plane.split_polygon(p, None, &mut front, &mut back);
        }
        let mut out = match self.front {
            Some(ref f) => f.clip_polygons(front),
            None => front,
        };
        if let Some(ref b) = self.back {
            out.extend(b.clip_polygons(back));
        }
        out
    }

    fn clip_to(&mut self, bsp: &BspNode) {
        let owned = core::mem::take(&mut self.polygons);
        self.polygons = bsp.clip_polygons(owned);
        if let Some(ref mut f) = self.front { f.clip_to(bsp); }
        if let Some(ref mut b) = self.back { b.clip_to(bsp); }
    }

    fn collect_polygons(&self, out: &mut Vec<Polygon>) {
        out.extend(self.polygons.iter().cloned());
        if let Some(ref f) = self.front { f.collect_polygons(out); }
        if let Some(ref b) = self.back { b.collect_polygons(out); }
    }

    fn build(&mut self, polygons: Vec<Polygon>, depth: usize) {
        if polygons.is_empty() { return; }
        if depth >= MAX_BSP_DEPTH {
            self.polygons.extend(polygons);
            return;
        }
        let plane = *self.plane.get_or_insert(polygons[0].plane);
        let mut front = Vec::new();
        let mut back = Vec::new();
        for p in polygons {
            plane.split_polygon(p, Some(&mut self.polygons), &mut front, &mut back);
        }
        if !front.is_empty() {
            let child = self.front.get_or_insert_with(|| {
                Box::new(Self { plane: None, front: None, back: None, polygons: Vec::new() })
            });
            child.build(front, depth + 1);
        }
        if !back.is_empty() {
            let child = self.back.get_or_insert_with(|| {
                Box::new(Self { plane: None, front: None, back: None, polygons: Vec::new() })
            });
            child.build(back, depth + 1);
        }
    }
}

fn input_to_polygons(input: &CsgMeshInput) -> Vec<Polygon> {
    let vert_count = input.positions.len() / 3;
    let has_norms = input.normals.len() >= vert_count * 3;
    let mut polys = Vec::with_capacity(vert_count / 3);
    let mut i = 0;
    while i + 2 < vert_count {
        let b0 = i * 3;
        let b1 = (i + 1) * 3;
        let b2 = (i + 2) * 3;
        let p0 = V3::new(input.positions[b0], input.positions[b0 + 1], input.positions[b0 + 2]);
        let p1 = V3::new(input.positions[b1], input.positions[b1 + 1], input.positions[b1 + 2]);
        let p2 = V3::new(input.positions[b2], input.positions[b2 + 1], input.positions[b2 + 2]);
        if let Some(plane) = Plane::from_points(p0, p1, p2) {
            let n0 = if has_norms { V3::new(input.normals[b0], input.normals[b0 + 1], input.normals[b0 + 2]).normalize() } else { plane.normal };
            let n1 = if has_norms { V3::new(input.normals[b1], input.normals[b1 + 1], input.normals[b1 + 2]).normalize() } else { plane.normal };
            let n2 = if has_norms { V3::new(input.normals[b2], input.normals[b2 + 1], input.normals[b2 + 2]).normalize() } else { plane.normal };
            polys.push(Polygon {
                vertices: vec![
                    Vertex { pos: p0, normal: n0 },
                    Vertex { pos: p1, normal: n1 },
                    Vertex { pos: p2, normal: n2 },
                ],
                plane,
            });
        }
        i += 3;
    }
    polys
}

fn bsp_union(a_polys: Vec<Polygon>, b_polys: Vec<Polygon>) -> Vec<Polygon> {
    let mut a = BspNode::new(a_polys);
    let mut b = BspNode::new(b_polys);
    a.clip_to(&b);
    b.clip_to(&a);
    b.invert();
    b.clip_to(&a);
    b.invert();
    let mut b_all = Vec::new();
    b.collect_polygons(&mut b_all);
    a.build(b_all, 0);
    let mut out = Vec::new();
    a.collect_polygons(&mut out);
    out
}

fn bsp_subtract(a_polys: Vec<Polygon>, b_polys: Vec<Polygon>) -> Vec<Polygon> {
    let mut a = BspNode::new(a_polys);
    let mut b = BspNode::new(b_polys);
    a.invert();
    a.clip_to(&b);
    b.clip_to(&a);
    b.invert();
    b.clip_to(&a);
    b.invert();
    let mut b_all = Vec::new();
    b.collect_polygons(&mut b_all);
    a.build(b_all, 0);
    a.invert();
    let mut out = Vec::new();
    a.collect_polygons(&mut out);
    out
}

pub fn csg_boolean_meshes(meshes: &[CsgMeshInput], op: CsgOp) -> Option<CsgMeshOutput> {
    if meshes.len() < 2 { return None; }
    let mut result = input_to_polygons(&meshes[0]);
    if result.is_empty() { return None; }

    for mesh in &meshes[1..] {
        let next = input_to_polygons(mesh);
        if next.is_empty() { continue; }
        result = match op {
            CsgOp::Union => bsp_union(result, next),
            CsgOp::Subtract => bsp_subtract(result, next),
        };
        if result.is_empty() { return None; }
    }

    let mut min_p = [f32::INFINITY; 3];
    let mut max_p = [f32::NEG_INFINITY; 3];
    for poly in &result {
        for v in &poly.vertices {
            min_p[0] = min_p[0].min(v.pos.x);
            min_p[1] = min_p[1].min(v.pos.y);
            min_p[2] = min_p[2].min(v.pos.z);
            max_p[0] = max_p[0].max(v.pos.x);
            max_p[1] = max_p[1].max(v.pos.y);
            max_p[2] = max_p[2].max(v.pos.z);
        }
    }
    let center = [
        (min_p[0] + max_p[0]) * 0.5,
        (min_p[1] + max_p[1]) * 0.5,
        (min_p[2] + max_p[2]) * 0.5,
    ];
    let scale = [
        (max_p[0] - min_p[0]).max(0.05),
        (max_p[1] - min_p[1]).max(0.05),
        (max_p[2] - min_p[2]).max(0.05),
    ];

    let mut positions = Vec::with_capacity(result.len() * 9);
    let mut normals = Vec::with_capacity(result.len() * 9);
    for poly in &result {
        if poly.vertices.len() < 3 { continue; }
        let v0 = poly.vertices[0];
        for k in 2..poly.vertices.len() {
            for v in [v0, poly.vertices[k - 1], poly.vertices[k]] {
                positions.push((v.pos.x - center[0]) / scale[0]);
                positions.push((v.pos.y - center[1]) / scale[1]);
                positions.push((v.pos.z - center[2]) / scale[2]);
                normals.push(v.normal.x);
                normals.push(v.normal.y);
                normals.push(v.normal.z);
            }
        }
    }
    if positions.len() < 9 { return None; }
    Some(CsgMeshOutput { positions, normals, center, scale })
}
