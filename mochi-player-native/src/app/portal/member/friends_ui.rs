use super::{controls, label, App, Resource};
use crate::api::social;
use crate::app::portal::Page;
use eframe::egui::{TextEdit, Ui};
use social::{Direction, FriendAction};

impl App {
    pub(super) fn friends_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let Some(token) = member.token() else {
            return;
        };
        let busy = member.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            member.social.friends = Resource::default();
        }
        let auth = token.clone();
        member
            .social
            .friends
            .ensure(ui.ctx(), move || social::friends(&auth));

        let mut pick = None;
        let mut chat = None;
        let mut action = None;
        let mut pending_remove = None;
        let mut enable_requests = false;
        if let Some(state) = member.social.friends.read(ui) {
            if let Some(requests) = &state.requests {
                enable_requests = true;
                for direction in [Direction::Incoming, Direction::Outgoing] {
                    let mut empty = true;
                    let title = if direction == Direction::Incoming {
                        l.incoming()
                    } else {
                        l.outgoing()
                    };
                    for request in requests
                        .iter()
                        .filter(|request| request.direction == direction)
                    {
                        if empty {
                            label(ui, title);
                            empty = false;
                        }
                        ui.horizontal_wrapped(|ui| {
                            let name = request.display_name.as_deref().unwrap_or(&request.username);
                            if ui.button(name).clicked() {
                                pick = Some(request.peer_id.clone());
                            }
                            if direction == Direction::Incoming {
                                if controls(ui, !busy, l.accept()) {
                                    action = Some(FriendAction::Accept(request.id.clone()));
                                }
                                if controls(ui, !busy, l.decline()) {
                                    action = Some(FriendAction::Decline(request.id.clone()));
                                }
                            } else if controls(ui, !busy, l.withdraw()) {
                                action = Some(FriendAction::Cancel(request.id.clone()));
                            }
                        });
                    }
                }
            } else {
                ui.label(l.no_requests());
            }
            ui.add_space(10.0);
            label(ui, l.friends());
            if state.friends.is_empty() {
                ui.label(l.empty_friends());
            }
            for friend in &state.friends {
                ui.push_id(&friend.id, |ui| {
                    ui.horizontal_wrapped(|ui| {
                        if ui.button(friend.name()).clicked() {
                            pick = Some(friend.id.clone());
                        }
                        ui.small(format!("@{}", friend.username));
                        if let Some(status) = friend
                            .current_game_title
                            .as_ref()
                            .or(friend.presence.as_ref())
                        {
                            ui.small(status);
                        }
                        if controls(ui, !busy, l.message()) {
                            chat = Some(friend.id.clone());
                        }
                        if controls(ui, !busy, l.remove()) {
                            pending_remove = Some((friend.id.clone(), friend.name().into()));
                        }
                    })
                });
            }
        }
        if let Some(candidate) = pending_remove {
            member.social.remove = Some(candidate);
        }
        if let Some((id, name)) = member.social.remove.clone() {
            ui.label(l.remove_question().replace("{name}", &name));
            ui.horizontal_wrapped(|ui| {
                if controls(ui, !busy, l.remove_confirm()) {
                    action = Some(FriendAction::Remove(id));
                    member.social.remove = None;
                }
                if ui.button(l.cancel()).clicked() {
                    member.social.remove = None;
                }
            });
        }

        ui.add_space(14.0);
        label(ui, l.players());
        ui.add(
            TextEdit::singleline(&mut member.social.query)
                .hint_text(l.profile_hint())
                .char_limit(96),
        );
        if controls(ui, !member.social.query.trim().is_empty(), l.search()) {
            let auth = token.clone();
            let query = member.social.query.trim().to_owned();
            member
                .social
                .results
                .request(ui.ctx(), move || social::search(&auth, &query));
        }
        if member.social.results.cached().is_some() || member.social.results.is_pending() {
            let state = member.social.friends.value();
            if let Some(players) = member.social.results.read(ui) {
                if players.is_empty() {
                    ui.label(l.no_players());
                }
                for player in players {
                    let known = state.is_some_and(|state| {
                        state.friends.iter().any(|friend| friend.id == player.id)
                            || state.requests.as_ref().is_some_and(|requests| {
                                requests.iter().any(|request| request.peer_id == player.id)
                            })
                    });
                    let is_self = member
                        .session
                        .as_ref()
                        .is_some_and(|session| session.user.id == player.id);
                    ui.push_id(&player.id, |ui| {
                        ui.horizontal_wrapped(|ui| {
                            if ui.button(player.name()).clicked() {
                                pick = Some(player.id.clone());
                            }
                            ui.small(format!("@{} · #{}", player.username, player.numeric_id));
                            if !known
                                && !is_self
                                && enable_requests
                                && controls(ui, !busy, l.request())
                            {
                                action = Some(FriendAction::Request(player.id.clone()));
                            }
                        })
                    });
                }
            }
        }
        if let Some(action) = action {
            member.submit_friend_action(ui.ctx(), action);
        }
        if let Some(id) = chat {
            self.portal.goto(Page::Messages);
            self.portal.member.open_chat(id);
            return;
        }
        if let Some(id) = pick {
            self.portal.open_profile(id);
        }
    }
}
