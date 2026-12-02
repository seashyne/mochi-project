// Native desktop window controls (minimize, maximize, close, drag) for frameless Mochi apps.

use tauri::WebviewWindow;

#[tauri::command]
pub fn mochi_window_minimize(window: WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| format!("minimize failed: {e}"))
}

#[tauri::command]
pub fn mochi_window_toggle_maximize(window: WebviewWindow) -> Result<bool, String> {
    let is_max = window
        .is_maximized()
        .map_err(|e| format!("is_maximized failed: {e}"))?;
    if is_max {
        window
            .unmaximize()
            .map_err(|e| format!("unmaximize failed: {e}"))?;
        Ok(false)
    } else {
        window
            .maximize()
            .map_err(|e| format!("maximize failed: {e}"))?;
        Ok(true)
    }
}

#[tauri::command]
pub fn mochi_window_is_maximized(window: WebviewWindow) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
pub fn mochi_window_close(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(|e| format!("close failed: {e}"))
}

#[tauri::command]
pub fn mochi_window_start_drag(window: WebviewWindow) -> Result<(), String> {
    window
        .start_dragging()
        .map_err(|e| format!("start_dragging failed: {e}"))
}
