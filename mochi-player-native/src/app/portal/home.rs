use super::{art, cards, navigation, App, Game, Page, Palette, Portal};

use eframe::egui::{self, Align2, FontId, Rect, RichText, Sense, Stroke, Ui};

impl App {
    pub(super) fn home(&mut self, ui: &mut Ui, theme: &Palette, compact: bool) {
        let member = self.portal.member.signed_in();
        let short = ui.ctx().content_rect().height() < 540.;
        let mobile = (compact && !short) || ui.available_width() < 650.;
        if !short && (!member || !mobile) && self.portal.art.hero(ui, mobile, member) {
            if member {
                self.portal.goto(Page::Explore);
            } else {
                self.portal.goto(Page::Account);
                self.portal.member.start_registration();
            }
            return;
        }
        if let Some(error) = self.notice.as_ref() {
            ui.label(error);
        }
        if mobile {
            if member {
                self.portal.home_social(
                    ui,
                    theme,
                    true,
                    self.catalog
                        .as_ref()
                        .and_then(|r| r.as_deref().ok())
                        .unwrap_or_default(),
                );
            }
            ui.add_space(10.);
            self.home_games(ui, theme, true);
            ui.add_space(10.);
            self.portal.home_links(ui, theme, true);
        } else {
            if !short {
                ui.add_space(12.);
            }
            let available = ui.available_width();
            let right = (available * 0.31).clamp(214., 325.);
            ui.horizontal_top(|ui| {
                ui.allocate_ui(egui::vec2(available - right - 18., 1.), |ui| {
                    ui.vertical(|ui| {
                        ui.set_width(available - right - 18.);
                        self.home_games(ui, theme, false);
                    })
                });
                ui.add_space(10.);
                ui.vertical(|ui| {
                    ui.set_width(right);
                    if member {
                        self.portal.home_social(
                            ui,
                            theme,
                            false,
                            self.catalog
                                .as_ref()
                                .and_then(|r| r.as_deref().ok())
                                .unwrap_or_default(),
                        );
                    } else {
                        self.portal.home_links(ui, theme, false);
                    }
                });
            });
        }
    }

    fn home_games(&mut self, ui: &mut Ui, theme: &Palette, mobile: bool) {
        let l = crate::app::language::lang(ui);
        if section(ui, l.worlds(), l.view_all(), theme) {
            self.portal.goto(Page::Explore);
            return;
        }
        let games = match self.catalog.as_ref() {
            None => {
                ui.spinner();
                return;
            }
            Some(Err(_)) => {
                ui.label(l.catalog_failed());
                if ui.button(l.retry()).clicked() {
                    self.reload_games(ui.ctx());
                }
                return;
            }
            Some(Ok(games)) => games,
        };
        if games.is_empty() {
            ui.label(l.empty_catalog());
            return;
        }
        let mut inspect = None;
        let columns = if mobile && ui.available_width() >= 308. {
            2
        } else {
            1
        };
        for row in games[..games.len().min(8)].chunks(columns) {
            ui.columns(columns, |cells| {
                for (cell, game) in cells.iter_mut().zip(row) {
                    if self.portal.home_game(cell, game, theme, mobile) {
                        inspect = Some(game.clone());
                    }
                }
            });
        }
        if let Some(game) = inspect {
            self.portal.detail = Some(game);
            self.notice = None;
        }
    }
    pub(super) fn reload_games(&mut self, ctx: &egui::Context) {
        self.catalog = None;
        self.catalog_job = super::background(ctx, crate::catalog::list);
        self.portal.counts = Default::default();
    }
}

pub(super) fn section(ui: &mut Ui, title: &str, action: &str, theme: &Palette) -> bool {
    ui.horizontal(|ui| {
        ui.label(super::typography::title(title, 20.));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            ui.link(RichText::new(action).color(theme.accent)).clicked()
        })
        .inner
    })
    .inner
}

