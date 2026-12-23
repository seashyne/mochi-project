use super::{home::section, Game, Page, Palette, Portal};
use crate::api::account::User;
use eframe::egui::{self, Align2, FontId, Rect, RichText, Sense, Ui};

impl Portal {
    pub(super) fn home_social(
        &mut self,
        ui: &mut Ui,
        theme: &Palette,
        mobile: bool,
        games: &[Game],
    ) {
        let l = crate::app::language::lang(ui);
        let incoming = self.member.badge(Page::Friends);
        if section(ui, l.friends(), l.view_all(), theme) {
            self.goto(Page::Friends);
            return;
        }
        if incoming > 0
            && ui
                .button(format!("{}  ·  {incoming}", l.incoming()))
                .clicked()
        {
            self.goto(Page::Friends);
            return;
        }
        let Some(result) = self.member.home_friends() else {
            ui.spinner();
            return;
        };
        let friends = match result {
            Ok(list) => list,
            Err(error) => {
                ui.label(error.to_string());
                return;
            }
        };
        let online = |user: &&User| matches!(user.presence.as_deref(), Some("online" | "in_game"));
        let count = friends.iter().filter(online).count();
        if friends.is_empty() {
            if ui.button(l.players()).clicked() {
                self.goto(Page::Friends);
            }
            return;
        }
        ui.label(RichText::new(format!("{count} {}", l.online())).color(theme.quiet));
        let mut pick = None;
        let mut selected = None;
        let mut entries: Vec<_> = friends.iter().collect();
        entries.sort_by_key(|user| !online(user));
        let mut render = |ui: &mut Ui, user: &User| {
            let (rect, response) = ui.allocate_exact_size(
                egui::vec2(if mobile { 155. } else { ui.available_width() }, 58.),
                Sense::click(),
            );
            let painter = ui.painter();
            painter.rect_filled(
                rect,
                11.,
                if response.hovered() {
                    theme.raised
                } else {
                    theme.card
                },
            );
            let center = rect.left_center() + egui::vec2(27., 0.);
            let image = user
                .avatar_url
                .as_deref()
                .filter(|_| ui.is_rect_visible(rect))
                .and_then(|url| self.thumbnails.fetch(ui.ctx(), url));
            if let Some(texture) = image {
                egui::Image::new(&texture)
                    .corner_radius(18.)
                    .paint_at(ui, Rect::from_center_size(center, egui::Vec2::splat(36.)));
            } else {
                painter.circle_filled(center, 18., theme.raised);
                painter.text(
                    center,
                    Align2::CENTER_CENTER,
                    user.name().chars().next().unwrap_or('?'),
                    FontId::proportional(16.),
                    theme.accent,
                );
            }
            if online(&user) {
                painter.circle_filled(
                    center + egui::vec2(13., 13.),
                    5.,
                    egui::Color32::from_rgb(30, 185, 130),
                );
            }
            let text = painter.with_clip_rect(rect.shrink(5.).intersect(ui.clip_rect()));
            let pos = center + egui::vec2(26., -9.);
            text.text(
                pos,
                Align2::LEFT_CENTER,
                user.name(),
                FontId::proportional(14.),
                theme.text,
            );
            text.text(
                pos + egui::vec2(0., 19.),
                Align2::LEFT_CENTER,
                user.current_game_title
                    .as_deref()
                    .or(user.presence.as_deref())
                    .unwrap_or(""),
                FontId::proportional(12.),
                theme.quiet,
            );
            if response
                .on_hover_cursor(egui::CursorIcon::PointingHand)
                .clicked()
            {
                pick = Some(user.id.clone());
            }
            if !mobile && user.presence.as_deref() == Some("in_game") {
                if let Some(game) = games
                    .iter()
                    .find(|game| Some(&game.id) == user.current_game_id.as_ref())
                {
                    if ui.link(l.details()).clicked() {
                        selected = Some(game.clone());
                    }
                }
            }
        };
        if mobile {
            egui::ScrollArea::horizontal()
                .id_salt("friends")
                .show(ui, |ui| {
                    ui.horizontal(|ui| {
                        for user in entries.iter().take(20) {
                            render(ui, user);
                        }
                    });
                });
        } else {
            for user in entries.iter().take(4) {
                render(ui, user);
            }
        }
        if let Some(id) = pick {
            self.open_profile(id);
        }
        if let Some(game) = selected {
            self.detail = Some(game);
        }
    }
}
