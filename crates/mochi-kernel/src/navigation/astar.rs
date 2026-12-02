// Generation-stamped 8-way Grid A* pathfinder with octile heuristic and cache-packed node state.
// Reuses persistent scratch buffers so large grids incur zero per-query allocation.

#[cfg(not(target_arch = "wasm32"))]
use std::cell::RefCell;
#[cfg(target_arch = "wasm32")]
use std::cell::UnsafeCell;

const SQRT2: f32 = std::f32::consts::SQRT_2;

#[derive(Clone, Copy)]
struct NodeState {
    seen_stamp: u32,
    closed_stamp: u32,
    g_score: f32,
    came_from: i32,
}

impl NodeState {
    const EMPTY: Self = Self {
        seen_stamp: 0,
        closed_stamp: 0,
        g_score: f32::INFINITY,
        came_from: -1,
    };
}

struct AstarScratch {
    stamp: u32,
    nodes: Vec<NodeState>,
    heap: Vec<(f32, u32)>,
    rev_path: Vec<u32>,
}

impl AstarScratch {
    const fn new() -> Self {
        Self {
            stamp: 0,
            nodes: Vec::new(),
            heap: Vec::new(),
            rev_path: Vec::new(),
        }
    }

    fn prepare(&mut self, total: usize) -> u32 {
        if self.nodes.len() < total {
            self.nodes.resize(total, NodeState::EMPTY);
        }
        self.stamp = self.stamp.wrapping_add(1);
        if self.stamp == 0 {
            self.nodes.fill(NodeState::EMPTY);
            self.stamp = 1;
        }
        self.heap.clear();
        self.rev_path.clear();
        self.stamp
    }

    fn heap_push(&mut self, f: f32, node: u32) {
        let mut child = self.heap.len();
        self.heap.push((f, node));
        let ptr = self.heap.as_mut_ptr();
        unsafe {
            while child > 0 {
                let parent = (child - 1) >> 1;
                if (*ptr.add(parent)).0 <= (*ptr.add(child)).0 {
                    break;
                }
                std::ptr::swap(ptr.add(parent), ptr.add(child));
                child = parent;
            }
        }
    }

    fn heap_pop(&mut self) -> Option<u32> {
        let len = self.heap.len();
        if len == 0 {
            return None;
        }
        let ptr = self.heap.as_mut_ptr();
        unsafe {
            let top = (*ptr).1;
            let new_len = len - 1;
            let last = *ptr.add(new_len);
            self.heap.set_len(new_len);
            if new_len > 0 {
                *ptr = last;
                let mut parent = 0usize;
                loop {
                    let left = (parent << 1) + 1;
                    if left >= new_len {
                        break;
                    }
                    let right = left + 1;
                    let smallest = if right < new_len && (*ptr.add(right)).0 < (*ptr.add(left)).0 {
                        right
                    } else {
                        left
                    };
                    if (*ptr.add(parent)).0 <= (*ptr.add(smallest)).0 {
                        break;
                    }
                    std::ptr::swap(ptr.add(parent), ptr.add(smallest));
                    parent = smallest;
                }
            }
            Some(top)
        }
    }
}

#[cfg(target_arch = "wasm32")]
struct WasmScratch(UnsafeCell<AstarScratch>);
#[cfg(target_arch = "wasm32")]
unsafe impl Sync for WasmScratch {}
#[cfg(target_arch = "wasm32")]
static SCRATCH: WasmScratch = WasmScratch(UnsafeCell::new(AstarScratch::new()));

#[cfg(not(target_arch = "wasm32"))]
thread_local! {
    static SCRATCH: RefCell<AstarScratch> = const { RefCell::new(AstarScratch::new()) };
}

fn with_scratch<R>(f: impl FnOnce(&mut AstarScratch) -> R) -> R {
    #[cfg(target_arch = "wasm32")]
    unsafe {
        f(&mut *SCRATCH.0.get())
    }
    #[cfg(not(target_arch = "wasm32"))]
    SCRATCH.with(|cell| f(&mut cell.borrow_mut()))
}

#[inline(always)]
fn octile(ax: i32, ay: i32, bx: i32, by: i32) -> f32 {
    let dx = (ax - bx).abs() as f32;
    let dy = (ay - by).abs() as f32;
    let min_d = if dx < dy { dx } else { dy };
    dx + dy + (SQRT2 - 2.0) * min_d
}

const STEPS: [(i32, i32, f32); 8] = [
    (1, 0, 1.0),
    (-1, 0, 1.0),
    (0, 1, 1.0),
    (0, -1, 1.0),
    (1, 1, SQRT2),
    (1, -1, SQRT2),
    (-1, 1, SQRT2),
    (-1, -1, SQRT2),
];

