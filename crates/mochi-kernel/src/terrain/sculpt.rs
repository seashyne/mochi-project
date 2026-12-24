// In-place radial terrain brush sculptor operating on flat u8 height/material/cave grids.
// Uses a zero-overhead persistent snapshot buffer on single-threaded WASM and thread-local
// storage on multi-threaded native builds.

#[cfg(not(target_arch = "wasm32"))]
use std::cell::RefCell;
#[cfg(target_arch = "wasm32")]
use std::cell::UnsafeCell;

const TERRAIN_MAX_HEIGHT: i32 = 32;
const MAT_ROCK: u8 = 1;
const MAT_WATER: u8 = 6;

const TOOL_RAISE: u32 = 0;
const TOOL_LOWER: u32 = 1;
const TOOL_SMOOTH: u32 = 2;
const TOOL_FLATTEN: u32 = 3;
const TOOL_PAINT: u32 = 4;
const TOOL_ERASE: u32 = 5;
const TOOL_CAVE: u32 = 6;
const TOOL_WATER: u32 = 7;

#[cfg(target_arch = "wasm32")]
struct WasmBuf(UnsafeCell<Vec<u8>>);
#[cfg(target_arch = "wasm32")]
unsafe impl Sync for WasmBuf {}
#[cfg(target_arch = "wasm32")]
static SNAPSHOT: WasmBuf = WasmBuf(UnsafeCell::new(Vec::new()));

#[cfg(not(target_arch = "wasm32"))]
thread_local! {
    static SNAPSHOT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn with_snapshot<R>(f: impl FnOnce(&mut Vec<u8>) -> R) -> R {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        f(&mut *SNAPSHOT.0.get())
    }
    #[cfg(not(target_arch = "wasm32"))]
    SNAPSHOT.with(|cell| f(&mut cell.borrow_mut()))
}

#[inline]
fn js_round(x: f32) -> i32 {
    (x + 0.5).floor() as i32
}

unsafe fn neighbourhood_avg(
    orig: *const u8,
    width: usize,
    depth: usize,
    x: usize,
    z: usize,
) -> f32 {
    let mut sum = 0u32;
    let mut count = 0u32;
    let z0 = z.saturating_sub(1);
    let z1 = (z + 1).min(depth - 1);
    let x0 = x.saturating_sub(1);
    let x1 = (x + 1).min(width - 1);
    for nz in z0..=z1 {
        let row = nz * width;
        for nx in x0..=x1 {
            sum += *orig.add(row + nx) as u32;
            count += 1;
        }
    }
    if count > 0 {
        sum as f32 / count as f32
    } else {
        *orig.add(z * width + x) as f32
    }
}

/// Applies one radial brush stamp in place and returns the count of touched cells.
#[allow(clippy::too_many_arguments)]
pub fn apply_terrain_brush(
    heights_ptr: *mut u8,
    materials_ptr: *mut u8,
    cave_floors_ptr: *mut u8,
    cave_ceilings_ptr: *mut u8,
    width: usize,
    depth: usize,
    centre_x: i32,
    centre_z: i32,
    tool: u32,
    radius_in: i32,
    strength_in: f32,
    material_index: u8,
    flatten_height: f32,
) -> u32 {
    if heights_ptr.is_null() || materials_ptr.is_null() || width == 0 || depth == 0 {
        return 0;
    }
    let total = width * depth;
    let has_caves = !cave_floors_ptr.is_null() && !cave_ceilings_ptr.is_null();
    // Low nibble is the legacy tool. Higher bits add optional authoring controls.
    let shape = (tool >> 4) & 3;
    let direction = (tool >> 6) & 3;
    let tint = tool & 256 != 0;
    let source = ((tool >> 9) & 15) as u8;
    let draw = tool & 8192 != 0;
    let opacity = if tool & 16384 != 0 {
        strength_in.clamp(0.0, 1.0)
    } else {
        1.0
    };
    let tool = tool & 15;
    let radius = radius_in.clamp(1, 32);
    let strength = strength_in.clamp(0.0, 8.0);
    let radius_sq = radius * radius;
    let radius_f = radius as f32;

    let z0 = (centre_z - radius).max(0) as usize;
    let z1 = (centre_z + radius).min(depth as i32 - 1);
    let x0 = (centre_x - radius).max(0) as usize;
    let x1 = (centre_x + radius).min(width as i32 - 1);
    if z1 < z0 as i32 || x1 < x0 as i32 {
        return 0;
    }

    with_snapshot(|orig| {
        orig.clear();
        orig.extend_from_slice(unsafe { std::slice::from_raw_parts(heights_ptr, total) });
        let orig_ptr = orig.as_ptr();

        let mut touched = 0u32;
        unsafe {
            for z in z0..=(z1 as usize) {
                let dz = z as i32 - centre_z;
                let row = z * width;
                for x in x0..=(x1 as usize) {
                    let dx = x as i32 - centre_x;
                    let dist_sq = dx * dx + dz * dz;
                    if shape != 1 && dist_sq > radius_sq {
                        continue;
                    }
                    let falloff = if shape != 0 {
                        1.0
                    } else if draw {
                        (1.0 - dist_sq as f32 / (radius_sq as f32)).sqrt()
                    } else {
                        1.0 - (dist_sq as f32).sqrt() / radius_f
                    };
                    let idx = row + x;
                    let current = *orig_ptr.add(idx) as i32;
                    let current_f = current as f32;
                    let mut next_h = *heights_ptr.add(idx) as i32;

                    match tool {
                        TOOL_RAISE => next_h = js_round(current_f + strength * falloff),
                        TOOL_LOWER => next_h = js_round(current_f - strength * falloff),
                        TOOL_ERASE => {
                            next_h = 0;
                            if has_caves {
                                *cave_floors_ptr.add(idx) = 0;
                                *cave_ceilings_ptr.add(idx) = 0;
                            }
                        }
                        TOOL_CAVE => {
                            let min_roof = current.max(5);
                            if next_h < min_roof {
                                next_h = min_roof;
                                *materials_ptr.add(idx) = MAT_ROCK;
                            }
                            let span = js_round(1.0 + strength).min(next_h - 2).max(2);
                            if has_caves {
                                *cave_floors_ptr.add(idx) = 1;
                                *cave_ceilings_ptr.add(idx) =
                                    (1 + span).min(next_h - 1).max(0) as u8;
                            }
                        }
                        TOOL_FLATTEN => {
                            if (direction == 1 && current_f > flatten_height)
                                || (direction == 2 && current_f < flatten_height)
                            {
                                continue;
                            }
                            next_h = js_round(
                                current_f + (flatten_height - current_f) * falloff * opacity,
                            );
                        }
                        TOOL_SMOOTH => {
                            let avg = neighbourhood_avg(orig_ptr, width, depth, x, z);
                            next_h = js_round(current_f + (avg - current_f) * falloff * opacity);
                        }
                        TOOL_PAINT => {
                            if source != 0 && *materials_ptr.add(idx) + 1 != source {
                                continue;
                            }
                            *materials_ptr.add(idx) = material_index;
                        }
                        TOOL_WATER => {
                            next_h = js_round(2.0 - falloff).min(current).max(1);
                            *materials_ptr.add(idx) = MAT_WATER;
                        }
                        _ => {}
                    }
                    touched += 1;
                    if tint && next_h > current {
                        *materials_ptr.add(idx) = material_index;
                    }
                    *heights_ptr.add(idx) = next_h.clamp(0, TERRAIN_MAX_HEIGHT) as u8;
                }
            }
        }
        touched
    })
}
