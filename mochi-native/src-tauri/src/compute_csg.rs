// Off-thread Tauri v2 IPC command for Rust CSG Boolean (Union / Subtract) via `mochi-kernel`.
// Runs heavy solid-modeling BSP trees on Tokio's blocking worker pool so Studio stays at 60 FPS.

use mochi_kernel::native_api::{csg_boolean_safe, CsgMeshInput, CsgOp};
use serde::{Deserialize, Serialize};

const MAX_CSG_MESHES: usize = 32;
const MAX_CSG_FLOATS: usize = 1_500_000;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsgMeshDto {
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsgBooleanRequest {
    pub op: String,
    pub meshes: Vec<CsgMeshDto>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CsgBooleanResponse {
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
    pub center: [f32; 3],
    pub scale: [f32; 3],
}

#[tauri::command]
pub async fn mochi_csg_boolean(
    req: CsgBooleanRequest,
) -> Result<Option<CsgBooleanResponse>, String> {
    if req.meshes.len() < 2 || req.meshes.len() > MAX_CSG_MESHES {
        return Err(format!("CSG requires 2..={MAX_CSG_MESHES} meshes"));
    }
    let total_floats: usize = req.meshes.iter().map(|m| m.positions.len()).sum();
    if total_floats > MAX_CSG_FLOATS {
        return Err(format!("CSG geometry exceeds float cap ({MAX_CSG_FLOATS})"));
    }
    let op = match req.op.as_str() {
        "union" => CsgOp::Union,
        "subtract" => CsgOp::Subtract,
        other => return Err(format!("Unsupported CSG op: {other}")),
    };

    tokio::task::spawn_blocking(move || {
        let inputs: Vec<CsgMeshInput> = req
            .meshes
            .into_iter()
            .map(|m| CsgMeshInput {
                positions: m.positions,
                normals: m.normals,
            })
            .collect();
        csg_boolean_safe(&inputs, op).map(|out| CsgBooleanResponse {
            positions: out.positions,
            normals: out.normals,
            center: out.center,
            scale: out.scale,
        })
    })
    .await
    .map_err(|e| format!("CSG worker failed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn box_dto(cx: f32, cy: f32, cz: f32, sx: f32, sy: f32, sz: f32) -> CsgMeshDto {
        let (hx, hy, hz) = (sx * 0.5, sy * 0.5, sz * 0.5);
        let faces: [([f32; 3], [[f32; 3]; 4]); 6] = [
            ([1.0, 0.0, 0.0], [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]]),
            ([-1.0, 0.0, 0.0], [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]]),
            ([0.0, 1.0, 0.0], [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]]),
            ([0.0, -1.0, 0.0], [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]]),
            ([0.0, 0.0, 1.0], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]),
            ([0.0, 0.0, -1.0], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]),
        ];
        let mut positions = Vec::with_capacity(108);
        let mut normals = Vec::with_capacity(108);
        for (n, q) in faces {
            for idx in [0usize, 1, 2, 0, 2, 3] {
                positions.extend_from_slice(&[cx + q[idx][0], cy + q[idx][1], cz + q[idx][2]]);
                normals.extend_from_slice(&n);
            }
        }
        CsgMeshDto { positions, normals }
    }

    #[test]
    fn native_csg_command_roundtrip() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let res = mochi_csg_boolean(CsgBooleanRequest {
                op: "union".to_string(),
                meshes: vec![box_dto(0.0, 1.0, 0.0, 2.0, 2.0, 2.0), box_dto(1.0, 1.0, 0.0, 2.0, 2.0, 2.0)],
            })
            .await
            .unwrap()
            .expect("union result");
            assert!((res.scale[0] - 3.0).abs() < 1e-3);
            assert!((res.center[0] - 0.5).abs() < 1e-3);
        });
    }
}
