use super::{get, post, Result};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
pub struct Providers {
    pub promptpay: bool,
    pub stripe: bool,
}

#[derive(Deserialize)]
pub struct Packs {
    pub providers: Providers,
    pub packs: Vec<Pack>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pack {
    pub id: String,
    pub label: String,
    pub coins: u32,
    pub bonus_coins: u32,
    pub thb_satang: u32,
    pub usd_cents: u32,
}

#[derive(Deserialize)]
pub struct Plan {
    pub providers: Providers,
    pub plan: Benefits,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Benefits {
    pub monthly_coins_grant: u32,
    pub price_thb_satang: u32,
    pub price_usd_cents: u32,
    pub all_themes_free: bool,
}

#[derive(Deserialize)]
pub struct Membership {
    pub active: bool,
    pub tier: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub id: String,
    pub status: String,
    pub provider: String,
    pub coins_amount: u32,
    pub created_at: String,
}

pub fn packs() -> Result<Packs> {
    get("/payments/packs", None)
}
pub fn plan() -> Result<Plan> {
    get("/payments/plus/plan", None)
}
pub fn plus(token: &str) -> Result<Membership> {
    #[derive(Deserialize)]
    struct Status {
        membership: Membership,
    }
    get::<Status>("/social/plus", Some(token)).map(|r| r.membership)
}
pub fn orders(token: &str) -> Result<Vec<Order>> {
    #[derive(Deserialize)]
    struct History {
        orders: Vec<Order>,
    }
    get::<History>("/payments/orders", Some(token)).map(|r| r.orders)
}

#[derive(Clone, Copy)]
pub enum Provider {
    PromptPay,
    Stripe,
}
impl Provider {
    pub fn currency(self) -> &'static str {
        match self {
            Self::PromptPay => "THB",
            Self::Stripe => "USD",
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Self::PromptPay => "promptpay",
            Self::Stripe => "stripe",
        }
    }
}
pub fn checkout(token: &str, pack: Option<&str>, provider: Provider) -> Result<Order> {
    #[derive(Deserialize)]
    struct Response {
        order: Order,
    }
    let mut body = json!({"provider":provider.name(),"currency":provider.currency()});
    let path = if let Some(id) = pack {
        body["packId"] = json!(id);
        "/payments/checkout"
    } else {
        "/payments/plus/checkout"
    };
    post::<Response>(path, Some(token), body).map(|r| r.order)
}
pub fn cancel_plus(token: &str) -> Result<()> {
    post::<Value>("/payments/plus/cancel", Some(token), json!({})).map(drop)
}
