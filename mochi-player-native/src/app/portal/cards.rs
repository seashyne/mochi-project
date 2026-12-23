use super::{art, theme::Palette};
use crate::catalog::Game;
use eframe::egui::{self, Align2, FontId, Rect, RichText, Stroke, TextureHandle, Ui};

pub fn button(label: &str, theme: &Palette) -> egui::Button<'static> {
    egui::Button::new(super::typography::title(label, 14.).color(theme.ink))
        .fill(theme.accent)
        .stroke(Stroke::NONE)
        .corner_radius(9.0)
}

pub fn card(
    ui: &mut Ui,
    game: &Game,
    theme: &Palette,
    width: f32,
    cover: Option<&TextureHandle>,
    count: Option<u32>,
) -> bool {
    let l = crate::app::language::lang(ui);
    let media_height = (width * 0.49).clamp(108.0, 156.0);
    egui::Frame::new()
        .fill(theme.card)
        .stroke(Stroke::new(1.0, theme.stroke))
        .corner_radius(14.0)
        .inner_margin(10)
        .show(ui, |ui| {
            ui.vertical(|ui| {
                ui.set_width(width - 22.0);
                let (media, _) = ui.allocate_exact_size(
                    egui::vec2(ui.available_width(), media_height),
                    egui::Sense::hover(),
                );
                if ui.is_rect_visible(media) {
                    if let Some(cover) = cover {
                        art::cover(ui, media, cover, 9.0, egui::Color32::WHITE);
                    } else {
                        placeholder(ui, media, theme, game.thumbnail_url.is_some());
                    }
                }
                ui.add_space(8.0);
                let response =
                    ui.add(egui::Label::new(super::typography::title(&game.title, 18.)).truncate());
                if response.hovered() {
                    response.on_hover_text(&game.title);
                }
                if let Some(author) = &game.creator_name {
                    ui.add(
                        egui::Label::new(
                            RichText::new(format!("{} {author}", l.by()))
                                .size(13.0)
                                .color(theme.quiet),
                        )
                        .truncate(),
                    );
                }
                ui.small(
                    RichText::new(
                        count
                            .map(|count| format!("{count} {}", l.playing()))
                            .unwrap_or_else(|| l.unavailable().to_owned()),
                    )
                    .color(theme.quiet),
                );
                let info =
                    Rect::from_min_max(media.min, egui::pos2(media.right(), ui.cursor().top()));
                let inspect = ui.interact(
                    info,
                    ui.make_persistent_id(("world", &game.id)),
                    egui::Sense::click(),
                );
                inspect.widget_info(|| {
                    egui::WidgetInfo::labeled(egui::Role::Button, true, &game.title)
                });
                ui.add_space(9.0);
                ui.add_sized([ui.available_width(), 37.0], button(l.details(), theme))
                    .clicked()
                    || inspect
                        .on_hover_cursor(egui::CursorIcon::PointingHand)
                        .clicked()
            })
            .inner
        })
        .inner
}

pub fn placeholder(ui: &Ui, rect: Rect, theme: &Palette, has_cover: bool) {
    let l = crate::app::language::lang(ui);
    ui.painter().rect_filled(rect, 9.0, theme.raised);
    art::controller(ui, rect.center() - egui::vec2(0.0, 10.0), 40.0, theme);
    ui.painter().text(
        rect.center() + egui::vec2(0.0, 17.0),
        Align2::CENTER_TOP,
        if has_cover { l.cover() } else { l.no_cover() },
        FontId::proportional(11.0),
        theme.quiet,
    );
}
