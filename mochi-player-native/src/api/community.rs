use super::{get, post, segment, Result};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
pub struct Group {
    pub id: String,
    pub name: String,
    pub description: String,
    pub members: u32,
    pub joined: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    pub id: String,
    pub tag: String,
    pub title: String,
    pub body: String,
    pub date: String,
    pub is_read: bool,
}

pub fn groups(token: Option<&str>) -> Result<Vec<Group>> {
    #[derive(Deserialize)]
    struct Groups {
        groups: Vec<Group>,
    }
    get::<Groups>("/social/groups", token).map(|res| res.groups)
}

pub fn toggle_group(token: &str, id: &str) -> Result<()> {
    post::<Value>(
        &format!("/social/groups/{}/toggle", segment(id)),
        Some(token),
        json!({}),
    )
    .map(drop)
}

pub fn news(token: Option<&str>) -> Result<Vec<Notice>> {
    #[derive(Deserialize)]
    struct News {
        announcements: Vec<Notice>,
    }
    get::<News>("/social/announcements", token).map(|res| res.announcements)
}

pub fn mark_news_read(token: &str, id: &str) -> Result<()> {
    post::<Value>(
        "/social/announcements/read",
        Some(token),
        json!({"ids":[id]}),
    )
    .map(drop)
}

pub fn create(token: &str, name: &str, description: &str) -> Result<()> {
    post::<Value>(
        "/social/groups",
        Some(token),
        json!({"name":name,"description":description}),
    )
    .map(drop)
}
