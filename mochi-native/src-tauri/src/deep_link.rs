// Deep-link URL parser and state buffer for desktop (`mochi://`, `mochi-studio://`)
// and Android App Links (`https://tonnam.online/play/:mapId`).

use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};
use url::Url;

pub const DEEP_LINK_EVENT: &str = "mochi://deep-link";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeepLinkRoute {
    pub kind: String,
    pub target_id: String,
    pub room_code: Option<String>,
    pub raw_url: String,
}

#[derive(Default)]
pub struct DeepLinkState {
    pending: Mutex<Option<DeepLinkRoute>>,
}

impl DeepLinkState {
    pub fn store(&self, route: DeepLinkRoute) {
        if let Ok(mut guard) = self.pending.lock() {
            *guard = Some(route);
        }
    }

    pub fn take(&self) -> Option<DeepLinkRoute> {
        self.pending.lock().ok().and_then(|mut g| g.take())
    }
}

fn is_safe_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

pub fn parse_deep_link(raw: &str) -> Option<DeepLinkRoute> {
    let trimmed = raw.trim();
    if trimmed.contains("..") || trimmed.contains('\\') {
        return None;
    }
    let parsed = Url::parse(trimmed).ok()?;
    let scheme = parsed.scheme();

    let (kind, target_id) = match scheme {
        "mochi" => {
            let host = parsed.host_str().unwrap_or("");
            let segs: Vec<&str> = parsed
                .path_segments()
                .map(|s| s.filter(|p| !p.is_empty()).collect())
                .unwrap_or_default();
            if segs.len() != 1 {
                return None;
            }
            match host {
                "play" | "game" => ("play", segs[0]),
                "profile" => ("profile", segs[0]),
                _ => return None,
            }
        }
        "mochi-studio" => {
            let host = parsed.host_str().unwrap_or("");
            let segs: Vec<&str> = parsed
                .path_segments()
                .map(|s| s.filter(|p| !p.is_empty()).collect())
                .unwrap_or_default();
            if segs.len() != 1 {
                return None;
            }
            match host {
                "project" | "edit" => ("studio", segs[0]),
                _ => return None,
            }
        }
        "https" => {
            let host = parsed.host_str().unwrap_or("");
            if host != "tonnam.online" && host != "www.tonnam.online"
                && host != "studio.tonnam.online"
                && host != "studio-game.lenout.com"
            {
                return None;
            }
            let segs: Vec<&str> = parsed
                .path_segments()
                .map(|s| s.filter(|p| !p.is_empty()).collect())
                .unwrap_or_default();
            if segs.len() != 2 {
                return None;
            }
            match (host, segs[0]) {
                ("tonnam.online" | "www.tonnam.online", "play" | "game") => ("play", segs[1]),
                ("studio.tonnam.online" | "studio-game.lenout.com", "project" | "edit") => {
                    ("studio", segs[1])
                }
                _ => return None,
            }
        }
        _ => return None,
    };

    if !is_safe_id(target_id) {
        return None;
    }

    let room_code = parsed
        .query_pairs()
        .find(|(k, _)| k == "join" || k == "room")
        .map(|(_, v)| v.into_owned())
        .filter(|v| is_safe_id(v));

    Some(DeepLinkRoute {
        kind: kind.to_string(),
        target_id: target_id.to_string(),
        room_code,
        raw_url: parsed.to_string(),
    })
}

pub fn dispatch_deep_link(app: &AppHandle, state: &DeepLinkState, raw: &str) {
    if let Some(route) = parse_deep_link(raw) {
        state.store(route.clone());
        let _ = app.emit(DEEP_LINK_EVENT, route);
    }
}

#[tauri::command]
pub fn mochi_consume_deep_link(state: State<'_, DeepLinkState>) -> Option<DeepLinkRoute> {
    state.take()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_desktop_and_web_deep_links() {
        let play = parse_deep_link("mochi://play/obby_42?join=ROOM99").unwrap();
        assert_eq!(play.kind, "play");
        assert_eq!(play.target_id, "obby_42");
        assert_eq!(play.room_code.as_deref(), Some("ROOM99"));

        let studio = parse_deep_link("mochi-studio://project/world-alpha").unwrap();
        assert_eq!(studio.kind, "studio");
        assert_eq!(studio.target_id, "world-alpha");

        let app_link = parse_deep_link("https://tonnam.online/play/island_1?room=abc_1").unwrap();
        assert_eq!(app_link.kind, "play");
        assert_eq!(app_link.target_id, "island_1");
        assert_eq!(app_link.room_code.as_deref(), Some("abc_1"));
    }

    #[test]
    fn rejects_untrusted_hosts_and_unsafe_ids() {
        assert!(parse_deep_link("https://evil.example/play/map1").is_none());
        assert!(parse_deep_link("mochi://play/../../etc/passwd").is_none());
        assert!(parse_deep_link("javascript:alert(1)").is_none());
    }
}
