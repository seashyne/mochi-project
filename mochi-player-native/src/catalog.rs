use crate::{render, world::World};
use serde::Deserialize;
use std::time::Duration;

const API: &str = "https://api.tonnam.online/api/v1/games";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub creator_name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    pub creator_id: Option<String>,
    pub thumbnail_url: Option<String>,
    status: String,
    playability: Option<String>,
    current_version_id: Option<String>,
}

impl Game {
    pub(crate) fn public(&self) -> bool {
        self.status == "published"
            && self
                .playability
                .as_deref()
                .is_none_or(|visibility| visibility == "public")
            && !self.id.is_empty()
            && self
                .id
                .bytes()
                .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, b'-' | b'_'))
    }
}

#[derive(Deserialize)]
struct Catalog {
    games: Vec<Game>,
}

#[derive(Deserialize)]
struct Detail {
    game: Game,
    versions: Vec<Version>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Version {
    id: String,
    game_id: String,
    status: String,
    manifest_json: Option<String>,
    version_number: String,
}

fn fetch<T: serde::de::DeserializeOwned>(url: &str) -> Result<T, String> {
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .new_agent();
    let mut response = agent.get(url).call().map_err(|error| error.to_string())?;
    response
        .body_mut()
        .with_config()
        .limit(24 * 1024 * 1024)
        .read_json()
        .map_err(|error| error.to_string())
}

pub fn list() -> Result<Vec<Game>, String> {
    let result: Catalog = fetch(&format!("{API}?status=published&limit=50"))?;
    Ok(result.games.into_iter().filter(Game::public).collect())
}

pub struct LoadedWorld {
    pub game_id: String,
    pub scene: World,
    pub mesh: render::Scene,
    pub published_version: String,
}

pub fn load(selected: &Game) -> Result<LoadedWorld, String> {
    if !selected.public() {
        return Err("Only public, published worlds are supported.".into());
    }
    let detail: Detail = fetch(&format!("{API}/{}", selected.id))?;
    if !detail.game.public() || detail.game.id != selected.id {
        return Err("This world is no longer publicly available.".into());
    }
    detail.read_scene()
}

impl Detail {
    fn read_scene(self) -> Result<LoadedWorld, String> {
        let version = self
            .versions
            .iter()
            .find(|version| {
                version.status == "published"
                    && version.game_id == self.game.id
                    && Some(&version.id) == self.game.current_version_id.as_ref()
            })
            .ok_or("The active published version was not returned by the catalog.")?;
        let manifest = version
            .manifest_json
            .as_deref()
            .ok_or("The active published version has no scene manifest.")?;
        let mut scene = World::from_manifest(self.game.title, manifest)?;
        let mesh = render::scene_vertices(&mut scene)?;
        let mut sounds = render::assets::Downloads::new();
        for emitter in &mut scene.sounds {
            if let Some(source) = emitter.source() {
                let sample = sounds.asset(source).map(std::sync::Arc::from);
                emitter.load(sample);
            }
        }
        Ok(LoadedWorld {
            game_id: self.game.id,
            scene,
            mesh,
            published_version: version.version_number.clone(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn opens_only_the_current_published_version_owned_by_the_same_game() {
        let manifest = json!({
            "objects": [{
                "type":"block",
                "position":{"x":0,"y":0,"z":0},
                "scale":{"x":8,"y":1,"z":8}
            }]
        })
        .to_string();
        let mut response = json!({
            "game": {"id":"real-world","title":"World","status":"published","currentVersionId":"v2"},
            "versions":[
                {"id":"v3","gameId":"real-world","status":"draft","versionNumber":"1.1.0","manifestJson":"broken"},
                {"id":"v1","gameId":"real-world","status":"published","versionNumber":"0.8.0","manifestJson":"old"},
                {"id":"v2","gameId":"other-world","status":"published","versionNumber":"2.0.0","manifestJson":"wrong"},
                {"id":"v2","gameId":"real-world","status":"published","versionNumber":"1.0.0","manifestJson":manifest}
            ]
        });
        let detail: Detail = serde_json::from_value(response.clone()).unwrap();
        assert_eq!(detail.read_scene().unwrap().published_version, "1.0.0");

        response["game"]["currentVersionId"] = json!("v3");
        let detail: Detail = serde_json::from_value(response).unwrap();
        assert!(detail.read_scene().is_err());
    }
}
