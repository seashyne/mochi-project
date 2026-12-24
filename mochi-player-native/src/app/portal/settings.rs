use super::typography::title;
use super::{brand, member::panel, motion, App, Page, Palette};
use crate::app::language::{lang, Language};
use eframe::egui::{self, RichText, Ui};

impl App {
    pub(super) fn portal_settings(&mut self, ui: &mut Ui, theme: &Palette) {
        let l = lang(ui);
        brand::page_title(ui, Page::Settings, theme);
        ui.add_space(14.);
        panel(ui, |ui| {
            ui.label(title(l.appearance(), 18.));
            ui.horizontal_wrapped(|ui| {
                for (light, text) in [(false, l.dark()), (true, l.light())] {
                    if ui
                        .selectable_label(self.portal.appearance.light == light, text)
                        .clicked()
                    {
                        self.portal.appearance.change(ui.ctx(), light);
                    }
                }
                if ui.button(l.browse_themes()).clicked() {
                    self.portal.goto(Page::Themes);
                }
            });
            if ui
                .checkbox(&mut self.preferences.reduced_motion, l.reduce_motion())
                .changed()
            {
                motion::configure(ui.ctx(), self.preferences.reduced_motion);
            }
            ui.add_space(10.);
            ui.label(title(l.language(), 18.));
            ui.horizontal_wrapped(|ui| {
                for option in Language::ALL {
                    ui.selectable_value(&mut self.preferences.language, option, option.name());
                }
            });
        });
        ui.add_space(8.);
        panel(ui, |ui| self.preferences.performance.settings(ui));
        ui.add_space(8.);
        panel(ui, |ui| {
            ui.label(title(l.camera(), 18.));
            ui.label(l.sensitivity());
            ui.add(egui::Slider::new(&mut self.sensitivity, 0.0015..=0.012));
            ui.checkbox(&mut self.invert_y, l.invert_y());
            if ui.button(l.reset_camera()).clicked() {
                self.sensitivity = 0.004;
                self.invert_y = false;
            }
        });
        ui.add_space(10.);
        if ui.button(l.account()).clicked() {
            self.portal.goto(Page::Account);
        }
        ui.label(
            RichText::new(concat!("Native preview ", env!("CARGO_PKG_VERSION"))).color(theme.quiet),
        );
        ui.collapsing("IBM Plex Sans Thai · OFL", |ui| {
            ui.label(include_str!(
                "../../../../mochi/public/fonts/OFL-IBM-Plex-Sans-Thai.txt"
            ));
        });
    }
}
