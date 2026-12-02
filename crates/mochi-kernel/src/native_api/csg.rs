// Safe native CSG Boolean API over `crate::csg` for desktop Studio authoring.

pub use crate::csg::{csg_boolean_meshes, CsgMeshInput, CsgMeshOutput, CsgOp};

pub fn csg_boolean_safe(meshes: &[CsgMeshInput], op: CsgOp) -> Option<CsgMeshOutput> {
    if meshes.len() < 2 {
        return None;
    }
    csg_boolean_meshes(meshes, op)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unit_box_mesh(cx: f32, cy: f32, cz: f32, sx: f32, sy: f32, sz: f32) -> CsgMeshInput {
        let hx = sx * 0.5;
        let hy = sy * 0.5;
        let hz = sz * 0.5;
        let faces: [([f32; 3], [[f32; 3]; 4]); 6] = [
            ([1.0, 0.0, 0.0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]),
            ([-1.0, 0.0, 0.0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]),
            ([0.0, 1.0, 0.0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]),
            ([0.0, -1.0, 0.0], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]),
            ([0.0, 0.0, 1.0], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]),
            ([0.0, 0.0, -1.0], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]),
        ];
        let mut positions = Vec::with_capacity(36 * 3);
        let mut normals = Vec::with_capacity(36 * 3);
        for (n, q) in faces {
            for idx in [0usize, 1, 2, 0, 2, 3] {
                positions.extend_from_slice(&[cx + q[idx][0], cy + q[idx][1], cz + q[idx][2]]);
                normals.extend_from_slice(&n);
            }
        }
        CsgMeshInput { positions, normals }
    }

    #[test]
    fn rust_csg_union_computes_exact_combined_bounds() {
        let a = unit_box_mesh(0.0, 1.0, 0.0, 2.0, 2.0, 2.0);
        let b = unit_box_mesh(1.0, 1.0, 0.0, 2.0, 2.0, 2.0);
        let out = csg_boolean_safe(&[a, b], CsgOp::Union).expect("union output");
        assert!((out.scale[0] - 3.0).abs() < 1e-3);
        assert!((out.center[0] - 0.5).abs() < 1e-3);
        assert!(out.positions.len() >= 36 * 3);
        assert_eq!(out.positions.len(), out.normals.len());
    }

    #[test]
    fn rust_csg_subtract_carves_doorway_out_of_wall() {
        let wall = unit_box_mesh(0.0, 2.0, 0.0, 6.0, 4.0, 1.0);
        let door = unit_box_mesh(0.0, 1.5, 0.0, 2.0, 3.0, 2.0);
        let out = csg_boolean_safe(&[wall, door], CsgOp::Subtract).expect("subtract output");
        assert!((out.scale[0] - 6.0).abs() < 1e-3);
        assert!((out.scale[1] - 4.0).abs() < 1e-3);
        assert!(out.positions.len() >= 48 * 3);
    }

    #[test]
    fn rust_csg_complete_cut_returns_none() {
        let small = unit_box_mesh(0.0, 0.0, 0.0, 1.0, 1.0, 1.0);
        let huge = unit_box_mesh(0.0, 0.0, 0.0, 5.0, 5.0, 5.0);
        assert!(csg_boolean_safe(&[small, huge], CsgOp::Subtract).is_none());
    }

    fn uv_sphere_mesh(cx: f32, cy: f32, cz: f32, r: f32, segs: usize, rings: usize) -> CsgMeshInput {
        let mut positions = Vec::new();
        let mut normals = Vec::new();
        let pt = |i: usize, j: usize| -> [f32; 3] {
            let phi = (i as f32 / rings as f32) * core::f32::consts::PI;
            let theta = (j as f32 / segs as f32) * core::f32::consts::TAU;
            [phi.sin() * theta.cos(), phi.cos(), phi.sin() * theta.sin()]
        };
        for i in 0..rings {
            for j in 0..segs {
                let p00 = pt(i, j);
                let p10 = pt(i + 1, j);
                let p11 = pt(i + 1, j + 1);
                let p01 = pt(i, j + 1);
                for tri in [[p00, p10, p11], [p00, p11, p01]] {
                    for n in tri {
                        positions.extend_from_slice(&[cx + n[0] * r, cy + n[1] * r, cz + n[2] * r]);
                        normals.extend_from_slice(&n);
                    }
                }
            }
        }
        CsgMeshInput { positions, normals }
    }

    #[test]
    fn rust_csg_wall_minus_sphere_benchmark() {
        let wall = unit_box_mesh(0.0, 2.0, 0.0, 6.0, 4.0, 1.0);
        let sphere = uv_sphere_mesh(0.0, 2.0, 0.0, 1.0, 12, 8);
        let start = std::time::Instant::now();
        let iters = 10;
        let mut last_tris = 0;
        for _ in 0..iters {
            let out = csg_boolean_safe(&[wall.clone(), sphere.clone()], CsgOp::Subtract).expect("carved");
            last_tris = out.positions.len() / 9;
        }
        let avg_ms = start.elapsed().as_secs_f64() * 1000.0 / iters as f64;
        println!("[CSG-RUST] wall minus sphere subtract: {avg_ms:.3}ms ({last_tris} tris)");
        assert!(last_tris >= 100);
    }
}
