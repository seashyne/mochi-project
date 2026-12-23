use super::{navigation, typography, Page, Palette};
use crate::app::language::lang;
use eframe::egui::{self, Color32, Rect, Stroke, StrokeKind, Ui};

// Same smiling mark and proportions as the web favicon, drawn at screen resolution.
pub(super) fn logo(ui: &Ui, rect: Rect) {
    let p = ui.painter();
    let unit = rect.width() / 24.;
    let pos = |x, y| rect.center() + egui::vec2(x, y) * unit;
    let white = Color32::WHITE;
    p.rect_filled(rect, rect.width() * 0.3, Color32::from_rgb(62, 111, 248));
    let face = Rect::from_center_size(rect.center(), egui::vec2(14.5, 13.) * unit);
    let stroke = Stroke::new(unit * 1.3, white);
    p.rect(
        face,
        4.5 * unit,
        white.gamma_multiply(0.15),
        stroke,
        StrokeKind::Middle,
    );
    for x in [-2.4, 2.4] {
        p.rect_filled(
            Rect::from_center_size(pos(x, -1.), egui::vec2(1.9, 2.8) * unit),
            unit,
            white,
        );
    }
    p.line(
        vec![
            pos(-2.4, 2.),
            pos(-1., 2.9),
            pos(0., 3.),
            pos(1., 2.9),
            pos(2.4, 2.),
        ],
        stroke,
    );
}

pub(super) fn page_title(ui: &mut Ui, page: Page, theme: &Palette) {
    ui.horizontal(|ui| {
        let (rect, _) = ui.allocate_exact_size(egui::Vec2::splat(42.), egui::Sense::hover());
        ui.painter()
            .rect_filled(rect, 14., theme.card.lerp_to_gamma(theme.accent, 0.14));
        navigation::icon(ui, rect.center(), page, Stroke::new(1.8, theme.accent));
        ui.add_space(4.);
        ui.label(typography::title(page.label(lang(ui)), 26.));
    });
}
