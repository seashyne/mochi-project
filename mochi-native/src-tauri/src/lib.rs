// Mochi Native Client Library - shared across Windows, Linux, and Android.
// Desktop entry calls `run()` from `main.rs`; Android enters via `#[tauri::mobile_entry_point]`.

mod cache;
mod compute;
mod compute_csg;
mod compute_volume;
mod deep_link;
pub mod platform;
mod project_store;
mod studio_io;
mod updater;
mod window_ctrl;

use cache::{mochi_cache_clear, mochi_cache_fetch, mochi_cache_stats, AssetCache};
use compute::{
    mochi_bake_lightmap, mochi_build_terrain_colliders, mochi_build_terrain_mesh,
    mochi_mix_biomes, mochi_rasterize_terrain, mochi_generate_terrain_chunk, mochi_generate_terrain_chunks_batch, mochi_pack_lightmap_atlas,
    mochi_simplify_mesh,
};
use compute_csg::mochi_csg_boolean;
use deep_link::{dispatch_deep_link, mochi_consume_deep_link, DeepLinkState};
use platform::mochi_platform_info;
use project_store::{
    mochi_project_delete, mochi_project_list, mochi_project_read, mochi_project_write,
};
use std::sync::Arc;
use studio_io::{mochi_studio_open_file, mochi_studio_save_file};
use updater::mochi_check_update;
use window_ctrl::{
    mochi_window_close, mochi_window_is_maximized, mochi_window_minimize,
    mochi_window_start_drag, mochi_window_toggle_maximize,
};
use tauri::Manager;
use tauri_plugin_deep_link::DeepLinkExt;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            let dl_state = app.state::<DeepLinkState>();
            for arg in argv.iter().skip(1) {
                dispatch_deep_link(app, &dl_state, arg);
            }
        }));
    }

    builder
        .manage(DeepLinkState::default())
        .setup(|app| {
            let cache_root = app
                .path()
                .app_cache_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("mochi-cache"))
                .join("assets");
            app.manage(Arc::new(AssetCache::new(cache_root, None)));

            if let Ok(Some(urls)) = app.deep_link().get_current() {
                let dl_state = app.state::<DeepLinkState>();
                for url in urls {
                    dispatch_deep_link(app.handle(), &dl_state, url.as_str());
                }
            }

            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                let dl_state = handle.state::<DeepLinkState>();
                for url in event.urls() {
                    dispatch_deep_link(&handle, &dl_state, url.as_str());
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            mochi_platform_info,
            mochi_consume_deep_link,
            mochi_cache_fetch,
            mochi_cache_stats,
            mochi_cache_clear,
            mochi_pack_lightmap_atlas,
            mochi_bake_lightmap,
            mochi_build_terrain_mesh,
            mochi_build_terrain_colliders,
            compute_volume::mochi_volume_mesh,
            compute_volume::mochi_rotate_voxels,
            mochi_mix_biomes,
            mochi_rasterize_terrain,
            mochi_generate_terrain_chunk,
            mochi_generate_terrain_chunks_batch,
            mochi_simplify_mesh,
            mochi_csg_boolean,
            mochi_studio_save_file,
            mochi_studio_open_file,
            mochi_project_list,
            mochi_project_read,
            mochi_project_write,
            mochi_project_delete,
            mochi_check_update,
            mochi_window_minimize,
            mochi_window_toggle_maximize,
            mochi_window_is_maximized,
            mochi_window_close,
            mochi_window_start_drag,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Mochi native client");
}
