// Continuous world-space procedural terrain chunk generator (3-octave fBM + 8 biomes).
// Produces bit-exact height & material grids matching terrainStreamingNoise.ts with zero GC.

const TERRAIN_MAX_HEIGHT: i32 = 32;

const MAT_GRASS: u8 = 0;
const MAT_ROCK: u8 = 1;
const MAT_SAND: u8 = 2;
const MAT_SNOW: u8 = 3;
const MAT_MUD: u8 = 4;
const MAT_DIRT: u8 = 7;
const MAT_BASALT: u8 = 10;

pub const BIOME_HILLS: u32 = 0;
pub const BIOME_FLAT: u32 = 1;
pub const BIOME_ISLAND: u32 = 2;
pub const BIOME_RIVER: u32 = 3;
pub const BIOME_LAKE: u32 = 4;
pub const BIOME_MOUNTAINS: u32 = 5;
pub const BIOME_DUNES: u32 = 6;
pub const BIOME_CAVERN: u32 = 7;

/// Matches JavaScript `Math.round(x)` (ties toward +infinity).
#[inline]
fn js_round(x: f64) -> i32 {
    (x + 0.5).floor() as i32
}

#[inline]
fn hash2d(ix: i32, iz: i32, seed: i32) -> f64 {
    let mut n = ix
        .wrapping_mul(374_761_393)
        .wrapping_add(iz.wrapping_mul(668_265_263))
        .wrapping_add(seed.wrapping_mul(1_442_695_041)) as u32;
    n ^= n >> 13;
    n = n.wrapping_mul(1_274_126_177);
    (n ^ (n >> 16)) as f64 / 4_294_967_295.0
}

fn smooth_noise2d(x: f64, z: f64, seed: i32) -> f64 {
    let ix = x.floor() as i32;
    let iz = z.floor() as i32;
    let fx = x - ix as f64;
    let fz = z - iz as f64;
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uz = fz * fz * (3.0 - 2.0 * fz);
    let a = hash2d(ix, iz, seed);
    let b = hash2d(ix + 1, iz, seed);
    let c = hash2d(ix, iz + 1, seed);
    let d = hash2d(ix + 1, iz + 1, seed);
    a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

fn fbm2d(x: f64, z: f64, seed: i32) -> f64 {
    smooth_noise2d(x * 0.06, z * 0.06, seed) * 0.6
        + smooth_noise2d(x * 0.14, z * 0.14, seed.wrapping_add(19)) * 0.28
        + smooth_noise2d(x * 0.3, z * 0.3, seed.wrapping_add(73)) * 0.12
}

pub fn evaluate_world_cell(
    wx: f64,
    wz: f64,
    biome: u32,
    seed: i32,
    water_level: f64,
) -> (u8, u8) {
    let n = fbm2d(wx, wz, seed);
    let detail = smooth_noise2d(wx * 0.22, wz * 0.22, seed.wrapping_add(307));

    let (h, mut mat) = match biome {
        BIOME_FLAT => (2, MAT_GRASS),
        BIOME_MOUNTAINS => {
            let h = js_round(2.0 + n * n * 20.0 + detail * 3.0);
            let m = if h >= 13 {
                MAT_SNOW
            } else if h >= 8 {
                MAT_ROCK
            } else {
                MAT_GRASS
            };
            (h, m)
        }
        BIOME_DUNES => {
            let ridge = (((wx * 0.14 + wz * 0.07) + n * 2.5) as f32).sin().abs() as f64;
            (js_round(2.0 + ridge * 6.0 + detail * 2.0), MAT_SAND)
        }
        BIOME_RIVER => {
            let river_center = ((wz * 0.08 + seed as f64 * 0.1) as f32).sin() as f64 * 8.0;
            let dist = (wx - river_center).abs();
            if dist < 3.5 {
                (1, MAT_SAND)
            } else if dist < 5.2 {
                (2, MAT_MUD)
            } else {
                (js_round(3.0 + n * 6.0), MAT_GRASS)
            }
        }
        BIOME_LAKE | BIOME_ISLAND => {
            let wave = smooth_noise2d(wx * 0.045, wz * 0.045, seed.wrapping_add(11));
            let basin = if biome == BIOME_ISLAND {
                1.0 - wave
            } else {
                wave
            };
            let h = if basin < 0.42 {
                1
            } else {
                js_round(2.0 + (basin - 0.35) * 14.0)
            };
            let m = if h <= 2 {
                MAT_SAND
            } else if h >= 9 {
                MAT_ROCK
            } else {
                MAT_GRASS
            };
            (h, m)
        }
        BIOME_CAVERN => {
            let h = js_round(4.0 + n * 10.0);
            let m = if h > 10 { MAT_BASALT } else { MAT_ROCK };
            (h, m)
        }
        BIOME_HILLS | _ => {
            let h = js_round(2.0 + n * 9.0 + detail * 2.0);
            let m = if h >= 9 {
                MAT_ROCK
            } else if h <= 2 {
                MAT_DIRT
            } else {
                MAT_GRASS
            };
            (h, m)
        }
    };

    let clamped = h.clamp(1, TERRAIN_MAX_HEIGHT) as u8;
    if water_level > 0.0 && (clamped as f64) <= water_level {
        mat = MAT_SAND;
    }
    (clamped, mat)
}

/// Fills flat `cells * cells` height & material buffers for a streamed open-world chunk.
/// Returns the number of cells generated (`cells * cells`).
pub fn generate_terrain_chunk(
    start_x: i32,
    start_z: i32,
    cells: usize,
    step: i32,
    biome: u32,
    seed: i32,
    water_level: f32,
    out_heights: *mut u8,
    out_materials: *mut u8,
) -> u32 {
    if cells == 0 || step <= 0 || out_heights.is_null() || out_materials.is_null() {
        return 0;
    }
    let total = cells * cells;
    let heights = unsafe { std::slice::from_raw_parts_mut(out_heights, total) };
    let materials = unsafe { std::slice::from_raw_parts_mut(out_materials, total) };
    let wl = water_level as f64;

    for lz in 0..cells {
        let wz = (start_z + (lz as i32) * step) as f64;
        let row = lz * cells;
        for lx in 0..cells {
            let wx = (start_x + (lx as i32) * step) as f64;
            let (h, m) = evaluate_world_cell(wx, wz, biome, seed, wl);
            heights[row + lx] = h;
            materials[row + lx] = m;
        }
    }
    total as u32
}
