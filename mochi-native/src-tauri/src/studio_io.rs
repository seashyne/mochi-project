// Studio-only native file import/export commands (`.mochi`, `.json`, `.glb`, `.lua`, `.luau`).
// Enforces runtime app-mode isolation so Mochi Player cannot invoke Studio disk writes.

use crate::platform::detect_app_mode;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::Serialize;
use std::fs;
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, FilePath};

const MAX_STUDIO_FILE_BYTES: usize = 64 * 1024 * 1024; // 64 MiB
const ALLOWED_EXTENSIONS: &[&str] = &["mochi", "json", "glb", "lua", "luau"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedStudioFile {
    pub file_name: String,
    pub bytes_base64: String,
    pub byte_length: usize,
}

pub fn ensure_studio_mode(identifier: &str) -> Result<(), String> {
    if detect_app_mode(identifier) != "studio" {
        return Err("Studio file I/O is disabled in Mochi Player".to_string());
    }
    Ok(())
}

pub fn sanitize_extension(ext: &str) -> Result<String, String> {
    let clean = ext.trim().trim_start_matches('.').to_ascii_lowercase();
    if ALLOWED_EXTENSIONS.contains(&clean.as_str()) {
        Ok(clean)
    } else {
        Err(format!("Unsupported Studio file extension: '{ext}'"))
    }
}

fn sanitize_filename(name: &str) -> String {
    let filtered: String = name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .take(96)
        .collect();
    if filtered.is_empty() {
        "world.mochi".to_string()
    } else {
        filtered
    }
}

#[tauri::command]
pub async fn mochi_studio_save_file(
    app: AppHandle,
    suggested_name: String,
    extension: String,
    bytes_base64: String,
) -> Result<Option<String>, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let ext = sanitize_extension(&extension)?;
    let bytes = BASE64
        .decode(bytes_base64.as_bytes())
        .map_err(|e| format!("Invalid base64 payload: {e}"))?;
    if bytes.len() > MAX_STUDIO_FILE_BYTES {
        return Err("File exceeds 64 MiB Studio export limit".to_string());
    }
    let safe_name = sanitize_filename(&suggested_name);
    let chosen = app
        .dialog()
        .file()
        .set_file_name(&safe_name)
        .add_filter("Mochi Studio File", &[ext.as_str()])
        .blocking_save_file();

    let Some(FilePath::Path(path)) = chosen else {
        return Ok(None);
    };
    fs::write(&path, &bytes).map_err(|e| format!("Failed saving file: {e}"))?;
    Ok(Some(
        path.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or(safe_name),
    ))
}

#[tauri::command]
pub async fn mochi_studio_open_file(
    app: AppHandle,
    extensions: Vec<String>,
) -> Result<Option<OpenedStudioFile>, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let mut allowed: Vec<String> = Vec::new();
    for ext in &extensions {
        allowed.push(sanitize_extension(ext)?);
    }
    if allowed.is_empty() {
        allowed.push("mochi".to_string());
    }
    let ext_refs: Vec<&str> = allowed.iter().map(|s| s.as_str()).collect();
    let chosen = app
        .dialog()
        .file()
        .add_filter("Mochi Studio File", &ext_refs)
        .blocking_pick_file();

    let Some(FilePath::Path(path)) = chosen else {
        return Ok(None);
    };
    let meta = fs::metadata(&path).map_err(|e| format!("Cannot read file metadata: {e}"))?;
    if meta.len() as usize > MAX_STUDIO_FILE_BYTES {
        return Err("File exceeds 64 MiB Studio import limit".to_string());
    }
    let bytes = fs::read(&path).map_err(|e| format!("Failed reading file: {e}"))?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "import.mochi".to_string());
    let byte_length = bytes.len();
    Ok(Some(OpenedStudioFile {
        file_name,
        bytes_base64: BASE64.encode(&bytes),
        byte_length,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_player_from_studio_io() {
        assert!(ensure_studio_mode("com.mochi.game").is_err());
        assert!(ensure_studio_mode("com.mochi.studio").is_ok());
    }

    #[test]
    fn validates_extensions_strictly() {
        assert_eq!(sanitize_extension(".MOCHI").unwrap(), "mochi");
        assert_eq!(sanitize_extension("glb").unwrap(), "glb");
        assert!(sanitize_extension("exe").is_err());
        assert!(sanitize_extension("sh").is_err());
    }
}
