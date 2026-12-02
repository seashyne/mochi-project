// Navigation grid bake and convex rectangle navmesh decomposition.

mod astar;
mod orca;
mod smooth;

pub use astar::astar_find_path;
pub use orca::{orca_solve, resolve_overlaps};
pub use smooth::smooth_nav_path;

/// Bakes a walkability bitmap plus 4-way connected walkable regions from box footprints.
pub fn bake_nav_grid(
    boxes: *const f32,
    box_count: usize,
    origin_x: f32,
    origin_z: f32,
    cell_size: f32,
    width: usize,
    height: usize,
    agent_radius: f32,
    walkable_out: *mut u8,
    region_out: *mut u32,
) -> u32 {
    if walkable_out.is_null() || region_out.is_null() || width == 0 || height == 0 {
        return 0;
    }
    if !(cell_size > 0.0) || !(agent_radius >= 0.0) {
        return 0;
    }

    let cells = width * height;
    let walkable = unsafe { std::slice::from_raw_parts_mut(walkable_out, cells) };
    let region = unsafe { std::slice::from_raw_parts_mut(region_out, cells) };

    walkable.fill(1);
    region.fill(0);

    if !boxes.is_null() && box_count > 0 {
        let boxes = unsafe { std::slice::from_raw_parts(boxes, box_count * 4) };
        for index in 0..box_count {
            let base = index * 4;
            let min_x = boxes[base] - agent_radius;
            let max_x = boxes[base + 1] + agent_radius;
            let min_z = boxes[base + 2] - agent_radius;
            let max_z = boxes[base + 3] + agent_radius;

            let first_x = ((min_x - origin_x) / cell_size).floor() as i64;
            let last_x = ((max_x - origin_x) / cell_size).ceil() as i64 - 1;
            let first_z = ((min_z - origin_z) / cell_size).floor() as i64;
            let last_z = ((max_z - origin_z) / cell_size).ceil() as i64 - 1;

            let x0 = first_x.max(0);
            let x1 = last_x.min(width as i64 - 1);
            let z0 = first_z.max(0);
            let z1 = last_z.min(height as i64 - 1);
            if x1 < x0 || z1 < z0 {
                continue;
            }

            for z in z0..=z1 {
                let row = (z as usize) * width;
                for x in x0..=x1 {
                    walkable[row + x as usize] = 0;
                }
            }
        }
    }

    let mut region_count: u32 = 0;
    let mut stack: Vec<(u32, u32)> = Vec::new();

    for start in 0..cells {
        if walkable[start] == 0 || region[start] != 0 {
            continue;
        }
        region_count += 1;
        stack.push(((start % width) as u32, (start / width) as u32));

        while let Some((seed_x, seed_z)) = stack.pop() {
            let seed_x = seed_x as usize;
            let seed_z = seed_z as usize;
            let row = seed_z * width;
            if walkable[row + seed_x] == 0 || region[row + seed_x] != 0 {
                continue;
            }

            let mut left = seed_x;
            while left > 0 && walkable[row + left - 1] == 1 && region[row + left - 1] == 0 {
                left -= 1;
            }
            let mut right = seed_x;
            while right + 1 < width
                && walkable[row + right + 1] == 1
                && region[row + right + 1] == 0
            {
                right += 1;
            }
            for x in left..=right {
                region[row + x] = region_count;
            }

            for delta in [-1i32, 1] {
                let neighbour_z = seed_z as i32 + delta;
                if neighbour_z < 0 || neighbour_z >= height as i32 {
                    continue;
                }
                let neighbour_row = neighbour_z as usize * width;
                let mut x = left;
                while x <= right {
                    if walkable[neighbour_row + x] == 1 && region[neighbour_row + x] == 0 {
                        let mut span_end = x;
                        while span_end + 1 <= right
                            && walkable[neighbour_row + span_end + 1] == 1
                            && region[neighbour_row + span_end + 1] == 0
                        {
                            span_end += 1;
                        }
                        stack.push((span_end as u32, neighbour_z as u32));
                        x = span_end + 1;
                    } else {
                        x += 1;
                    }
                }
            }
        }
    }

    region_count
}

/// Decomposes walkable cells into maximal axis-aligned rectangles.
pub fn decompose_navmesh(
    walkable: *const u8,
    width: usize,
    height: usize,
    rect_out: *mut u32,
    max_rects: usize,
) -> u32 {
    if walkable.is_null() || rect_out.is_null() || width == 0 || height == 0 || max_rects == 0 {
        return 0;
    }

    let cells = width * height;
    let walkable = unsafe { std::slice::from_raw_parts(walkable, cells) };
    let out = unsafe { std::slice::from_raw_parts_mut(rect_out, max_rects * 4) };
    let mut visited = vec![0u8; cells];
    let mut count: usize = 0;

    for y in 0..height {
        for x in 0..width {
            let index = y * width + x;
            if visited[index] == 1 || walkable[index] == 0 {
                continue;
            }

            let mut x1 = x;
            while x1 + 1 < width
                && visited[y * width + x1 + 1] == 0
                && walkable[y * width + x1 + 1] == 1
            {
                x1 += 1;
            }

            let mut y1 = y;
            'grow: while y1 + 1 < height {
                let row = (y1 + 1) * width;
                for probe in x..=x1 {
                    if visited[row + probe] == 1 || walkable[row + probe] == 0 {
                        break 'grow;
                    }
                }
                y1 += 1;
            }

            for row in y..=y1 {
                let start = row * width + x;
                let end = start + (x1 - x);
                for cell in start..=end {
                    visited[cell] = 1;
                }
            }

            if count >= max_rects {
                return 0;
            }
            let base = count * 4;
            out[base] = x as u32;
            out[base + 1] = y as u32;
            out[base + 2] = x1 as u32;
            out[base + 3] = y1 as u32;
            count += 1;
        }
    }

    count as u32
}