impl Portal {
    fn home_links(&mut self, ui: &mut Ui, theme: &Palette, mobile: bool) {
        let l = crate::app::language::lang(ui);
        ui.horizontal(|ui| {
            ui.set_min_height(34.);
            ui.label(super::typography::title(
                if mobile { l.shortcuts() } else { l.discover() },
                20.,
            ));
        });
        let pages = if mobile {
            [Page::Avatar, Page::Players, Page::Market]
        } else {
            [Page::Players, Page::Themes, Page::News]
        };
        let columns = if mobile { 3 } else { 1 };
        for row in pages.chunks(columns) {
            ui.columns(columns, |cells| {
                for (&page, cell) in row.iter().zip(cells) {
                    let (rect, _) = cell.allocate_exact_size(
                        egui::vec2(cell.available_width(), if mobile { 56. } else { 48. }),
                        Sense::hover(),
                    );
                    cell.painter().rect_filled(rect, 12., theme.card);
                    if navigation::item(cell, rect, page, false, mobile, theme) {
                        self.goto(page);
                    }
                }
            });
        }
    }

    fn home_game(&mut self, ui: &mut Ui, game: &Game, theme: &Palette, mobile: bool) -> bool {
        let l = crate::app::language::lang(ui);
        let width = ui.available_width();
        let height = if mobile { 200. } else { 96. };
        let (rect, _) = ui.allocate_exact_size(egui::vec2(width, height), Sense::hover());
        if !ui.is_rect_visible(rect) {
            return false;
        }
        let inset = rect.shrink(9.);
        let action = if mobile {
            Rect::from_min_size(
                egui::pos2(inset.left(), inset.bottom() - 38.),
                egui::vec2(inset.width(), 38.),
            )
        } else {
            Rect::from_center_size(
                inset.right_center() - egui::vec2(50., 0.),
                egui::vec2(100., 38.),
            )
        };
        let details = if mobile {
            Rect::from_min_max(rect.min, egui::pos2(rect.right(), action.top() - 3.))
        } else {
            Rect::from_min_max(rect.min, egui::pos2(action.left() - 5., rect.bottom()))
        };
        let response = ui.interact(
            details,
            ui.make_persistent_id(("details", &game.id)),
            Sense::click(),
        );
        response.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, true, &game.title));
        let painter = ui.painter().clone();
        let hover = super::motion::hover(&response);
        let press = super::motion::press(&response);
        painter.rect(
            rect.shrink(press),
            15.,
            theme.card.lerp_to_gamma(theme.raised, hover * 0.55),
            Stroke::new(1., theme.stroke.lerp_to_gamma(theme.accent, hover)),
            egui::StrokeKind::Inside,
        );
        let media = Rect::from_min_size(
            inset.min,
            egui::vec2(if mobile { inset.width() } else { 114. }, 78.),
        );
        let cover = game
            .thumbnail_url
            .as_deref()
            .and_then(|url| self.thumbnails.fetch(ui.ctx(), url));
        if let Some(texture) = cover {
            art::cover(ui, media, &texture, 9., egui::Color32::WHITE);
        } else {
            painter.rect_filled(media, 9., theme.raised);
            art::controller(ui, media.center(), 36., theme);
        }
        let title = if mobile {
            media.left_bottom() + egui::vec2(0., 4.)
        } else {
            media.right_top() + egui::vec2(13., 8.)
        };
        let text = painter.with_clip_rect(details.shrink(3.).intersect(ui.clip_rect()));
        text.text(
            title,
            Align2::LEFT_TOP,
            &game.title,
            super::typography::font(if mobile { 15. } else { 18. }),
            theme.text,
        );
        if let Some(author) = &game.creator_name {
            text.text(
                title + egui::vec2(0., 21.),
                Align2::LEFT_TOP,
                format!("{} {author}", l.by()),
                FontId::proportional(12.),
                theme.quiet,
            );
        }
        let count = self.counts.visible(ui.ctx(), &game.id);
        let caption = count
            .map(|n| format!("{n} {}", l.playing()))
            .unwrap_or_else(|| l.unavailable().to_owned());
        text.text(
            title + egui::vec2(0., 39.),
            Align2::LEFT_TOP,
            caption,
            FontId::proportional(12.),
            theme.quiet,
        );
        let open = ui
            .place(action, cards::button(l.details(), theme))
            .clicked();
        response
            .on_hover_cursor(egui::CursorIcon::PointingHand)
            .clicked()
            || open
    }
}
