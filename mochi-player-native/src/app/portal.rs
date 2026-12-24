mod art;
mod auth;
mod brand;
mod cards;
mod home;
mod home_friends;
mod member;
pub(super) mod motion;
mod navigation;
mod page;
mod settings;
mod shell;
mod theme;
mod thumbnails;
pub(super) mod typography;
mod worlds;

use super::{background, App};
use crate::catalog::Game;
use auth::LoginOrigin;
use eframe::egui::{self, Context, Rect, Ui};
use page::Page;
use std::path::PathBuf;
use theme::Palette;

pub(super) struct Portal {
    page: Page,
    transition: motion::Transition,
    login: Option<LoginOrigin>,
    profile_origin: Option<(Page, Option<Game>, Option<String>)>,
    member: member::Member,
    counts: member::Counts,
    query: String,
    pub(super) appearance: theme::Appearance,
    art: art::Art,
    thumbnails: thumbnails::Thumbnails,
    detail: Option<Game>,
}

impl Portal {
    pub(super) fn new(ctx: &Context, directory: Option<PathBuf>) -> Self {
        typography::install(ctx);
        let appearance = theme::Appearance::new(directory);
        Palette::new(appearance.light).apply(ctx, appearance.light);
        Self {
            page: Page::Home,
            transition: Default::default(),
            login: Some(LoginOrigin::Launch),
            profile_origin: None,
            member: member::Member::default(),
            counts: member::Counts::default(),
            query: String::new(),
            appearance,
            art: art::Art::load(ctx),
            thumbnails: thumbnails::Thumbnails::default(),
            detail: None,
        }
    }

    pub(super) fn poll(&mut self, ctx: &Context) {
        let was_signed_in = self.member.signed_in();
        self.member.poll(ctx);
        self.counts.poll();
        if !was_signed_in && self.member.signed_in() {
            self.login = None;
        }
        if was_signed_in && !self.member.signed_in() {
            self.profile_origin = None;
            self.appearance.clear_preset(ctx);
            if self.page == Page::Account {
                self.page = Page::Home;
                self.login = Some(LoginOrigin::Launch);
            } else {
                self.login = Some(LoginOrigin::Portal);
            }
        }
    }

    pub(super) fn room_token(&self) -> Option<String> {
        self.member.token()
    }

    pub(super) fn player_name(&self) -> &str {
        self.member.name().unwrap_or("Guest")
    }

    pub(super) fn look(&self) -> crate::render::Look<'_> {
        self.member.look()
    }
    /// Keep the caller, including a world opened from someone's profile.
    fn open_profile(&mut self, id: String) {
        let origin = (
            self.page,
            self.detail.take(),
            self.member.profile_id().map(str::to_owned),
        );
        self.goto(Page::Players);
        self.profile_origin = Some(origin);
        self.member.select_profile(id);
    }

    fn close_profile(&mut self) {
        let (page, detail, profile) =
            self.profile_origin
                .take()
                .unwrap_or((Page::Players, None, None));
        self.goto(page);
        if let Some(id) = profile {
            self.member.select_profile(id);
        }
        self.detail = detail;
    }

    fn goto(&mut self, page: Page) {
        if page == Page::Account && !self.member.signed_in() {
            // Leave the page, game and profile history underneath the sign-in screen intact.
            self.login = Some(LoginOrigin::Portal);
            return;
        }
        self.profile_origin = None;
        self.login = None;
        self.member.reset_view();
        self.page = page;
        self.detail = None;
    }
}

impl App {
    pub(super) fn portal(&mut self, ui: &mut Ui) {
        let area = self.controls_rect(ui);
        self.preferences.language.install(ui.ctx());
        if let Some(origin) = self.portal.login {
            self.login_screen(ui, area, origin);
            return;
        }
        let compact = cfg!(target_os = "android") || area.width() < 680.0;
        self.portal.member.sync_social(ui.ctx());
        self.portal.thumbnails.poll(ui.ctx());
        let theme = self.portal.appearance.palette();
        let short = compact && area.height() < 520.;
        let header = Rect::from_min_size(
            area.min,
            egui::vec2(
                area.width(),
                if short {
                    48.
                } else if compact {
                    58.0
                } else {
                    62.0
                },
            ),
        );
        let rail_width = if compact { 0.0 } else { 198.0 };
        let content = Rect::from_min_max(
            header.left_bottom() + egui::vec2(rail_width, 0.0),
            area.right_bottom() - egui::vec2(0.0, if compact { 64.0 } else { 0.0 }),
        );
        ui.painter().rect_filled(area, 0.0, theme.bg);
        self.portal_header(ui, header, &theme, compact);
        self.portal_navigation(ui, content, area, &theme, compact);
        let page_id = (
            self.portal.page,
            self.portal.member.signed_in(),
            self.portal.member.profile_id().map(str::to_owned),
            self.portal.detail.as_ref().map(|game| game.id.clone()),
        );
        let route = egui::Id::unique(page_id);
        ui.scope_builder(egui::UiBuilder::new().max_rect(content), |ui| {
            ui.set_clip_rect(content);
            egui::ScrollArea::vertical()
                .id_salt(route)
                .auto_shrink([false; 2])
                .show(ui, |ui| {
                    egui::Frame::new()
                        .inner_margin(if short {
                            8
                        } else if compact {
                            14
                        } else {
                            24
                        })
                        .show(ui, |ui| {
                            self.portal.transition.enter(ui, route);
                            if let Some(game) = self.portal.detail.clone() {
                                self.portal_detail(ui, &game, &theme);
                            } else {
                                match self.portal.page {
                                    Page::Home => self.home(ui, &theme, compact),
                                    Page::Explore => self.portal_worlds(ui, &theme, compact),
                                    Page::Settings => self.portal_settings(ui, &theme),
                                    Page::More => self.portal_more(ui, &theme, compact),
                                    page => self.portal_member(ui, page),
                                }
                            }
                        });
                });
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returning_from_a_creator_restores_the_game_and_its_origin() {
        let ctx = Context::default();
        let mut portal = Portal::new(&ctx, None);
        portal.goto(Page::Explore);
        let game: Game =
            serde_json::from_str(r#"{"id":"g","title":"World","status":"published"}"#).unwrap();
        portal.detail = Some(game);
        portal.open_profile("author".into());
        assert!(portal.detail.is_none());
        assert_eq!(portal.member.profile_id(), Some("author"));
        portal.close_profile();
        assert_eq!(portal.page, Page::Explore);
        assert_eq!(portal.detail.as_ref().unwrap().id, "g");
        assert_eq!(portal.member.profile_id(), None);
        portal.open_profile("author".into());
        portal.goto(Page::Players);
        assert!(portal.profile_origin.is_none() && portal.member.profile_id().is_none());
    }
}
