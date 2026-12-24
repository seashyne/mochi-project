use mochi_kernel::native_api::Volume;

#[tauri::command]
pub async fn mochi_volume_mesh(
    columns: Vec<u32>,
    materials: Vec<u8>,
    colors: Vec<f32>,
    width: usize,
    depth: usize,
    cell: f32,
    rise: f32,
    mode: u32,
) -> Result<tauri::ipc::Response, String> {
    if columns.len() > 4096 || colors.iter().any(|c| !c.is_finite()) {
        return Err("Invalid terrain volume".into());
    }
    tokio::task::spawn_blocking(move || {
        let volume = Volume {
            columns: &columns,
            materials: &materials,
            colors: &colors,
            width,
            depth,
            cell,
            rise,
            mode,
        };
        let mut out = vec![0.; columns.len() + 1];
        let len = volume.emit(&mut out);
        if len == 0 || len > 24_000_000 {
            return Err("Invalid terrain data".to_owned());
        }
        out.resize(len, 0.);
        volume.emit(&mut out);
        Ok(tauri::ipc::Response::new(
            out.into_iter()
                .flat_map(f32::to_le_bytes)
                .collect::<Vec<_>>(),
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[test]
fn native_volume_rejects_mismatched_dimensions() {
    tauri::async_runtime::block_on(async {
        let mesh =
            |w| mochi_volume_mesh(vec![5; 1024], vec![0; 1024], vec![1.; 33], w, 32, 2., 1., 1);
        assert!(mesh(32).await.is_ok());
        assert!(mesh(64).await.is_err());
    });
}

#[tauri::command]
pub async fn mochi_rotate_voxels(
    columns: Vec<u32>,
    width: usize,
    depth: usize,
    dx: usize,
    dz: usize,
    matrix: Vec<f64>,
) -> Result<Vec<u32>, String> {
    if dx > 64 || dz > 64 || dx * dz == 0 {
        return Err("Invalid destination".into());
    }
    tokio::task::spawn_blocking(move || {
        let mut out = vec![0; dx * dz * 3];
        if mochi_kernel::native_api::resample(&columns, width, depth, dx, &matrix, &mut out) {
            Ok(out)
        } else {
            Err("Invalid volume transform".to_string())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
