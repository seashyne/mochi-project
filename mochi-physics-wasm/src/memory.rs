// Memory allocation and safe 16-byte-aligned scratch bump arena for the WASM kernel.
//
// Chunks never move while live during a frame (preventing pointer invalidation
// when multiple `scratch_alloc` calls precede reads/writes). On `scratch_reset`,
// if overflow chunks were allocated, the arena coalesces once to the high-water
// mark so all subsequent frames run with zero allocations.

use std::alloc::{alloc, dealloc, Layout};
use std::cell::UnsafeCell;

const MIN_ALIGN: usize = 16;
const INITIAL_CHUNK_BYTES: usize = 256 * 1024;

/// Allocate an f32 buffer in WebAssembly linear memory for zero-copy data passing.
#[no_mangle]
pub extern "C" fn alloc_f32_buffer(count: usize) -> *mut f32 {
    if count == 0 {
        return std::ptr::null_mut();
    }
    let Ok(layout) = Layout::array::<f32>(count) else {
        return std::ptr::null_mut();
    };
    unsafe { alloc(layout) as *mut f32 }
}

/// Free an f32 buffer in WebAssembly linear memory.
#[no_mangle]
pub extern "C" fn free_f32_buffer(ptr: *mut f32, count: usize) {
    if !ptr.is_null() && count > 0 {
        if let Ok(layout) = Layout::array::<f32>(count) {
            unsafe { dealloc(ptr as *mut u8, layout) };
        }
    }
}

/// Allocate a byte buffer in WebAssembly linear memory.
#[no_mangle]
pub extern "C" fn alloc_u8_buffer(count: usize) -> *mut u8 {
    if count == 0 {
        return std::ptr::null_mut();
    }
    let Ok(layout) = Layout::array::<u8>(count) else {
        return std::ptr::null_mut();
    };
    unsafe { alloc(layout) }
}

/// Free a byte buffer in WebAssembly linear memory.
#[no_mangle]
pub extern "C" fn free_u8_buffer(ptr: *mut u8, count: usize) {
    if !ptr.is_null() && count > 0 {
        if let Ok(layout) = Layout::array::<u8>(count) {
            unsafe { dealloc(ptr, layout) };
        }
    }
}

struct Chunk {
    ptr: *mut u8,
    cap: usize,
    used: usize,
}

impl Chunk {
    fn new(min_cap: usize) -> Self {
        let cap = min_cap.next_power_of_two().max(INITIAL_CHUNK_BYTES);
        let Ok(layout) = Layout::from_size_align(cap, MIN_ALIGN) else {
            return Self { ptr: std::ptr::null_mut(), cap: 0, used: 0 };
        };
        let ptr = unsafe { alloc(layout) };
        Self { ptr, cap, used: 0 }
    }

    fn alloc_aligned(&mut self, bytes: usize, align: usize) -> Option<*mut u8> {
        if self.ptr.is_null() {
            return None;
        }
        let base = self.ptr as usize;
        let current = base + self.used;
        let aligned_addr = (current + (align - 1)) & !(align - 1);
        let offset = aligned_addr - base;
        let next_used = offset.checked_add(bytes)?;
        if next_used > self.cap {
            return None;
        }
        self.used = next_used;
        Some(unsafe { self.ptr.add(offset) })
    }
}

impl Drop for Chunk {
    fn drop(&mut self) {
        if !self.ptr.is_null() && self.cap > 0 {
            if let Ok(layout) = Layout::from_size_align(self.cap, MIN_ALIGN) {
                unsafe { dealloc(self.ptr, layout) };
            }
        }
    }
}

struct ScratchArena {
    chunks: Vec<Chunk>,
    total_used: usize,
}

struct SyncCell(UnsafeCell<ScratchArena>);
unsafe impl Sync for SyncCell {}

static SCRATCH: SyncCell = SyncCell(UnsafeCell::new(ScratchArena {
    chunks: Vec::new(),
    total_used: 0,
}));

/// Reset the scratch arena in O(1). If earlier calls spilled into overflow chunks,
/// coalesces them into a single aligned slab sized to the high-water mark.
#[no_mangle]
pub extern "C" fn scratch_reset() {
    unsafe {
        let arena = &mut *SCRATCH.0.get();
        if arena.chunks.len() > 1 {
            let needed = arena.total_used.next_power_of_two().max(INITIAL_CHUNK_BYTES);
            arena.chunks.clear();
            arena.chunks.push(Chunk::new(needed));
        } else if let Some(first) = arena.chunks.first_mut() {
            first.used = 0;
        }
        arena.total_used = 0;
    }
}

/// Allocate `bytes` aligned to `align` (power of two, up to 16) from the scratch arena.
/// Existing scratch pointers from the same cycle remain valid even if the arena spills
/// into a new chunk; JS callers must still refresh views over `memory.buffer` after
/// calling this in case WASM linear memory grew.
#[no_mangle]
pub extern "C" fn scratch_alloc(bytes: usize, align: usize) -> *mut u8 {
    if bytes == 0 {
        return std::ptr::null_mut();
    }
    let a = if align.is_power_of_two() && align <= MIN_ALIGN {
        align
    } else if align > MIN_ALIGN {
        MIN_ALIGN
    } else {
        4
    };

    unsafe {
        let arena = &mut *SCRATCH.0.get();
        if let Some(last) = arena.chunks.last_mut() {
            if let Some(ptr) = last.alloc_aligned(bytes, a) {
                arena.total_used += bytes + a;
                return ptr;
            }
        }
        let mut chunk = Chunk::new(bytes + a);
        let Some(ptr) = chunk.alloc_aligned(bytes, a) else {
            return std::ptr::null_mut();
        };
        arena.chunks.push(chunk);
        arena.total_used += bytes + a;
        ptr
    }
}
