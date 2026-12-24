//! เก็บสถานะตามฟีเจอร์ ดูการเปิดหน้าใน pages.rs และผลการเขียน API ใน actions.rs
mod account_ui;
mod actions;
mod avatar_ui;
mod collection_ui;
mod community_ui;
#[cfg(test)]
mod contract;
mod friends_ui;
mod login;
mod login_fields;
mod messages_ui;
mod pages;
mod payments_ui;
mod profile_ui;
mod resource;
mod social;
mod trade_ui;
mod widgets;
mod world_info;

use super::{App, Page};
use crate::api::{account, avatar};
use actions::Effect;
use eframe::egui::Context;
use resource::Resource;
pub(super) use widgets::panel;
use widgets::{confirm, controls, label};
pub(super) use world_info::Counts;

#[derive(Default)]
pub(super) struct Member {
    session: Option<account::Session>,
    action: Resource<Effect>,
    feedback: Option<String>,
    account: account_ui::State,
    profile: profile_ui::State,
    social: social::State,
    outfit: avatar_ui::State,
    collection: collection_ui::State,
    trade: trade_ui::State,
    billing: payments_ui::State,
    community: community_ui::State,
    world: world_info::State,
}

impl Member {
    pub(super) fn token(&self) -> Option<String> {
        self.session.as_ref().map(|session| session.token.clone())
    }

    pub(super) fn signed_in(&self) -> bool {
        self.session.is_some()
    }

    pub(super) fn name(&self) -> Option<&str> {
        self.session.as_ref().map(|session| session.user.name())
    }

    pub(super) fn look(&self) -> crate::render::Look<'_> {
        crate::render::Look::new(
            self.outfit.saved.value(),
            None,
            self.outfit
                .assets
                .value()
                .map(Vec::as_slice)
                .unwrap_or_default(),
        )
    }

    pub(super) fn poll(&mut self, ctx: &Context) {
        self.finish_action(ctx);
        let Some(session) = self.session.as_ref() else {
            return;
        };
        if self.outfit.saved.cached().is_none() && !self.outfit.saved.is_pending() {
            let token = session.token.clone();
            self.outfit
                .saved
                .request(ctx, move || avatar::current(&token));
        }
        self.outfit.assets.ensure(ctx, avatar::assets);
        self.outfit.saved.data();
        self.outfit.assets.data();
        self.social.friends.data();
        self.social.inbox.data();
        if self.session_expired() {
            *self = Member {
                feedback: Some(
                    crate::app::language::Language::current(ctx)
                        .expired()
                        .into(),
                ),
                ..Default::default()
            };
            ctx.request_repaint();
        }
    }

    fn session_expired(&self) -> bool {
        self.account.devices.expired()
            || self.outfit.saved.expired()
            || self.social.friends.expired()
            || self.social.inbox.expired()
            || self.collection.owned.expired()
            || self.collection.wallet.expired()
            || self.billing.orders.expired()
            || self.trade.offers.expired()
            || self.billing.plus.expired()
            || self.collection.ledger.expired()
    }

    /// Leave the shared caches intact. Secrets and confirmations belong to one view.
    pub(super) fn reset_view(&mut self) {
        self.account.clear_secrets();
        self.collection.query.clear();
        self.world = Default::default();
        self.trade.review = None;
        self.billing.confirmation = None;
        self.profile.clear_selection();
        self.collection.pending_purchase = None;
        self.social.remove = None;
        self.feedback = None;
    }

    pub(super) fn login_busy(&self) -> bool {
        self.action.is_pending()
    }

    pub(super) fn dismiss_login(&mut self) {
        self.account.clear_secrets();
        self.account.login_name.clear();
        self.feedback = None;
    }

    pub(super) fn start_registration(&mut self) {
        self.account.register = true;
        self.account.use_code = false;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn navigating_away_clears_private_fields_and_pending_confirmations() {
        let mut member = Member::default();
        member.start_registration();
        member.account.password = "test".into();
        member.account.show_password = true;
        member.account.code = "123456".into();
        member.social.remove = Some(("id".into(), "name".into()));
        member.social.query = "name".into();
        member.reset_view();
        assert!(!member.account.register);
        assert!(!member.account.show_password);
        assert!(member.account.password.is_empty() && member.account.code.is_empty());
        assert!(member.social.remove.is_none());
        assert_eq!(member.social.query, "name");
    }
}