/// Runs A* on a NavGrid blocked bitmap (`0` = walkable, non-zero = blocked).
/// Writes `[x0, y0, x1, y1, ...]` into `out_xy` and returns waypoint count (`0` if unreachable).
#[allow(clippy::too_many_arguments)]
pub fn astar_find_path(
    blocked_ptr: *const u8,
    width: usize,
    height: usize,
    start_x: i32,
    start_y: i32,
    goal_x: i32,
    goal_y: i32,
    allow_diagonal: u32,
    prevent_corner_cutting: u32,
    max_iterations: u32,
    out_xy: *mut u32,
    max_points: usize,
) -> u32 {
    if blocked_ptr.is_null() || out_xy.is_null() || width == 0 || height == 0 || max_points == 0 {
        return 0;
    }
    let w = width as i32;
    let h = height as i32;
    if start_x < 0 || start_y < 0 || start_x >= w || start_y >= h {
        return 0;
    }
    if goal_x < 0 || goal_y < 0 || goal_x >= w || goal_y >= h {
        return 0;
    }

    let total = width * height;
    let start_idx = (start_y as usize) * width + (start_x as usize);
    let goal_idx = (goal_y as usize) * width + (goal_x as usize);
    unsafe {
        if *blocked_ptr.add(start_idx) != 0 || *blocked_ptr.add(goal_idx) != 0 {
            return 0;
        }
        if start_idx == goal_idx {
            *out_xy = start_x as u32;
            *out_xy.add(1) = start_y as u32;
            return 1;
        }
    }

    let step_count = if allow_diagonal != 0 { 8 } else { 4 };
    let no_corner = prevent_corner_cutting != 0;
    let limit = if max_iterations > 0 {
        max_iterations
    } else {
        (total as u32).saturating_mul(4)
    };

    with_scratch(|sc| {
        let stamp = sc.prepare(total);
        let nodes = sc.nodes.as_mut_ptr();

        unsafe {
            *nodes.add(start_idx) = NodeState {
                seen_stamp: stamp,
                closed_stamp: 0,
                g_score: 0.0,
                came_from: -1,
            };
        }
        sc.heap_push(octile(start_x, start_y, goal_x, goal_y), start_idx as u32);

        let mut iterations = 0u32;
        let mut found = false;

        while let Some(current_u32) = sc.heap_pop() {
            iterations += 1;
            if iterations > limit {
                return 0;
            }
            let current = current_u32 as usize;
            let cur_node = unsafe { *nodes.add(current) };
            if cur_node.closed_stamp == stamp {
                continue;
            }
            if current == goal_idx {
                found = true;
                break;
            }
            unsafe { (*nodes.add(current)).closed_stamp = stamp; }

            let cx = (current % width) as i32;
            let cy = (current / width) as i32;
            let base_g = cur_node.g_score;

            for step_i in 0..step_count {
                let (dx, dy, cost) = STEPS[step_i];
                let nx = cx + dx;
                let ny = cy + dy;
                if nx < 0 || ny < 0 || nx >= w || ny >= h {
                    continue;
                }
                let n_idx = (ny as usize) * width + (nx as usize);
                unsafe {
                    if *blocked_ptr.add(n_idx) != 0 {
                        continue;
                    }
                    let neighbor = *nodes.add(n_idx);
                    if neighbor.closed_stamp == stamp {
                        continue;
                    }
                    if dx != 0 && dy != 0 && no_corner {
                        let adj_a = (cy as usize) * width + (nx as usize);
                        let adj_b = (ny as usize) * width + (cx as usize);
                        if *blocked_ptr.add(adj_a) != 0 || *blocked_ptr.add(adj_b) != 0 {
                            continue;
                        }
                    }
                    let tentative = base_g + cost;
                    if neighbor.seen_stamp != stamp || tentative < neighbor.g_score {
                        *nodes.add(n_idx) = NodeState {
                            seen_stamp: stamp,
                            closed_stamp: neighbor.closed_stamp,
                            g_score: tentative,
                            came_from: current as i32,
                        };
                        sc.heap_push(tentative + octile(nx, ny, goal_x, goal_y), n_idx as u32);
                    }
                }
            }
        }

        if !found {
            return 0;
        }

        let mut node = goal_idx as i32;
        while node != -1 {
            sc.rev_path.push(node as u32);
            node = unsafe { (*nodes.add(node as usize)).came_from };
        }
        let count = sc.rev_path.len();
        if count > max_points {
            return 0;
        }
        unsafe {
            let mut i = 0usize;
            for &cell_idx in sc.rev_path.iter().rev() {
                let idx = cell_idx as usize;
                *out_xy.add(i * 2) = (idx % width) as u32;
                *out_xy.add(i * 2 + 1) = (idx / width) as u32;
                i += 1;
            }
        }
        count as u32
    })
}
