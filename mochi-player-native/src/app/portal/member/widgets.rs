use crate::app::language::lang;
use eframe::egui::{self, Ui};

pub(super) fn label(ui: &mut Ui, text: &str) {
    ui.label(super::super::typography::title(text, 18.));
}

pub(super) fn controls(ui: &mut Ui, ready: bool, text: &str) -> bool {
    ui.add_enabled(
        ready,
        egui::Button::new(text).min_size(egui::vec2(70.0, 34.0)),
    )
    .clicked()
}

pub(super) fn confirm(
    ui: &Ui,
    title: &str,
    description: &str,
    busy: bool,
    error: Option<&str>,
) -> (bool, bool) {
    let mut result = (false, false);
    egui::Modal::new(egui::Id::unique(title)).show(ui.ctx(), |ui| {
        ui.set_max_width((ui.ctx().content_rect().width() - 54.).clamp(120., 345.));
        label(ui, title);
        ui.add(egui::Label::new(description).wrap());
        if let Some(error) = error {
            ui.label(error);
        }
        ui.horizontal_wrapped(|ui| {
            result = (
                controls(ui, !busy, lang(ui).confirm()),
                controls(ui, !busy, lang(ui).cancel()),
            );
        });
    });
    result
}

pub(in crate::app::portal) fn panel(ui: &mut Ui, contents: impl FnOnce(&mut Ui)) {
    let frame = egui::Frame::new()
        .fill(ui.visuals().window_fill)
        .corner_radius(18.)
        .stroke(ui.visuals().window_stroke)
        .inner_margin(if ui.available_width() < 440. { 16 } else { 24 });
    frame.show(ui, |ui| {
        ui.set_width(ui.available_width());
        contents(ui);
    });
}
