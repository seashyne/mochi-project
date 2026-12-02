// Vector, vertex, plane, and polygon splitting primitives for the pure-Rust CSG BSP engine.

pub const EPS: f32 = 1e-5;
pub const COPLANAR: u8 = 0;
pub const FRONT: u8 = 1;
pub const BACK: u8 = 2;
pub const SPANNING: u8 = 3;

#[derive(Clone, Copy)]
pub struct V3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

impl V3 {
    #[inline]
    pub fn new(x: f32, y: f32, z: f32) -> Self { Self { x, y, z } }
    #[inline]
    pub fn sub(self, o: Self) -> Self { Self::new(self.x - o.x, self.y - o.y, self.z - o.z) }
    #[inline]
    pub fn neg(self) -> Self { Self::new(-self.x, -self.y, -self.z) }
    #[inline]
    pub fn dot(self, o: Self) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    #[inline]
    pub fn cross(self, o: Self) -> Self {
        Self::new(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }
    #[inline]
    pub fn len_sq(self) -> f32 { self.dot(self) }
    #[inline]
    pub fn normalize(self) -> Self {
        let l = self.len_sq().sqrt();
        if l > 1e-8 {
            Self::new(self.x / l, self.y / l, self.z / l)
        } else {
            Self::new(0.0, 1.0, 0.0)
        }
    }
    #[inline]
    pub fn lerp(self, o: Self, t: f32) -> Self {
        Self::new(
            self.x + (o.x - self.x) * t,
            self.y + (o.y - self.y) * t,
            self.z + (o.z - self.z) * t,
        )
    }
}

#[derive(Clone, Copy)]
pub struct Vertex {
    pub pos: V3,
    pub normal: V3,
}

impl Vertex {
    #[inline]
    pub fn flip(&mut self) { self.normal = self.normal.neg(); }
    #[inline]
    pub fn interpolate(self, o: Self, t: f32) -> Self {
        Self {
            pos: self.pos.lerp(o.pos, t),
            normal: self.normal.lerp(o.normal, t).normalize(),
        }
    }
}

#[derive(Clone, Copy)]
pub struct Plane {
    pub normal: V3,
    pub w: f32,
}

impl Plane {
    pub fn from_points(a: V3, b: V3, c: V3) -> Option<Self> {
        let n = b.sub(a).cross(c.sub(a));
        if n.len_sq() < 1e-10 { return None; }
        let normal = n.normalize();
        Some(Self { normal, w: normal.dot(a) })
    }

    #[inline]
    pub fn flip(&mut self) {
        self.normal = self.normal.neg();
        self.w = -self.w;
    }

    pub fn split_polygon(
        &self,
        poly: Polygon,
        mut coplanar: Option<&mut Vec<Polygon>>,
        front: &mut Vec<Polygon>,
        back: &mut Vec<Polygon>,
    ) {
        let mut poly_type: u8 = 0;
        let mut types = Vec::with_capacity(poly.vertices.len());
        for v in &poly.vertices {
            let t = self.normal.dot(v.pos) - self.w;
            let ty = if t < -EPS { BACK } else if t > EPS { FRONT } else { COPLANAR };
            poly_type |= ty;
            types.push(ty);
        }
        match poly_type {
            COPLANAR => {
                if let Some(ref mut out) = coplanar {
                    out.push(poly);
                } else if self.normal.dot(poly.plane.normal) > 0.0 {
                    front.push(poly);
                } else {
                    back.push(poly);
                }
            }
            FRONT => front.push(poly),
            BACK => back.push(poly),
            _ => {
                let mut f = Vec::new();
                let mut b = Vec::new();
                let len = poly.vertices.len();
                for i in 0..len {
                    let j = (i + 1) % len;
                    let ti = types[i];
                    let tj = types[j];
                    let vi = poly.vertices[i];
                    let vj = poly.vertices[j];
                    if ti != BACK { f.push(vi); }
                    if ti != FRONT { b.push(vi); }
                    if (ti | tj) == SPANNING {
                        let denom = self.normal.dot(vj.pos.sub(vi.pos));
                        let t = if denom.abs() > 1e-10 {
                            ((self.w - self.normal.dot(vi.pos)) / denom).clamp(0.0, 1.0)
                        } else {
                            0.5
                        };
                        let v = vi.interpolate(vj, t);
                        f.push(v);
                        b.push(v);
                    }
                }
                if f.len() >= 3 { front.push(Polygon { vertices: f, plane: poly.plane }); }
                if b.len() >= 3 { back.push(Polygon { vertices: b, plane: poly.plane }); }
            }
        }
    }
}

#[derive(Clone)]
pub struct Polygon {
    pub vertices: Vec<Vertex>,
    pub plane: Plane,
}

impl Polygon {
    pub fn flip(&mut self) {
        self.vertices.reverse();
        for v in &mut self.vertices { v.flip(); }
        self.plane.flip();
    }
}
