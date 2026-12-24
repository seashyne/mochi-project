use super::{get, post, request, segment, Result};
use crate::catalog::Game;
use serde::Deserialize;
use serde_json::{json, Value};
use ureq::http::Method;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub numeric_id: i64,
    pub username: String,
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
    pub is_verified: Option<bool>,
    pub presence: Option<String>,
    pub current_game_id: Option<String>,
    pub current_game_title: Option<String>,
}

impl User {
    pub fn name(&self) -> &str {
        self.display_name
            .as_deref()
            .filter(|name| !name.is_empty())
            .unwrap_or(&self.username)
    }
}

#[derive(Deserialize)]
pub struct Session {
    pub user: User,
    pub token: String,
}

#[derive(Deserialize)]
pub struct Profile {
    pub user: User,
    pub games: Vec<Game>,
}

pub fn login(identifier: &str, password: &str) -> Result<Session> {
    let surface = if cfg!(target_os = "android") {
        "mobile"
    } else {
        "player"
    };
    let label = if cfg!(target_os = "android") {
        "TONNAM Native Android"
    } else {
        "TONNAM Native PC"
    };
    post(
        "/auth/login",
        None,
        json!({ "email":identifier, "password":password, "surface":surface, "deviceLabel":label }),
    )
}

pub fn send_code(email: &str) -> Result<()> {
    post::<Value>("/auth/email-code-login", None, json!({"email":email})).map(drop)
}

pub fn verify_code(email: &str, code: &str) -> Result<Session> {
    post(
        "/auth/verify-login-code",
        None,
        json!({"email":email, "code":code}),
    )
}

pub fn logout(token: &str) -> Result<()> {
    post::<Value>("/auth/logout", Some(token), json!({})).map(drop)
}

pub fn profile(id: &str) -> Result<Profile> {
    get(&format!("/auth/users/{}", segment(id)), None)
}

pub fn rename(token: &str, name: &str) -> Result<User> {
    #[derive(Deserialize)]
    struct Updated {
        user: User,
    }
    request::<Updated>(
        Method::PUT,
        "/auth/me",
        Some(token),
        Some(json!({"displayName":name})),
    )
    .map(|r| r.user)
}

pub fn register(username: &str, password: &str) -> Result<Session> {
    post(
        "/auth/register",
        None,
        json!({"instant":true,"username":username,"password":password}),
    )
}

pub fn password(token: &str, current: &str, new: &str) -> Result<()> {
    post::<Value>(
        "/auth/change-password",
        Some(token),
        json!({"currentPassword":current,"newPassword":new}),
    )
    .map(drop)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    pub id: String,
    pub device_label: String,
    pub last_seen_at: String,
    pub is_current: bool,
}

pub fn devices(token: &str) -> Result<Vec<Device>> {
    #[derive(Deserialize)]
    struct Devices {
        sessions: Vec<Device>,
    }
    get::<Devices>("/auth/sessions", Some(token)).map(|r| r.sessions)
}
pub fn sign_out_device(token: &str, id: &str) -> Result<()> {
    request::<Value>(
        Method::DELETE,
        &format!("/auth/sessions/{}", segment(id)),
        Some(token),
        None,
    )
    .map(drop)
}
