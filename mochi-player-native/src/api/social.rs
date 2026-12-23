use super::{get, post, request, segment, Result};
use serde::Deserialize;
use serde_json::{json, Value};
use ureq::http::Method;

pub type Player = super::account::User;

#[derive(Default, Deserialize)]
pub struct Friends {
    pub friends: Vec<Player>,
    pub requests: Option<Vec<Invitation>>,
}

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Incoming,
    Outgoing,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Invitation {
    pub id: String,
    pub peer_id: String,
    pub direction: Direction,
    pub username: String,
    pub display_name: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Thread {
    pub peer_id: String,
    pub name: String,
    pub username: String,
    pub unread: u32,
    pub messages: Vec<Message>,
}

#[derive(Clone, Deserialize)]
pub struct Message {
    pub author: String,
    pub body: String,
    #[serde(rename = "self")]
    pub is_self: bool,
}

pub enum FriendAction {
    Request(String),
    Accept(String),
    Decline(String),
    Cancel(String),
    Remove(String),
}

pub fn friends(token: &str) -> Result<Friends> {
    get("/social/friends", Some(token))
}

pub fn search(token: &str, query: &str) -> Result<Vec<Player>> {
    #[derive(Deserialize)]
    struct Search {
        players: Vec<Player>,
    }
    get::<Search>(&format!("/social/search?q={}", segment(query)), Some(token))
        .map(|res| res.players)
}

pub fn friend_action(token: &str, action: FriendAction) -> Result<()> {
    let token = Some(token);
    let result: Value = match action {
        FriendAction::Request(identifier) => post(
            "/social/friend-requests",
            token,
            json!({"identifier": identifier}),
        ),
        FriendAction::Accept(id) => respond(token, &id, "accept"),
        FriendAction::Decline(id) => respond(token, &id, "decline"),
        FriendAction::Cancel(id) => respond(token, &id, "cancel"),
        FriendAction::Remove(id) => request(
            Method::DELETE,
            &format!("/social/friends/{}", segment(&id)),
            token,
            None,
        ),
    }?;
    drop(result);
    Ok(())
}

fn respond(token: Option<&str>, id: &str, action: &str) -> Result<Value> {
    post(
        &format!("/social/friend-requests/{}/{action}", segment(id)),
        token,
        json!({}),
    )
}

pub fn inbox(token: &str) -> Result<Vec<Thread>> {
    #[derive(Deserialize)]
    struct Inbox {
        threads: Vec<Thread>,
    }
    get::<Inbox>("/social/messages", Some(token)).map(|res| res.threads)
}

pub fn send_message(token: &str, peer: &str, body: &str) -> Result<String> {
    #[derive(Deserialize)]
    struct Sent {
        peer: Peer,
    }
    #[derive(Deserialize)]
    struct Peer {
        id: String,
    }
    post::<Sent>(
        "/social/messages",
        Some(token),
        json!({"identifier":peer,"body":body}),
    )
    .map(|response| response.peer.id)
}

pub fn mark_read(token: &str, peer: &str) -> Result<()> {
    post::<Value>(
        &format!("/social/messages/{}/read", segment(peer)),
        Some(token),
        json!({}),
    )
    .map(drop)
}
