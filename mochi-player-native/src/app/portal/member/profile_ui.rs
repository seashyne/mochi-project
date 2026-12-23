use super::{controls, label, App, Resource};
use crate::api::{account, avatar, social::FriendAction};
use eframe::egui::{self, TextEdit, Ui};

#[derive(Default)]
pub(super) struct State {
    pub(super) query: String,
    pub(super) id: Option<String>,
    pub(super) details: Resource<account::Profile>,
    pub(super) avatar: Resource<avatar::Fields>,
}

impl State {
    pub(super) fn clear_selection(&mut self) {
        self.id = None;
        self.details = Resource::default();
        self.avatar = Resource::default();
    }
}

impl super::Member {
    pub(in crate::app::portal) fn select_profile(&mut self, id: String) {
        self.profile.clear_selection();
        self.profile.id = Some(id);
    }
    pub(in crate::app::portal) fn profile_id(&self) -> Option<&str> {
        self.profile.id.as_deref()
    }
}

impl App {
    pub(super) fn profile_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let busy = member.action.is_pending();
        if member.profile.id.is_none() {
            ui.label(l.profile_intro());
            ui.add_space(6.);
            let input = ui.add(
                TextEdit::singleline(&mut member.profile.query)
                    .hint_text(l.profile_hint())
                    .char_limit(96)
                    .desired_width(ui.available_width().min(380.)),
            );
            let id = member
                .profile
                .query
                .trim()
                .trim_start_matches(['#', '@'])
                .trim();
            let enter = input.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter));
            if (controls(ui, !id.is_empty(), l.open_profile()) || enter) && !id.is_empty() {
                let id = id.to_owned();
                self.portal.open_profile(id);
            }
            return;
        }
        if let Some(id) = member.profile.id.clone() {
            if controls(ui, true, l.back()) {
                self.portal.close_profile();
                return;
            }
            member
                .profile
                .details
                .ensure(ui.ctx(), move || account::profile(&id));
            let mut chat = None;
            let mut invite = None;
            if let Some(profile) = member.profile.details.read(ui) {
                let user = &profile.user;
                label(ui, user.name());
                ui.label(format!("@{} · #{}", user.username, user.numeric_id));
                if let Some(url) = &user.avatar_url {
                    if let Some(avatar) = self.portal.thumbnails.fetch(ui.ctx(), url) {
                        ui.add(
                            egui::Image::new(&avatar)
                                .fit_to_exact_size(egui::vec2(72.0, 72.0))
                                .corner_radius(12.0),
                        );
                    }
                }
                if let Some(status) = user.current_game_title.as_ref().or(user.presence.as_ref()) {
                    ui.small(status);
                }
                if member
                    .session
                    .as_ref()
                    .is_some_and(|s| s.user.id != user.id)
                {
                    ui.horizontal_wrapped(|ui| {
                        if controls(ui, !busy, l.message()) {
                            chat = Some(user.id.clone());
                        }
                        if let Some(Ok(state)) = member.social.friends.cached() {
                            if state.friends.iter().any(|f| f.id == user.id) {
                                ui.label(l.friends());
                            } else if let Some(requests) = &state.requests {
                                if requests.iter().any(|r| r.peer_id == user.id) {
                                    ui.label(l.pending());
                                } else if controls(ui, !busy, l.request()) {
                                    invite = Some(user.id.clone());
                                }
                            }
                        }
                    });
                }
                let uid = user.id.clone();
                member
                    .profile
                    .avatar
                    .ensure(ui.ctx(), move || avatar::public(&uid));
                member.outfit.assets.ensure(ui.ctx(), avatar::assets);
                if let Some(fields) = member.profile.avatar.read(ui) {
                    let assets = member
                        .outfit
                        .assets
                        .data()
                        .and_then(|r| r.as_ref().ok())
                        .map(Vec::as_slice)
                        .unwrap_or_default();
                    super::avatar_ui::preview(ui, fields, None, assets, &mut member.outfit.angle);
                }
                ui.add_space(13.0);
                label(ui, l.published());
                let mut has_worlds = false;
                for game in profile.games.iter().filter(|game| game.public()) {
                    has_worlds = true;
                    ui.horizontal_wrapped(|ui| {
                        if controls(ui, true, &game.title) {
                            self.portal.detail = Some(game.clone());
                            self.notice = None;
                        }
                        if let Some(count) = self.portal.counts.visible(ui.ctx(), &game.id) {
                            ui.small(format!("{count} {}", l.playing()));
                        }
                    });
                }
                if !has_worlds {
                    ui.label(l.no_published());
                }
            }
            if let Some(id) = invite {
                member.submit_friend_action(ui.ctx(), FriendAction::Request(id));
            }
            if let Some(id) = chat {
                self.portal.goto(super::Page::Messages);
                self.portal.member.open_chat(id);
                return;
            }
            if ui.button(l.refresh()).clicked() {
                member.profile.details = Resource::default();
                member.profile.avatar = Resource::default();
            }
        }
    }
}
