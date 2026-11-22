// Native release manifest update checker against signed R2 metadata (`releases/latest.json`).
// Never executes arbitrary downloads automatically; validates HTTPS download URLs strictly
// against the Mochi R2 asset allowlist and returns update availability to the UI bridge.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;
use tauri::AppHandle;
use url::Url;

use crate::platform::detect_app_mode;

const RELEASE_MANIFEST_URL: &str = "https://assets-game.lenout.com/releases/latest.json";
const ALLOWED_DOWNLOAD_HOSTS: &[&str] = &[
    "assets-game.lenout.com",
    "models-game.lenout.com",
    "github.com",
    "objects.githubusercontent.com",
];

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtifactEntry {
    pub player_url: Option<String>,
    pub studio_url: Option<String>,
    pub sha256: Option<String>,
    pub player_sha256: Option<String>,
    pub studio_sha256: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseManifest {
    pub player_version: Option<String>,
    pub studio_version: Option<String>,
    #[serde(default)]
    pub artifacts: HashMap<String, ArtifactEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub update_available: bool,
    pub download_url: Option<String>,
    pub sha256: Option<String>,
}

pub fn parse_numeric_triplet(raw: &str) -> (u32, u32, u32) {
    let clean = raw.trim().trim_start_matches('v');
    let core = clean.split('-').next().unwrap_or(clean);
    let mut parts = core.split('.').filter_map(|p| p.parse::<u32>().ok());
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    parse_numeric_triplet(latest) > parse_numeric_triplet(current)
}

pub fn validate_download_url(raw: &str) -> Option<String> {
    let parsed = Url::parse(raw.trim()).ok()?;
    if parsed.scheme() != "https" {
        return None;
    }
    let host = parsed.host_str()?;
    if ALLOWED_DOWNLOAD_HOSTS.contains(&host) {
        Some(parsed.to_string())
    } else {
        None
    }
}

pub fn evaluate_manifest_update(
    current_version: &str,
    app_mode: &str,
    os: &str,
    manifest: &ReleaseManifest,
) -> UpdateCheckResult {
    let target_version = if app_mode == "studio" {
        manifest.studio_version.as_deref()
    } else {
        manifest.player_version.as_deref()
    };

    let entry = manifest.artifacts.get(os);
    let raw_url = entry.and_then(|e| {
        if app_mode == "studio" {
            e.studio_url.as_deref()
        } else {
            e.player_url.as_deref()
        }
    });
    let download_url = raw_url.and_then(validate_download_url);

    let sha256 = entry.and_then(|e| {
        if app_mode == "studio" {
            e.studio_sha256.clone().or_else(|| e.sha256.clone())
        } else {
            e.player_sha256.clone().or_else(|| e.sha256.clone())
        }
    });

    let newer = target_version
        .map(|v| is_newer_version(current_version, v))
        .unwrap_or(false);

    UpdateCheckResult {
        current_version: current_version.to_string(),
        latest_version: target_version.map(|v| v.to_string()),
        update_available: newer && download_url.is_some(),
        download_url,
        sha256,
    }
}

#[tauri::command]
pub async fn mochi_check_update(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    let app_mode = detect_app_mode(&app.config().identifier);
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent("MochiNativeUpdater/1.0")
        .build()
        .map_err(|e| format!("Updater HTTP init failed: {e}"))?;

    let resp = client
        .get(RELEASE_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch release manifest: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Manifest request returned HTTP {}", resp.status().as_u16()));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Failed to read release manifest body: {e}"))?;
    let manifest: ReleaseManifest = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Invalid release manifest JSON: {e}"))?;

    Ok(evaluate_manifest_update(
        &current_version,
        app_mode,
        std::env::consts::OS,
        &manifest,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_manifest(player_url: &str, studio_url: &str) -> ReleaseManifest {
        let mut artifacts = HashMap::new();
        artifacts.insert(
            "linux".to_string(),
            ArtifactEntry {
                player_url: Some(player_url.to_string()),
                studio_url: Some(studio_url.to_string()),
                sha256: Some("abc123".to_string()),
                player_sha256: Some("p_sha".to_string()),
                studio_sha256: Some("s_sha".to_string()),
            },
        );
        ReleaseManifest {
            player_version: Some("26.2.0".to_string()),
            studio_version: Some("26.1.0-creator".to_string()),
            artifacts,
        }
    }

    #[test]
    fn detects_calver_updates_for_player_and_studio() {
        let m = sample_manifest(
            "https://assets-game.lenout.com/releases/v26.2.0/MochiPlayer.AppImage",
            "https://assets-game.lenout.com/releases/v26.2.0/MochiStudio.AppImage",
        );

        let player_res = evaluate_manifest_update("26.1.0", "player", "linux", &m);
        assert!(player_res.update_available);
        assert_eq!(player_res.latest_version.as_deref(), Some("26.2.0"));
        assert_eq!(player_res.sha256.as_deref(), Some("p_sha"));

        let same_player = evaluate_manifest_update("26.2.0", "player", "linux", &m);
        assert!(!same_player.update_available);

        let studio_res = evaluate_manifest_update("26.0.0-creator", "studio", "linux", &m);
        assert!(studio_res.update_available);
        assert_eq!(studio_res.sha256.as_deref(), Some("s_sha"));
    }

    #[test]
    fn rejects_untrusted_or_insecure_download_urls() {
        let m = sample_manifest(
            "http://assets-game.lenout.com/releases/insecure.exe",
            "https://evil.example.com/studio.exe",
        );
        let p = evaluate_manifest_update("26.1.0", "player", "linux", &m);
        assert!(!p.update_available);
        assert!(p.download_url.is_none());

        let s = evaluate_manifest_update("26.0.0", "studio", "linux", &m);
        assert!(!s.update_available);
        assert!(s.download_url.is_none());
    }
}
