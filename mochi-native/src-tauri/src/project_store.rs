// Atomic local `.mochi` project file repository for Native Mochi Studio.
// Stores projects as `<app_data_dir>/projects/<safe_id>.mochi` with atomic
// temp-file + rename writes and strict Studio-only isolation.

use crate::studio_io::ensure_studio_mode;
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const MAX_PROJECT_BYTES: usize = 64 * 1024 * 1024; // 64 MiB

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeProjectSummary {
    pub id: String,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub version_number: String,
    pub created_at: String,
    pub updated_at: String,
    pub object_count: usize,
    pub size_bytes: u64,
    pub file_path: String,
}

pub fn sanitize_project_id(raw: &str) -> Result<String, String> {
    let clean: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        .take(96)
        .collect();
    if clean.is_empty() {
        return Err("Invalid project id".to_string());
    }
    Ok(clean)
}

fn projects_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("mochi-studio"));
    let dir = base.join("projects");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed creating projects dir: {e}"))?;
    Ok(dir)
}

pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_PROJECT_BYTES {
        return Err("Project exceeds 64 MiB disk limit".to_string());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating parent dir: {e}"))?;
    }
    let tmp = path.with_extension("mochi.tmp");
    fs::write(&tmp, bytes).map_err(|e| format!("Failed writing temp project: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed committing project file: {e}"))?;
    Ok(())
}

pub fn parse_summary(id: &str, path: &Path, content: &str, size_bytes: u64) -> NativeProjectSummary {
    let parsed = serde_json::from_str::<Value>(content).unwrap_or(Value::Null);
    let archive = parsed.get("archive").unwrap_or(&parsed);
    let str_field = |obj: &Value, key: &str, fallback: &str| -> String {
        obj.get(key)
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(fallback)
            .to_string()
    };
    let object_count = archive
        .get("objects")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let updated_at = str_field(&parsed, "updatedAt", "");
    let created_at = str_field(&parsed, "createdAt", &updated_at);
    NativeProjectSummary {
        id: id.to_string(),
        title: str_field(&parsed, "title", &str_field(archive, "title", "Untitled Project")),
        slug: str_field(&parsed, "slug", &str_field(archive, "slug", id)),
        description: str_field(&parsed, "description", &str_field(archive, "description", "")),
        version_number: str_field(&parsed, "versionNumber", &str_field(archive, "versionNumber", "1.0.0")),
        created_at,
        updated_at,
        object_count,
        size_bytes,
        file_path: path.to_string_lossy().to_string(),
    }
}

#[tauri::command]
pub async fn mochi_project_list(app: AppHandle) -> Result<Vec<NativeProjectSummary>, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let dir = projects_dir(&app)?;
    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed reading projects dir: {e}"))?;
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("mochi") {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        let Ok(meta) = fs::metadata(&path) else { continue };
        if meta.len() as usize > MAX_PROJECT_BYTES {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else { continue };
        out.push(parse_summary(stem, &path, &content, meta.len()));
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(out)
}

#[tauri::command]
pub async fn mochi_project_read(app: AppHandle, id: String) -> Result<Option<String>, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let safe_id = sanitize_project_id(&id)?;
    let path = projects_dir(&app)?.join(format!("{safe_id}.mochi"));
    if !path.exists() {
        return Ok(None);
    }
    let meta = fs::metadata(&path).map_err(|e| format!("Cannot read metadata: {e}"))?;
    if meta.len() as usize > MAX_PROJECT_BYTES {
        return Err("Project file exceeds 64 MiB limit".to_string());
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed reading project: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
pub async fn mochi_project_write(
    app: AppHandle,
    id: String,
    json_content: String,
) -> Result<String, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let safe_id = sanitize_project_id(&id)?;
    let path = projects_dir(&app)?.join(format!("{safe_id}.mochi"));
    write_atomic(&path, json_content.as_bytes())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn mochi_project_delete(app: AppHandle, id: String) -> Result<bool, String> {
    ensure_studio_mode(&app.config().identifier)?;
    let safe_id = sanitize_project_id(&id)?;
    let path = projects_dir(&app)?.join(format!("{safe_id}.mochi"));
    if !path.exists() {
        return Ok(false);
    }
    fs::remove_file(&path).map_err(|e| format!("Failed deleting project: {e}"))?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_project_ids_against_traversal() {
        assert_eq!(sanitize_project_id("map_123-abc").unwrap(), "map_123-abc");
        assert_eq!(sanitize_project_id("../etc/passwd").unwrap(), "etcpasswd");
        assert!(sanitize_project_id("...///").is_err());
    }

    #[test]
    fn writes_and_parses_project_summary_atomically() {
        let dir = std::env::temp_dir().join(format!("mochi_proj_test_{}", std::process::id()));
        let file = dir.join("world_1.mochi");
        let payload = r#"{"id":"world_1","title":"Island World","slug":"island-world","updatedAt":"2026-11-23T10:00:00Z","archive":{"objects":[{"id":"a"},{"id":"b"}]}}"#;
        write_atomic(&file, payload.as_bytes()).unwrap();
        let read_back = fs::read_to_string(&file).unwrap();
        let summary = parse_summary("world_1", &file, &read_back, read_back.len() as u64);
        assert_eq!(summary.title, "Island World");
        assert_eq!(summary.object_count, 2);
        let _ = fs::remove_dir_all(&dir);
    }
}
