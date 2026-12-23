use eframe::egui::{self, Color32, Context, Stroke};
use std::{fs, path::PathBuf};

const fn rgb(rgb: u32) -> Color32 {
    Color32::from_rgb((rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8)
}

#[derive(Clone, Copy)]
pub struct Palette {
    pub bg: Color32,
    pub rail: Color32,
    pub card: Color32,
    pub raised: Color32,
    pub stroke: Color32,
    pub text: Color32,
    pub quiet: Color32,
    pub accent: Color32,
    pub ink: Color32,
}

impl Palette {
    pub fn new(light: bool) -> Self {
        if light {
            Self {
                bg: rgb(0xF2F5FC),
                rail: rgb(0xFFFFFF),
                card: rgb(0xFFFFFF),
                raised: rgb(0xEBEDFC),
                stroke: rgb(0xDDE1F2),
                text: rgb(0x161B37),
                quiet: rgb(0x56617E),
                accent: rgb(0x4053CF),
                ink: rgb(0xFFFFFF),
            }
        } else {
            Self {
                bg: rgb(0x0C0F1C),
                rail: rgb(0x121626),
                card: rgb(0x191F34),
                raised: rgb(0x242D49),
                stroke: rgb(0x333D5E),
                text: rgb(0xF6F7FF),
                quiet: rgb(0xB9C2DE),
                accent: rgb(0xA0B4FF),
                ink: rgb(0x161B37),
            }
        }
    }

    // RGB swatches match mochi/src/theme/themeCatalog.ts.
    pub fn preset(id: &str) -> Option<(bool, Self)> {
        let (light, colors) = match id {
            "theme_obsidian_dark" => (
                false,
                [
                    0x111214, 0x16171a, 0x23262c, 0xf2f3f5, 0xb5bac1, 0x3b82f6, 0x60a5fa,
                ],
            ),
            "theme_quartz_light" => (
                true,
                [
                    0xf3f4f6, 0xebedf0, 0xffffff, 0x111318, 0x4b5262, 0x2563eb, 0x1d4ed8,
                ],
            ),
            "theme_cyber_neon" => (
                false,
                [
                    0x050814, 0x080d20, 0x101833, 0xe8f4ff, 0x8eb4e6, 0x00d4ff, 0x7c3aed,
                ],
            ),
            "theme_nordic_frost" => (
                true,
                [
                    0xeaf3fa, 0xdceaf5, 0xf9fdff, 0x0f2537, 0x355770, 0x0284c7, 0x0ea5e9,
                ],
            ),
            "theme_sakura_mochi" => (
                false,
                [
                    0x130b15, 0x1a0f1d, 0x26172a, 0xfceef5, 0xd8b4cb, 0xf472b6, 0xc084fc,
                ],
            ),
            "theme_emerald_matrix" => (
                false,
                [
                    0x06110d, 0x091813, 0x10261e, 0xe6f7f0, 0x94c4b2, 0x10b981, 0x14b8a6,
                ],
            ),
            "theme_sunset_synth" => (
                false,
                [
                    0x110a1c, 0x170e26, 0x231538, 0xfaf0ff, 0xcdb4e3, 0xfb7185, 0xf59e0b,
                ],
            ),
            "theme_royal_gold" => (
                false,
                [
                    0x0b0a08, 0x12100d, 0x1d1913, 0xf8f2e4, 0xcbbba0, 0xeab308, 0xf59e0b,
                ],
            ),
            _ => return None,
        };
        let [bg, rail, card, text, quiet, accent, secondary] = colors.map(rgb);
        let ink = if accent.r() as u32 * 299 + accent.g() as u32 * 587 + accent.b() as u32 * 114
            > 146000
        {
            rgb(0x090e1b)
        } else {
            Color32::WHITE
        };
        Some((
            light,
            Self {
                bg,
                rail,
                card,
                text,
                quiet,
                accent,
                ink,
                raised: card.lerp_to_gamma(secondary, 0.13),
                stroke: card.lerp_to_gamma(text, 0.19),
            },
        ))
    }

    pub fn apply(&self, ctx: &Context, light: bool) {
        let mut visuals = if light {
            egui::Visuals::light()
        } else {
            egui::Visuals::dark()
        };
        visuals.override_text_color = Some(self.text);
        visuals.weak_text_color = Some(self.quiet);
        visuals.interact_cursor = Some(egui::CursorIcon::PointingHand);
        visuals.hyperlink_color = self.accent;
        visuals.window_corner_radius = 16.into();
        visuals.menu_corner_radius = 12.into();
        visuals.window_stroke = Stroke::new(1., self.stroke);
        for widget in [
            &mut visuals.widgets.inactive,
            &mut visuals.widgets.hovered,
            &mut visuals.widgets.active,
            &mut visuals.widgets.open,
            &mut visuals.widgets.noninteractive,
        ] {
            widget.corner_radius = 10.into();
            widget.expansion = 0.;
            widget.fg_stroke.color = self.text;
            widget.bg_stroke = Stroke::new(1., self.stroke);
        }
        visuals.widgets.active.weak_bg_fill = self.raised.lerp_to_gamma(self.accent, 0.28);
        visuals.widgets.active.bg_fill = self.raised;
        visuals.widgets.noninteractive.bg_stroke = Stroke::new(1., self.stroke);
        visuals.panel_fill = self.bg;
        visuals.window_fill = self.card;
        visuals.extreme_bg_color = self.rail;
        visuals.selection.bg_fill = self.raised;
        visuals.selection.stroke = Stroke::new(1.0, self.accent);
        visuals.widgets.inactive.weak_bg_fill = self.raised;
        visuals.widgets.inactive.bg_fill = self.raised;
        visuals.widgets.inactive.fg_stroke.color = self.text;
        visuals.widgets.hovered.weak_bg_fill = self.raised.lerp_to_gamma(self.accent, 0.14);
        visuals.widgets.hovered.fg_stroke.color = self.accent;
        visuals.widgets.hovered.bg_stroke = Stroke::new(1.0, self.accent);
        visuals.widgets.active.bg_stroke = Stroke::new(1.5, self.accent);
        let scheme = if light {
            egui::Theme::Light
        } else {
            egui::Theme::Dark
        };
        ctx.set_theme(scheme);
        ctx.set_visuals_of(scheme, visuals);
        ctx.all_styles_mut(|style| {
            style.spacing.interact_size.y = if cfg!(target_os = "android") {
                40.0
            } else {
                37.0
            };
            style.spacing.button_padding = egui::vec2(12., 6.);
            style.spacing.item_spacing = egui::vec2(8., 6.);
            style
                .text_styles
                .insert(egui::TextStyle::Body, egui::FontId::proportional(15.));
            style
                .text_styles
                .insert(egui::TextStyle::Button, super::typography::font(14.));
            style
                .text_styles
                .insert(egui::TextStyle::Heading, super::typography::font(26.));
            style
                .text_styles
                .insert(egui::TextStyle::Small, egui::FontId::proportional(12.));
        });
    }
}

pub struct Appearance {
    pub light: bool,
    file: Option<PathBuf>,
    preset: Option<Palette>,
}

impl Appearance {
    pub fn new(directory: Option<PathBuf>) -> Self {
        let file = directory.map(|path| path.join("appearance"));
        let light = file
            .as_ref()
            .and_then(|file| fs::read_to_string(file).ok())
            .as_deref()
            == Some("light");
        Self {
            light,
            file,
            preset: None,
        }
    }

    pub fn palette(&self) -> Palette {
        self.preset.unwrap_or_else(|| Palette::new(self.light))
    }
    pub fn apply_preset(&mut self, ctx: &Context, id: &str) {
        if let Some((light, preset)) = Palette::preset(id) {
            self.light = light;
            self.preset = Some(preset);
            preset.apply(ctx, light);
        }
    }
    pub fn clear_preset(&mut self, ctx: &Context) {
        if self.preset.is_some() {
            *self = Self::new(
                self.file
                    .as_ref()
                    .and_then(|p| p.parent())
                    .map(|p| p.to_path_buf()),
            );
            self.palette().apply(ctx, self.light);
        }
    }
    pub fn change(&mut self, ctx: &Context, light: bool) {
        self.light = light;
        self.preset = None;
        Palette::new(light).apply(ctx, light);
        if let Some(file) = &self.file {
            let result = fs::create_dir_all(file.parent().unwrap_or(file))
                .and_then(|_| fs::write(file, if light { "light" } else { "dark" }));
            if let Err(error) = result {
                eprintln!("TONNAM appearance: {error}");
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn system_theme_cannot_override_selected_portal_colors() {
        let ctx = Context::default();
        for light in [false, true, false] {
            let palette = Palette::new(light);
            palette.apply(&ctx, light);
            let input = egui::RawInput {
                system_theme: Some(if light {
                    egui::Theme::Dark
                } else {
                    egui::Theme::Light
                }),
                ..Default::default()
            };
            let mut out = ctx.run_ui(input, |ui| {
                assert_eq!(ui.visuals().override_text_color, Some(palette.text));
                assert_eq!(ui.visuals().dark_mode, !light);
            });
            out.textures_delta.clear();
        }
    }
}
