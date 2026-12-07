// Persistent integer-key flat Spatial Hash broadphase and batched multi-shape raycast.
// Separates static and dynamic grids so static scenery is indexed once and per-substep
// updates only touch moving dynamic bodies (zero strings, zero per-cell Vec allocations).

use std::cell::UnsafeCell;

mod grid;
mod pairs;
mod raycast;
mod shapes;

use grid::SpatialWorld;

pub use pairs::bp_pairs;
pub use raycast::bp_raycast_batch;

pub(super) const EMPTY_HEAD: u32 = u32::MAX;

pub(super) const FLAG_DYNAMIC: u8 = 1 << 0;
pub(super) const FLAG_TRIGGER: u8 = 1 << 1;
pub(super) const FLAG_CAN_QUERY: u8 = 1 << 2;

pub(super) const FILTER_INCLUDE_TRIGGERS: u32 = 1 << 0;
pub(super) const FILTER_RESPECT_CAN_QUERY: u32 = 1 << 1;
pub(super) const FILTER_HAS_EXCLUDE: u32 = 1 << 2;
pub(super) const FILTER_HAS_INCLUDE: u32 = 1 << 3;

pub(super) const SHAPE_AABB: u8 = 0;
pub(super) const SHAPE_SPHERE: u8 = 1;
pub(super) const SHAPE_OBB: u8 = 2;
pub(super) const SHAPE_CYLINDER: u8 = 3;

struct WorldRegistry {
    worlds: Vec<Option<SpatialWorld>>,
}

struct SyncRegistry(UnsafeCell<WorldRegistry>);
unsafe impl Sync for SyncRegistry {}

static REGISTRY: SyncRegistry = SyncRegistry(UnsafeCell::new(WorldRegistry {
    worlds: Vec::new(),
}));

fn get_world_mut(handle: u32) -> Option<&'static mut SpatialWorld> {
    if handle == 0 {
        return None;
    }
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        reg.worlds.get_mut((handle - 1) as usize).and_then(|slot| slot.as_mut())
    }
}

/// Create a persistent spatial hash world and return its 1-based handle.
pub fn bp_create(cell_size: f32) -> u32 {
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        for (idx, slot) in reg.worlds.iter_mut().enumerate() {
            if slot.is_none() {
                *slot = Some(SpatialWorld::new(cell_size));
                return (idx + 1) as u32;
            }
        }
        reg.worlds.push(Some(SpatialWorld::new(cell_size)));
        reg.worlds.len() as u32
    }
}

/// Destroy a persistent spatial hash world and release its backing memory.
pub fn bp_destroy(handle: u32) {
    if handle == 0 {
        return;
    }
    unsafe {
        let reg = &mut *REGISTRY.0.get();
        if let Some(slot) = reg.worlds.get_mut((handle - 1) as usize) {
            *slot = None;
        }
    }
}

/// Bulk-upload all body AABBs, flags, and optional shape descriptors into the world.
pub fn bp_sync_all(
    handle: u32,
    aabbs: *const f32,
    flags: *const u8,
    shapes: *const f32,
    count: usize,
) -> u32 {
    let Some(world) = get_world_mut(handle) else {
        return 0;
    };
    world.count = count;
    world.aabbs.resize(count * 6, 0.0);
    world.flags.resize(count, 0);
    world.shapes.resize(count * 16, 0.0);
    world.is_large.resize(count, 0);
    world.seen_stamp.resize(count, 0);
    world.dynamic_indices.clear();

    if count > 0 && !aabbs.is_null() && !flags.is_null() {
        unsafe {
            world.aabbs.copy_from_slice(std::slice::from_raw_parts(aabbs, count * 6));
            world.flags.copy_from_slice(std::slice::from_raw_parts(flags, count));
            if !shapes.is_null() {
                world.shapes.copy_from_slice(std::slice::from_raw_parts(shapes, count * 16));
            }
        }
        for i in 0..count {
            if (world.flags[i] & FLAG_DYNAMIC) != 0 {
                world.dynamic_indices.push(i as u32);
            }
        }
    }

    world.static_dirty = true;
    world.dyn_dirty = true;
    1
}

/// Incrementally update only the bodies whose transforms/flags changed since last step.
pub fn bp_update_dirty(
    handle: u32,
    indices: *const u32,
    aabbs: *const f32,
    flags: *const u8,
    shapes: *const f32,
    dirty_count: usize,
) {
    let Some(world) = get_world_mut(handle) else {
        return;
    };
    if dirty_count == 0 || indices.is_null() || aabbs.is_null() || flags.is_null() {
        return;
    }

    let idxs = unsafe { std::slice::from_raw_parts(indices, dirty_count) };
    let in_aabbs = unsafe { std::slice::from_raw_parts(aabbs, dirty_count * 6) };
    let in_flags = unsafe { std::slice::from_raw_parts(flags, dirty_count) };
    let in_shapes = if shapes.is_null() {
        &[][..]
    } else {
        unsafe { std::slice::from_raw_parts(shapes, dirty_count * 16) }
    };

    let mut dyn_membership_changed = false;

    for d in 0..dirty_count {
        let i = idxs[d] as usize;
        if i >= world.count {
            continue;
        }
        let prev_dyn = (world.flags[i] & FLAG_DYNAMIC) != 0;
        let next_dyn = (in_flags[d] & FLAG_DYNAMIC) != 0;

        let dst_aabb = i * 6;
        let src_aabb = d * 6;
        world.aabbs[dst_aabb..dst_aabb + 6].copy_from_slice(&in_aabbs[src_aabb..src_aabb + 6]);
        world.flags[i] = in_flags[d];

        if !in_shapes.is_empty() {
            let dst_s = i * 16;
            let src_s = d * 16;
            world.shapes[dst_s..dst_s + 16].copy_from_slice(&in_shapes[src_s..src_s + 16]);
        }

        if prev_dyn != next_dyn {
            dyn_membership_changed = true;
            world.static_dirty = true;
            world.dyn_dirty = true;
        } else if next_dyn {
            world.dyn_dirty = true;
        } else {
            world.static_dirty = true;
        }
    }

    if dyn_membership_changed {
        world.dynamic_indices.clear();
        for i in 0..world.count {
            if (world.flags[i] & FLAG_DYNAMIC) != 0 {
                world.dynamic_indices.push(i as u32);
            }
        }
    }
}
