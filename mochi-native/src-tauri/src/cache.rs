// Native Rust LRU disk asset cache for immutable Mochi R2 assets (GLB, textures, audio).
// Strictly enforces an HTTPS host allowlist to prevent SSRF, writes atomically via rename,
// and evicts oldest entries once disk usage exceeds the configured quota.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};
use tauri::{ipc::Response, State};
use tokio::sync::Mutex;
use url::Url;

const DEFAULT_MAX_BYTES: u64 = 512 * 1024 * 1024; // 512 MiB
const MAX_SINGLE_ASSET_BYTES: usize = 64 * 1024 * 1024; // 64 MiB
const ALLOWED_ASSET_HOSTS: &[&str] = &[
    "assets-game.lenout.com",
    "models-game.lenout.com",
    "access-game.lenout.com",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheStats {
    pub entry_count: usize,
    pub total_bytes: u64,
    pub max_bytes: u64,
    pub cache_dir: String,
}

pub struct AssetCache {
    root: PathBuf,
    max_bytes: u64,
    client: reqwest::Client,
    lock: Mutex<()>,
}

pub type AssetCacheState = Arc<AssetCache>;

impl AssetCache {
    pub fn new(root: PathBuf, max_bytes: Option<u64>) -> Self {
        let _ = fs::create_dir_all(&root);
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent("MochiNativeClient/0.1")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            root,
            max_bytes: max_bytes.unwrap_or(DEFAULT_MAX_BYTES).clamp(16 * 1024 * 1024, 4 * 1024 * 1024 * 1024),
            client,
            lock: Mutex::new(()),
        }
    }

    pub fn validate_asset_url(raw_url: &str) -> Result<Url, String> {
        let parsed = Url::parse(raw_url).map_err(|e| format!("Invalid asset URL: {e}"))?;
        if parsed.scheme() != "https" {
            return Err("Asset cache only permits https URLs".to_string());
        }
        let host = parsed.host_str().unwrap_or("");
        if !ALLOWED_ASSET_HOSTS.contains(&host) {
            return Err(format!("Asset host '{host}' is not on the Mochi allowlist"));
        }
        Ok(parsed)
    }

    pub fn cache_key(url: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(url.as_bytes());
        let digest = hasher.finalize();
        let mut hex = String::with_capacity(64);
        for b in digest {
            hex.push_str(&format!("{b:02x}"));
        }
        hex
    }

    fn entry_path(&self, key: &str) -> PathBuf {
        self.root.join(format!("{key}.bin"))
    }

    pub fn put_bytes(&self, key: &str, bytes: &[u8]) -> Result<(), String> {
        if bytes.len() > MAX_SINGLE_ASSET_BYTES {
            return Err("Asset exceeds maximum cacheable size (64 MiB)".to_string());
        }
        fs::create_dir_all(&self.root).map_err(|e| e.to_string())?;
        let final_path = self.entry_path(key);
        let tmp_path = self.root.join(format!("{key}.tmp"));
        fs::write(&tmp_path, bytes).map_err(|e| e.to_string())?;
        fs::rename(&tmp_path, &final_path).map_err(|e| {
            let _ = fs::remove_file(&tmp_path);
            e.to_string()
        })?;
        self.evict_if_needed(&final_path);
        Ok(())
    }

    pub fn get_bytes(&self, key: &str) -> Option<Vec<u8>> {
        let path = self.entry_path(key);
        let bytes = fs::read(&path).ok()?;
        // Touch mtime on hit for LRU ordering.
        if let Ok(file) = fs::OpenOptions::new().write(true).open(&path) {
            let _ = file.set_modified(SystemTime::now());
        }
        Some(bytes)
    }

    fn collect_entries(&self) -> Vec<(PathBuf, u64, SystemTime)> {
        let mut entries = Vec::new();
        let Ok(read_dir) = fs::read_dir(&self.root) else {
            return entries;
        };
        for item in read_dir.flatten() {
            let path = item.path();
            if path.extension().and_then(|e| e.to_str()) != Some("bin") {
                continue;
            }
            if let Ok(meta) = item.metadata() {
                let modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
                entries.push((path, meta.len(), modified));
            }
        }
        entries
    }

    fn evict_if_needed(&self, keep_path: &Path) {
        let mut entries = self.collect_entries();
        let mut total: u64 = entries.iter().map(|e| e.1).sum();
        if total <= self.max_bytes {
            return;
        }
        entries.sort_by_key(|e| e.2);
        for (path, size, _) in entries {
            if total <= self.max_bytes {
                break;
            }
            if path == keep_path {
                continue;
            }
            if fs::remove_file(&path).is_ok() {
                total = total.saturating_sub(size);
            }
        }
    }

    pub fn stats(&self) -> CacheStats {
        let entries = self.collect_entries();
        let total_bytes = entries.iter().map(|e| e.1).sum();
        CacheStats {
            entry_count: entries.len(),
            total_bytes,
            max_bytes: self.max_bytes,
            cache_dir: self.root.to_string_lossy().to_string(),
        }
    }

    pub fn clear(&self) -> usize {
        let entries = self.collect_entries();
        let mut removed = 0usize;
        for (path, _, _) in entries {
            if fs::remove_file(path).is_ok() {
                removed += 1;
            }
        }
        removed
    }

    pub async fn fetch_or_load(&self, raw_url: &str) -> Result<Vec<u8>, String> {
        let parsed = Self::validate_asset_url(raw_url)?;
        let normalized = parsed.as_str();
        let key = Self::cache_key(normalized);

        if let Some(hit) = self.get_bytes(&key) {
            return Ok(hit);
        }

        let resp = self
            .client
            .get(normalized)
            .send()
            .await
            .map_err(|e| format!("Network fetch failed: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("Asset fetch returned HTTP {}", resp.status().as_u16()));
        }
        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("Failed reading asset body: {e}"))?;
        let data = bytes.to_vec();

        let _guard = self.lock.lock().await;
        self.put_bytes(&key, &data)?;
        Ok(data)
    }
}

