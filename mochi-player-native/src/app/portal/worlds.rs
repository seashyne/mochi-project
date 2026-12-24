use super::{art, cards, App, Game, Page, Palette};
use eframe::egui::{self, Rect, RichText, Ui};

impl App {
    pub(super) fn portal_worlds(&mut self, ui: &mut Ui, theme: &Palette, compact: bool) {
        let l = crate::app::language::lang(ui);
        ui.horizontal_wrapped(|ui| {
            ui.label(super::typography::title(l.worlds(), 24.));
            if ui.button(l.players()).clicked() {
                self.portal.goto(Page::Players);
            }
            if ui
                .add_enabled(self.catalog.is_some(), egui::Button::new(l.refresh()))
                .clicked()
            {
                self.reload_games(ui.ctx());
            }
        });
        if compact {
            ui.add_space(9.0);
            let rect = ui
                .allocate_exact_size(egui::vec2(ui.available_width(), 39.0), egui::Sense::hover())
                .0;
            self.portal_search(ui, rect);
        }
        ui.add_space(10.0);
        if let Some(notice) = &self.notice {
            ui.label(RichText::new(notice).color(theme.quiet));
            ui.add_space(7.0);
        }
        let mut retry = false;
        match &self.catalog {
            None => {
                ui.horizontal(|ui| {
                    ui.spinner();
                    ui.label(l.loading());
                });
            }
            Some(Err(_)) => {
                ui.label(l.catalog_failed());
                retry = ui.add(cards::button(l.retry(), theme)).clicked();
            }
            Some(Ok(games)) => {
                let query = self.portal.query.trim().to_lowercase();
                let visible: Vec<_> = games
                    .iter()
                    .filter(|game| matches_query(game, &query))
                    .collect();
                if visible.is_empty() {
                    ui.label(if games.is_empty() {
                        l.empty_catalog()
                    } else {
                        l.no_match()
                    });
                    if !query.is_empty() && ui.button(l.clear()).clicked() {
                        self.portal.query.clear();
                    }
                    return;
                }
                let gap = 12.0;
                let columns = ((ui.available_width() + gap) / (220.0 + gap))
                    .floor()
                    .clamp(1.0, 4.0) as usize;
                let columns = columns.min(visible.len());

                let width = (ui.available_width() - gap * (columns - 1) as f32) / columns as f32;
                for row in visible.chunks(columns) {
                    let row_visible = ui.is_rect_visible(Rect::from_min_size(
                        ui.cursor().min,
                        egui::vec2(ui.available_width(), 270.0),
                    ));
                    ui.horizontal_top(|ui| {
                        ui.spacing_mut().item_spacing.x = gap;
                        for game in row.iter().copied() {
                            let texture = game
                                .thumbnail_url
                                .as_deref()
                                .filter(|_| row_visible)
                                .and_then(|url| self.portal.thumbnails.fetch(ui.ctx(), url));
                            let count = if row_visible {
                                self.portal.counts.visible(ui.ctx(), &game.id)
                            } else {
                                None
                            };
                            if cards::card(ui, game, theme, width, texture.as_ref(), count) {
                                self.portal.detail = Some(game.clone());
                                self.notice = None;
                            }
                        }
                    });
                    ui.add_space(12.0);
                }
            }
        }
        if retry {
            self.reload_games(ui.ctx());
        }
    }

    pub(super) fn portal_detail(&mut self, ui: &mut Ui, game: &Game, theme: &Palette) {
        let l = crate::app::language::lang(ui);
        if ui
            .button(if self.portal.page == Page::Players {
                l.back_profile()
            } else {
                l.back_worlds()
            })
            .clicked()
        {
            self.portal.detail = None;
            self.notice = None;
            return;
        }
        ui.add_space(12.0);
        let short = ui.clip_rect().height() < 375.;
        if !short || game.thumbnail_url.is_some() {
            let (media, _) = ui.allocate_exact_size(
                egui::vec2(
                    ui.available_width(),
                    if short {
                        82.
                    } else if game.thumbnail_url.is_some() {
                        165.
                    } else {
                        100.
                    },
                ),
                egui::Sense::hover(),
            );
            let cover = game
                .thumbnail_url
                .as_deref()
                .and_then(|url| self.portal.thumbnails.fetch(ui.ctx(), url));
            if let Some(tex) = &cover {
                art::cover(ui, media, tex, 14.0, egui::Color32::WHITE);
            } else {
                cards::placeholder(ui, media, theme, game.thumbnail_url.is_some());
            }
            ui.add_space(11.0);
        }
        ui.label(super::typography::title(
            &game.title,
            if short { 24. } else { 30. },
        ));
        if let Some(author) = &game.creator_name {
            if let Some(id) = &game.creator_id {
                if ui.link(format!("{} {author}", l.by())).clicked() {
                    self.portal.open_profile(id.clone());
                    return;
                }
            } else {
                ui.label(RichText::new(format!("{} {author}", l.by())).color(theme.quiet));
            }
        }
        let description = game.description.as_deref().filter(|s| !s.is_empty());
        if let Some(text) = description.filter(|_| !short) {
            ui.add_space(8.0);
            ui.add(egui::Label::new(text).wrap());
        }
        ui.add_space(14.0);
        ui.label(RichText::new(l.preview_note()).color(theme.quiet));
        if let Some(notice) = &self.notice {
            ui.label(notice);
        }
        ui.add_space(9.0);
        if ui
            .add_sized([156.0, 42.0], cards::button(l.preview(), theme))
            .clicked()
        {
            self.select(ui.ctx(), game.clone());
        }
        if let Some(text) = description.filter(|_| short) {
            ui.add_space(8.);
            ui.add(egui::Label::new(text).wrap());
        }
        ui.add_space(12.);
        self.world_info(ui, &game.id);
    }
}

fn matches_query(game: &Game, query: &str) -> bool {
    game.title.to_lowercase().contains(query)
        || game
            .creator_name
            .as_ref()
            .is_some_and(|creator| creator.to_lowercase().contains(query))
}
