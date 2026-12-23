use super::{get, post, segment, Result};
use serde::Deserialize;
use serde_json::json;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub active_players: Option<u32>,
    #[serde(default)]
    pub servers: Vec<Room>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Room {
    pub shard: u32,
    pub active_players: u32,
    pub capacity: u32,
    pub players: Vec<Guest>,
}

#[derive(Deserialize)]
pub struct Guest {
    pub id: String,
    pub username: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Engagement {
    pub likes_count: u64,
    pub dislikes_count: u64,
    pub favorites_count: u64,
    pub user_vote: i8,
    pub is_favorite: bool,
}

pub fn snapshot(id: &str, summary: bool) -> Result<Snapshot> {
    let suffix = if summary { "?summary=1" } else { "" };
    get(&format!("/games/{}/servers{suffix}", segment(id)), None)
}

pub fn engagement(token: Option<&str>, id: &str) -> Result<Engagement> {
    get(&format!("/games/{}/engagement", segment(id)), token)
}
pub enum Action {
    Vote(i8),
    Favorite(bool),
}
pub fn update(token: &str, id: &str, action: Action) -> Result<Engagement> {
    let (route, body) = match action {
        Action::Vote(vote) => ("vote", json!({"vote":vote})),
        Action::Favorite(favorite) => ("favorite", json!({"favorite":favorite})),
    };
    post(
        &format!("/games/{}/{route}", segment(id)),
        Some(token),
        body,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn missing_total_is_not_a_zero_or_room_sum() {
        for json in [
            json!({"servers":[]}),
            json!({"activePlayers":null,"servers":[{"shard":1,"capacity":15,"activePlayers":4,"players":[]}]}),
        ] {
            assert_eq!(
                serde_json::from_value::<Snapshot>(json)
                    .unwrap()
                    .active_players,
                None
            );
        }
        assert_eq!(
            serde_json::from_value::<Snapshot>(json!({"activePlayers":0}))
                .unwrap()
                .active_players,
            Some(0)
        );
        assert!(serde_json::from_value::<Snapshot>(json!({"activePlayers":-1})).is_err());
    }
}
