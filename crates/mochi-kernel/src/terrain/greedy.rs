// 2D greedy voxel terrain face merging.

use super::{height_at, palette_color, scale_rgb, MeshWriter, BOTTOM_SHADE, SIDE_SHADE};

pub(super) fn emit_greedy_faces(
    heights: &[u8],
    materials: &[u8],
    palette: &[f32],
    palette_len: usize,
    width: usize,
    depth: usize,
    cell_size: f32,
    voxel_height: f32,
    w: &mut MeshWriter,
) {
    let half_w = -(width as f32 * cell_size) * 0.5;
    let half_d = -(depth as f32 * cell_size) * 0.5;
    let cells = width * depth;
    let mut visited = vec![0u8; cells];

    // 1. Greedy top faces: merge maximal rectangles sharing (height, material).
    for z in 0..depth {
        for x in 0..width {
            let idx = z * width + x;
            let h = heights[idx];
            if h == 0 || visited[idx] != 0 {
                continue;
            }
            let mat = materials[idx];
            let mut x1 = x + 1;
            while x1 < width {
                let n = z * width + x1;
                if visited[n] != 0 || heights[n] != h || materials[n] != mat {
                    break;
                }
                x1 += 1;
            }
            let mut z1 = z + 1;
            'grow_top: while z1 < depth {
                let row = z1 * width;
                for px in x..x1 {
                    let n = row + px;
                    if visited[n] != 0 || heights[n] != h || materials[n] != mat {
                        break 'grow_top;
                    }
                }
                z1 += 1;
            }
            for rz in z..z1 {
                let row = rz * width;
                for rx in x..x1 {
                    visited[row + rx] = 1;
                }
            }
            let wx0 = half_w + x as f32 * cell_size;
            let wx1 = half_w + x1 as f32 * cell_size;
            let wz0 = half_d + z as f32 * cell_size;
            let wz1 = half_d + z1 as f32 * cell_size;
            let y = h as f32 * voxel_height;
            let top = palette_color(palette, palette_len, mat);
            w.push_quad([wx0, y, wz0], [wx0, y, wz1], [wx1, y, wz1], [wx1, y, wz0], [0.0, 1.0, 0.0], top);
        }
    }

    // 2. Greedy bottom faces: merge maximal non-zero rectangles sharing material.
    visited.fill(0);
    for z in 0..depth {
        for x in 0..width {
            let idx = z * width + x;
            if heights[idx] == 0 || visited[idx] != 0 {
                continue;
            }
            let mat = materials[idx];
            let mut x1 = x + 1;
            while x1 < width {
                let n = z * width + x1;
                if visited[n] != 0 || heights[n] == 0 || materials[n] != mat {
                    break;
                }
                x1 += 1;
            }
            let mut z1 = z + 1;
            'grow_bot: while z1 < depth {
                let row = z1 * width;
                for px in x..x1 {
                    let n = row + px;
                    if visited[n] != 0 || heights[n] == 0 || materials[n] != mat {
                        break 'grow_bot;
                    }
                }
                z1 += 1;
            }
            for rz in z..z1 {
                let row = rz * width;
                for rx in x..x1 {
                    visited[row + rx] = 1;
                }
            }
            let wx0 = half_w + x as f32 * cell_size;
            let wx1 = half_w + x1 as f32 * cell_size;
            let wz0 = half_d + z as f32 * cell_size;
            let wz1 = half_d + z1 as f32 * cell_size;
            let bottom = scale_rgb(palette_color(palette, palette_len, mat), BOTTOM_SHADE);
            w.push_quad([wx0, 0.0, wz1], [wx0, 0.0, wz0], [wx1, 0.0, wz0], [wx1, 0.0, wz1], [0.0, -1.0, 0.0], bottom);
        }
    }

    // 3. Greedy East (+X) and West (-X) vertical walls along Z.
    for x in 0..width {
        let xi = x as isize;
        let wx0 = half_w + x as f32 * cell_size;
        let wx1 = wx0 + cell_size;
        for &(dx, nx, wall_x) in &[(1isize, 1.0f32, wx1), (-1isize, -1.0f32, wx0)] {
            let mut z = 0usize;
            while z < depth {
                let idx = z * width + x;
                let h = heights[idx];
                let nb = height_at(heights, width, depth, xi + dx, z as isize);
                if h <= nb {
                    z += 1;
                    continue;
                }
                let mat = materials[idx];
                let mut z1 = z + 1;
                while z1 < depth {
                    let n_idx = z1 * width + x;
                    let nh = heights[n_idx];
                    let nnb = height_at(heights, width, depth, xi + dx, z1 as isize);
                    if nh != h || nnb != nb || materials[n_idx] != mat {
                        break;
                    }
                    z1 += 1;
                }
                let wz0 = half_d + z as f32 * cell_size;
                let wz1 = half_d + z1 as f32 * cell_size;
                let y_lo = nb as f32 * voxel_height;
                let y_hi = h as f32 * voxel_height;
                let side = scale_rgb(palette_color(palette, palette_len, mat), SIDE_SHADE);
                if dx > 0 {
                    w.push_quad([wall_x, y_lo, wz0], [wall_x, y_hi, wz0], [wall_x, y_hi, wz1], [wall_x, y_lo, wz1], [nx, 0.0, 0.0], side);
                } else {
                    w.push_quad([wall_x, y_lo, wz1], [wall_x, y_hi, wz1], [wall_x, y_hi, wz0], [wall_x, y_lo, wz0], [nx, 0.0, 0.0], side);
                }
                z = z1;
            }
        }
    }

    // 4. Greedy South (+Z) and North (-Z) vertical walls along X.
    for z in 0..depth {
        let zi = z as isize;
        let wz0 = half_d + z as f32 * cell_size;
        let wz1 = wz0 + cell_size;
        for &(dz, nz, wall_z) in &[(1isize, 1.0f32, wz1), (-1isize, -1.0f32, wz0)] {
            let mut x = 0usize;
            while x < width {
                let idx = z * width + x;
                let h = heights[idx];
                let nb = height_at(heights, width, depth, x as isize, zi + dz);
                if h <= nb {
                    x += 1;
                    continue;
                }
                let mat = materials[idx];
                let mut x1 = x + 1;
                while x1 < width {
                    let n_idx = z * width + x1;
                    let nh = heights[n_idx];
                    let nnb = height_at(heights, width, depth, x1 as isize, zi + dz);
                    if nh != h || nnb != nb || materials[n_idx] != mat {
                        break;
                    }
                    x1 += 1;
                }
                let wx0 = half_w + x as f32 * cell_size;
                let wx1 = half_w + x1 as f32 * cell_size;
                let y_lo = nb as f32 * voxel_height;
                let y_hi = h as f32 * voxel_height;
                let side = scale_rgb(palette_color(palette, palette_len, mat), SIDE_SHADE);
                if dz > 0 {
                    w.push_quad([wx1, y_lo, wall_z], [wx1, y_hi, wall_z], [wx0, y_hi, wall_z], [wx0, y_lo, wall_z], [0.0, 0.0, nz], side);
                } else {
                    w.push_quad([wx0, y_lo, wall_z], [wx0, y_hi, wall_z], [wx1, y_hi, wall_z], [wx1, y_lo, wall_z], [0.0, 0.0, nz], side);
                }
                x = x1;
            }
        }
    }
}
