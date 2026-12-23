use super::{get, post, segment, Result};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    #[serde(default)]
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub slot: String,
    pub price: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Owned {
    pub item_id: String,
    pub item: Option<Item>,
}

#[derive(Deserialize)]
pub struct Wallet {
    pub balance: i64,
}

pub fn marketplace(slot: Option<&str>) -> Result<Vec<Item>> {
    #[derive(Deserialize)]
    struct Shop {
        items: Vec<Item>,
    }
    let query = slot
        .map(|slot| format!("&slot={}", segment(slot)))
        .unwrap_or_default();
    get::<Shop>(&format!("/shop/items?limit=120{query}"), None).map(|res| {
        res.items
            .into_iter()
            .filter(|item| !item.id.is_empty())
            .collect()
    })
}

pub fn inventory(token: &str) -> Result<Vec<Owned>> {
    #[derive(Deserialize)]
    struct Inventory {
        inventory: Vec<Owned>,
    }
    get::<Inventory>("/shop/inventory", Some(token)).map(|mut res| {
        // Older Workers omit the nested item ID. The outer inventory key is canonical.
        for entry in &mut res.inventory {
            if let Some(item) = &mut entry.item {
                item.id.clone_from(&entry.item_id);
            }
        }
        res.inventory
    })
}

pub fn wallet(token: &str) -> Result<Wallet> {
    #[derive(Deserialize)]
    struct Balance {
        wallet: Wallet,
    }
    get::<Balance>("/shop/wallet", Some(token)).map(|res| res.wallet)
}

pub fn buy(token: &str, item: &str) -> Result<()> {
    post::<Value>(
        &format!("/shop/items/{}/buy", segment(item)),
        Some(token),
        json!({}),
    )
    .map(drop)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    pub id: String,
    pub item_name: String,
    pub sender_name: String,
    pub recipient_name: String,
    pub note: Option<String>,
    pub status: String,
    pub is_incoming: bool,
}

pub fn trades(token: &str) -> Result<Vec<Offer>> {
    #[derive(Deserialize)]
    struct Offers {
        offers: Vec<Offer>,
    }
    get::<Offers>("/social/trades", Some(token)).map(|r| r.offers)
}

pub fn offer(token: &str, item: &str, to: &str, note: &str) -> Result<()> {
    post::<Value>(
        "/social/trades",
        Some(token),
        json!({"itemId":item,"recipientIdentifier":to,"note":note}),
    )
    .map(drop)
}
pub fn respond(token: &str, id: &str, accept: bool) -> Result<()> {
    let action = if accept { "accept" } else { "cancel" };
    post::<Value>(
        &format!("/social/trades/{}/{action}", segment(id)),
        Some(token),
        json!({}),
    )
    .map(drop)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub delta: i64,
    pub balance_after: i64,
    pub reason: String,
    pub created_at: String,
}
pub fn ledger(token: &str) -> Result<Vec<Entry>> {
    #[derive(Deserialize)]
    struct History {
        ledger: Vec<Entry>,
    }
    get::<History>("/shop/wallet/ledger", Some(token)).map(|r| r.ledger)
}
