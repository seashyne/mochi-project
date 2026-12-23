//! Surface nets on packed 32-cell columns. Each quad belongs to the solid
//! column so ray and contact queries can walk exactly the same triangles.
pub struct Volume<'a> {
    pub columns: &'a [u32],
    pub materials: &'a [u8],
    pub colors: &'a [f32],
    pub width: usize,
    pub depth: usize,
    pub cell: f32,
    pub rise: f32,
    pub mode: u32,
}

const FACES: [[usize; 4]; 6] = [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
];

impl Volume<'_> {
    fn bits(&self, x: i32, z: i32) -> u32 {
        if x < 0 || z < 0 || x >= self.width as i32 || z >= self.depth as i32 {
            return 0;
        }
        self.columns[z as usize * self.width + x as usize]
    }

    fn exposed(&self, i: usize) -> [u32; 6] {
        let x = (i % self.width) as i32;
        let z = (i / self.width) as i32;
        let m = self.columns[i];
        [
            self.bits(x - 1, z),
            self.bits(x + 1, z),
            m << 1,
            m >> 1,
            self.bits(x, z - 1),
            self.bits(x, z + 1),
        ]
        .map(|n| m & !n)
    }

    // Average the edge crossings of the eight incident samples. At stream
    // boundaries keep the perimeter vertical so adjacent LOD skirts touch.
    fn corner(&self, x: usize, y: usize, z: usize) -> [f32; 6] {
        let mut filled = [0i32; 8];
        for k in [0, 1, 4, 5] {
            let bits = self.bits((x + (k & 1)) as i32 - 1, (z + (k >> 2)) as i32 - 1) as u64;
            filled[k] = (((bits << 1) >> y) & 1) as i32;
            filled[k + 2] = ((bits >> y) & 1) as i32;
        }
        let mut sum = [0i32; 3];
        let mut normal = [0i32; 3];
        let mut n = 0;
        for k in 0..8 {
            for a in 0..3 {
                if k & (1 << a) != 0 {
                    continue;
                }
                let delta = filled[k] - filled[k | (1 << a)];
                if delta == 0 {
                    continue;
                }
                normal[a] += delta;
                n += 1;
                for b in 0..3 {
                    if b != a {
                        sum[b] += if k & (1 << b) == 0 { -1 } else { 1 };
                    }
                }
            }
        }
        let border = x == 0 || z == 0 || x == self.width || z == self.depth;
        let s = if self.mode & 2 != 0 && border {
            0.0
        } else {
            0.5 / n.max(1) as f32
        };
        let v = [
            normal[0] as f32 / self.cell,
            normal[1] as f32 / self.rise,
            normal[2] as f32 / self.cell,
        ];
        let len = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
            .sqrt()
            .max(0.00001);
        [
            (x as f32 - self.width as f32 * 0.5 + sum[0] as f32 * s) * self.cell,
            (y as f32 + sum[1] as f32 * s) * self.rise,
            (z as f32 - self.depth as f32 * 0.5 + sum[2] as f32 * s) * self.cell,
            v[0] / len,
            v[1] / len,
            v[2] / len,
        ]
    }

    /// Header contains offsets in floats, followed by interleaved position,
    /// outward normal and linear color. An undersized buffer returns the size.
    pub fn emit(&self, out: &mut [f32]) -> usize {
        let count = self.columns.len();
        if self.width == 0
            || self.width > 64
            || self.depth == 0
            || self.depth > 64
            || count != self.width * self.depth
            || self.materials.len() != count
            || self.colors.len() != 33
            || !(0.25..=16.).contains(&self.cell)
            || !(0.25..=16.).contains(&self.rise)
        {
            return 0;
        }
        let mut offset = count + 1;
        if out.len() < offset {
            return 0;
        }
        for i in 0..count {
            out[i] = ((offset - count - 1) / 54) as f32;
            for field in self.exposed(i) {
                offset += field.count_ones() as usize * 54;
            }
        }
        out[count] = ((offset - count - 1) / 54) as f32;
        if out.len() < offset {
            return offset;
        }
        let (_starts, body) = out[..offset].split_at_mut(count + 1);
        #[cfg(feature = "parallel")]
        if count >= 512 {
            self.emit_parallel(0, _starts, body);
            return offset;
        }
        self.emit_slice(0, count, body);
        offset
    }

    #[cfg(feature = "parallel")]
    fn emit_parallel(&self, base: usize, starts: &[f32], out: &mut [f32]) {
        if starts.len() <= self.width * 8 + 1 {
            self.emit_slice(base, starts.len() - 1, out);
            return;
        }
        let split = ((starts.len() - 1) / 2 / self.width).max(1) * self.width;
        let (a, b) = out.split_at_mut((starts[split] - starts[0]) as usize * 54);
        rayon::join(
            || self.emit_parallel(base, &starts[..=split], a),
            || self.emit_parallel(base + split, &starts[split..], b),
        );
    }

    fn emit_slice(&self, start: usize, size: usize, out: &mut [f32]) {
        let stride = self.width + 1;
        let rows = size / self.width + 1;
        let mut cache = vec![0u32; stride * rows * 33];
        let mut cursor = 0;
        for i in start..start + size {
            let x = i % self.width;
            let z = i / self.width;
            let color = self.materials[i].min(10) as usize * 3;
            for (face, mut mask) in self.exposed(i).into_iter().enumerate() {
                let keys = FACES[face];
                while mask != 0 {
                    let y = mask.trailing_zeros() as usize;
                    mask &= mask - 1;
                    for k in [keys[0], keys[1], keys[2], keys[0], keys[2], keys[3]] {
                        let (cx, cy, cz) = (x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2));
                        let key = ((cz - start / self.width) * stride + cx) * 33 + cy;
                        let cached = cache[key];
                        if cached != 0 {
                            let from = cached as usize - 1;
                            out.copy_within(from..from + 6, cursor);
                        } else {
                            let value = if self.mode & 1 == 0 {
                                [
                                    (cx as f32 - self.width as f32 * 0.5) * self.cell,
                                    cy as f32 * self.rise,
                                    (cz as f32 - self.depth as f32 * 0.5) * self.cell,
                                    0.,
                                    0.,
                                    0.,
                                ]
                            } else {
                                self.corner(cx, cy, cz)
                            };
                            out[cursor..cursor + 6].copy_from_slice(&value);
                            if value[3..].iter().any(|v| *v != 0.) {
                                cache[key] = (cursor + 1) as u32;
                            } else {
                                out[cursor + 3 + face / 2] = if face % 2 == 0 { -1. } else { 1. };
                            }
                        }
                        out[cursor + 6..cursor + 9].copy_from_slice(&self.colors[color..color + 3]);
                        cursor += 9;
                    }
                }
            }
        }
    }
}

#[test]
fn isolated_layers_have_closed_surfaces() {
    let m = Volume {
        width: 1,
        depth: 1,
        columns: &[0b10101],
        materials: &[0],
        cell: 2.,
        rise: 1.,
        colors: &[1.; 33],
        mode: 1,
    };
    let mut buffer = vec![0.; 2 + 18 * 54];
    assert_eq!(m.emit(&mut buffer), buffer.len());
    assert_eq!(buffer[1], 18.);
    assert!(buffer.iter().all(|v| v.is_finite()));
}