#[tauri::command]
pub async fn mochi_cache_fetch(
    url: String,
    cache: State<'_, AssetCacheState>,
) -> Result<Response, String> {
    let bytes = cache.fetch_or_load(&url).await?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn mochi_cache_stats(cache: State<'_, AssetCacheState>) -> CacheStats {
    cache.stats()
}

#[tauri::command]
pub fn mochi_cache_clear(cache: State<'_, AssetCacheState>) -> usize {
    cache.clear()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_allowed_mochi_hosts_only() {
        assert!(AssetCache::validate_asset_url("https://assets-game.lenout.com/models/tree.glb").is_ok());
        assert!(AssetCache::validate_asset_url("https://models-game.lenout.com/hero.glb").is_ok());
        assert!(AssetCache::validate_asset_url("http://assets-game.lenout.com/tree.glb").is_err());
        assert!(AssetCache::validate_asset_url("https://example.com/evil.glb").is_err());
    }

    #[test]
    fn stores_reads_and_clears_entries() {
        let dir = std::env::temp_dir().join(format!(
            "mochi_cache_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        let cache = AssetCache::new(dir.clone(), Some(32 * 1024 * 1024));
        let key = AssetCache::cache_key("https://assets-game.lenout.com/test.glb");
        cache.put_bytes(&key, b"glTF-binary-payload").unwrap();

        assert_eq!(cache.get_bytes(&key).as_deref(), Some(&b"glTF-binary-payload"[..]));
        assert_eq!(cache.stats().entry_count, 1);
        assert_eq!(cache.clear(), 1);
        assert_eq!(cache.stats().entry_count, 0);
        let _ = fs::remove_dir_all(&dir);
    }
}
