// Platform-specific runtime guards and hardware metadata for Windows, Linux, and Android.

use serde::Serialize;
use std::path::Path;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub arch: String,
    pub app_mode: String,
    pub app_version: String,
    pub cpu_cores: usize,
    pub native_compute: bool,
    pub cache_dir: String,
}

/// Returns "studio" when running the Studio bundle identifier, otherwise "player".
pub fn detect_app_mode(identifier: &str) -> &'static str {
    if identifier.ends_with(".studio") {
        "studio"
    } else {
        "player"
    }
}

/// Applies Linux WebKitGTK GPU compatibility guards before any window or WebView is created.
/// On Wayland + proprietary NVIDIA drivers, WebKitGTK's DMABUF renderer can render a blank
/// WebGL2 surface unless `WEBKIT_DISABLE_DMABUF_RENDERER=1` is set.
#[cfg(target_os = "linux")]
pub fn apply_linux_gpu_guard() {
    let force_safe = std::env::args().any(|a| a == "--safe-gpu")
        || std::env::var("MOCHI_SAFE_GPU").map(|v| v == "1").unwrap_or(false);
    let already_set = std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_some();
    if already_set {
        return;
    }
    let is_wayland = std::env::var("XDG_SESSION_TYPE")
        .map(|v| v.eq_ignore_ascii_case("wayland"))
        .unwrap_or(false)
        || std::env::var_os("WAYLAND_DISPLAY").is_some();
    let has_nvidia = Path::new("/proc/driver/nvidia/version").exists();
    if force_safe || (is_wayland && has_nvidia) {
        // Executed strictly at startup before any threads are spawned.
        unsafe {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }
}

#[cfg(not(target_os = "linux"))]
pub fn apply_linux_gpu_guard() {}

#[tauri::command]
pub fn mochi_platform_info(app: AppHandle) -> PlatformInfo {
    let identifier = app.config().identifier.clone();
    let version = app.package_info().version.to_string();
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let cpu_cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1);

    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        app_mode: detect_app_mode(&identifier).to_string(),
        app_version: version,
        cpu_cores,
        native_compute: true,
        cache_dir,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_player_and_studio_modes() {
        assert_eq!(detect_app_mode("com.mochi.game"), "player");
        assert_eq!(detect_app_mode("com.mochi.player"), "player");
        assert_eq!(detect_app_mode("com.mochi.studio"), "studio");
    }
}
