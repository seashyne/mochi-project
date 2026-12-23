//! Requests, the inbox and their badges share the same server snapshots.
use super::{Effect, Member, Page, Resource};
use crate::api::{self, social};
use eframe::egui::Context;
use std::time::{Duration, Instant};

#[derive(Default)]
pub(super) struct State {
    pub(super) refreshed_at: Option<Instant>,
    pub(super) friends: Resource<social::Friends>,
    pub(super) query: String,
    pub(super) results: Resource<Vec<social::Player>>,
    pub(super) remove: Option<(String, String)>,
    pub(super) inbox: Resource<Vec<social::Thread>>,
    pub(super) peer: Option<String>,
    pub(super) recipient: String,
    pub(super) message: String,
}

impl Member {
    pub(super) fn submit_friend_action(&mut self, ctx: &Context, action: social::FriendAction) {
        let Some(token) = self.token() else {
            return;
        };
        self.begin(ctx, move || {
            social::friend_action(&token, action).map(|()| Effect::Friends)
        });
    }
    pub(super) fn reload_friends(&mut self, ctx: &Context) {
        if let Some(token) = self.token() {
            self.social
                .friends
                .request(ctx, move || social::friends(&token));
        }
    }
    pub(super) fn reload_inbox(&mut self, ctx: &Context) {
        if let Some(token) = self.token() {
            self.social
                .inbox
                .request(ctx, move || social::inbox(&token));
        }
    }

    pub(in crate::app::portal) fn sync_social(&mut self, ctx: &Context) {
        let Some(session) = self.session.as_ref() else {
            return;
        };
        let interval = Duration::from_secs(40);
        let last = self.social.refreshed_at;
        if last.is_none_or(|time| time.elapsed() >= interval) {
            self.social.refreshed_at = Some(Instant::now());
            let token = session.token.clone();
            self.social
                .friends
                .refresh(ctx, move || social::friends(&token));
            let token = session.token.clone();
            self.social
                .inbox
                .refresh(ctx, move || social::inbox(&token));
        }
        ctx.request_repaint_after(
            interval.saturating_sub(
                self.social
                    .refreshed_at
                    .map_or(Duration::ZERO, |t| t.elapsed()),
            ),
        );
    }

    pub(in crate::app::portal) fn badge(&self, page: Page) -> u32 {
        match page {
            Page::Friends => self
                .social
                .friends
                .value()
                .and_then(|s| s.requests.as_ref())
                .map_or(0, |items| {
                    items
                        .iter()
                        .filter(|request| request.direction == social::Direction::Incoming)
                        .count() as u32
                }),
            Page::Messages => self.social.inbox.value().map_or(0, |list| {
                list.iter()
                    .fold(0u32, |n, thread| n.saturating_add(thread.unread))
            }),
            _ => 0,
        }
    }

    pub(in crate::app::portal) fn home_friends(
        &self,
    ) -> Option<Result<&[social::Player], &api::Error>> {
        self.social
            .friends
            .cached()
            .map(|r| r.as_ref().map(|s| s.friends.as_slice()))
    }
    pub(super) fn open_chat(&mut self, id: String) {
        if self.social.peer.as_deref() != Some(&id) {
            self.social.message.clear();
        }
        self.social.peer = Some(id.clone());
        self.social.recipient = id;
    }
}
