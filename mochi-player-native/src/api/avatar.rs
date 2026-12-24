use super::{get, request, Result};
use serde::Deserialize;
use serde_json::{Map, Value};
use ureq::http::Method;

pub const PARTS: [&str; 6] = [
    "headColor",
    "torsoColor",
    "leftArmColor",
    "rightArmColor",
    "leftLegColor",
    "rightLegColor",
];
pub const SLOTS: [&str; 10] = [
    "hair",
    "face",
    "shirt",
    "pants",
    "hat",
    "back",
    "skin",
    "headDecal",
    "wrist",
    "waist",
];

pub type Fields = Map<String, Value>;

#[derive(Deserialize)]
struct Response {
    avatar: Fields,
}
#[derive(Deserialize)]
pub struct Asset {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub style: String,
    pub color: Option<String>,
}

pub fn current(token: &str) -> Result<Fields> {
    get::<Response>("/avatars/me", Some(token)).map(|r| r.avatar)
}
pub fn assets() -> Result<Vec<Asset>> {
    #[derive(Deserialize)]
    struct Catalog {
        items: Vec<Asset>,
    }
    get::<Catalog>("/avatars/catalog", None).map(|r| r.items)
}

pub fn save(token: &str, changes: Fields) -> Result<Fields> {
    request::<Response>(
        Method::PUT,
        "/avatars/me",
        Some(token),
        Some(Value::Object(changes)),
    )
    .map(|r| r.avatar)
}

pub fn rgb(value: &str) -> Option<[u8; 3]> {
    let hex = value.strip_prefix('#')?;
    let hex = match hex.len() {
        3 => hex.chars().flat_map(|c| [c, c]).collect(),
        6 => hex.to_owned(),
        _ => return None,
    };
    let n = u32::from_str_radix(&hex, 16).ok()?;
    Some([(n >> 16) as u8, (n >> 8) as u8, n as u8])
}

pub fn public(id: &str) -> Result<Fields> {
    get::<Response>(&format!("/avatars/{}", super::segment(id)), None).map(|r| r.avatar)
}
