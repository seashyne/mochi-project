//! One write at a time. A successful response updates only the affected caches.
use super::{Member, Resource};
use crate::api::{self, account, avatar, games, payments};
use eframe::egui::Context;

pub(super) enum Effect {
    Session(account::Session),
    Engagement(String, games::Engagement),
    Avatar(avatar::Fields),
    Trade(bool),
    Order(payments::Order),
    Cancelled,
    CreatedGroup,
    CodeSent,
    SignedOut(bool),
    Rename(account::User),
    Friends,
    Message(String),
    PasswordChanged,
    DeviceRemoved,
    ReadMessage,
    Groups,
    News,
    Purchase,
}

impl Member {
    pub(super) fn begin(
        &mut self,
        ctx: &Context,
        operation: impl FnOnce() -> api::Result<Effect> + Send + 'static,
    ) {
        if self.action.is_pending() {
            return;
        }
        self.feedback = None;
        self.action.request(ctx, operation);
    }

    pub(super) fn finish_action(&mut self, ctx: &Context) {
        let l = crate::app::language::Language::current(ctx);
        let Some(result) = self.action.take_result() else {
            return;
        };
        match result {
            Ok(Effect::Session(session)) => {
                // The public profile belongs to the page that opened the login screen.
                let profile = std::mem::take(&mut self.profile);
                *self = Member {
                    session: Some(session),
                    profile,
                    ..Default::default()
                };
            }
            Ok(Effect::Engagement(id, result)) => {
                if self.world.id == id {
                    self.world.engagement = Resource::ready(result);
                }
            }
            Ok(Effect::Avatar(fields)) => {
                self.outfit.saved = Resource::ready(fields);
                self.outfit.edits.clear();
                self.feedback = Some(l.saved_avatar().into());
            }
            Ok(Effect::Trade(sent)) => {
                if sent {
                    self.trade.note.clear();
                    self.trade.recipient.clear();
                    self.trade.item.clear();
                }
                self.trade.offers = Resource::default();
                self.collection.owned = Resource::default();
                self.feedback = Some(l.updated_trade().into());
            }
            Ok(Effect::Order(order)) => {
                self.billing.orders = Resource::default();
                self.feedback = Some(format!("{} {} · {}", l.order(), order.id, order.status));
            }
            Ok(Effect::Cancelled) => {
                self.billing.plus = Resource::default();
                self.feedback = Some(l.cancelled().into());
            }
            Ok(Effect::CreatedGroup) => {
                self.community.groups = Resource::default();
                self.community.name.clear();
                self.community.description.clear();
                self.feedback = Some(l.created().into());
            }
            Ok(Effect::CodeSent) => {
                self.account.code_sent = true;
                self.feedback = Some(l.sent_code().into());
            }
            Ok(Effect::SignedOut(revoked)) => {
                *self = Member::default();
                if !revoked {
                    self.feedback = Some(l.local_logout().into());
                }
            }
            Ok(Effect::DeviceRemoved) => {
                self.account.devices = Resource::default();
                self.feedback = Some(l.revoked().into());
            }
            Ok(Effect::PasswordChanged) => {
                self.feedback = Some(l.changed().into());
            }
            Ok(Effect::Rename(user)) => {
                if let Some(session) = &mut self.session {
                    session.user = user;
                }
                self.account.display_name.clear();
                self.profile.details = Resource::default();
                self.feedback = Some(l.renamed().into());
            }
            Ok(Effect::Friends) => {
                self.reload_friends(ctx);
                self.feedback = Some(l.friend_updated().into());
            }
            Ok(Effect::Message(id)) => {
                self.open_chat(id);
                self.feedback = Some(l.sent().into());
                self.social.message.clear();
                self.reload_inbox(ctx);
            }
            Ok(Effect::ReadMessage) => self.reload_inbox(ctx),
            Ok(Effect::Groups) => self.community.groups = Resource::default(),
            Ok(Effect::News) => self.community.news = Resource::default(),
            Ok(Effect::Purchase) => {
                self.collection.owned = Resource::default();
                self.collection.wallet = Resource::default();
                self.collection.ledger = Resource::default();
                self.collection.pending_purchase = None;
                self.feedback = Some(l.purchased().into());
            }
            Err(error) if error.status == Some(401) && self.session.is_some() => {
                *self = Member {
                    feedback: Some(error.to_string()),
                    ..Default::default()
                };
            }
            Err(error) => {
                if error.status == Some(409) {
                    self.reload_friends(ctx);
                }
                self.feedback = Some(error.to_string());
            }
        }
    }
}
