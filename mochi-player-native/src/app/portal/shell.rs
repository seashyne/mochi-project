//! พื้นที่ร่วมของทุกหน้า ทั้งแถบด้านข้างบน PC และแถบล่างบนมือถือ
use super::{
    brand, motion, navigation,
    page::{groups, COMPACT_NAV, NAV},
    typography, App, Page, Palette,
};
use crate::app::language::{lang, Language};
use eframe::egui::{self, Align2, FontId, Rect, Stroke, Ui};
impl App {
    pub(super) fn portal_header(
        &mut self,
        ui: &mut Ui,
        rect: Rect,
        theme: &Palette,
        compact: bool,
    ) {
        ui.painter().rect_filled(rect, 0.0, theme.rail);
        ui.painter().hline(
            rect.x_range(),
            rect.bottom(),
            Stroke::new(1.0, theme.stroke),
        );
        let brand = Rect::from_min_size(
            rect.left_center() + egui::vec2(16.0, -15.0),
            egui::vec2(30.0, 30.0),
        );
        brand::logo(ui, brand);
        let l = lang(ui);
        if rect.width() >= 355. {
            ui.painter().text(
                brand.right_center() + egui::vec2(10., 0.),
                Align2::LEFT_CENTER,
                "TONNAM",
                typography::font(19.),
                theme.text,
            );
        }
        if !compact && matches!(self.portal.page, Page::Home | Page::Explore) {
            let field = Rect::from_min_size(
                rect.left_center() + egui::vec2(221.0, -19.0),
                egui::vec2((rect.width() - 525.0).clamp(135.0, 352.0), 38.0),
            );
            self.portal_search(ui, field);
        }
        let right = rect.right_center() - egui::vec2(14., 0.);
        let width = if compact {
            (rect.width() - 257.).clamp(84., 105.)
        } else {
            130.
        };
        let account =
            Rect::from_center_size(right - egui::vec2(width * 0.5, 0.), egui::vec2(width, 38.));
        let name = self.portal.member.name();
        let button = egui::Button::new(typography::title(name.unwrap_or(l.sign_in()), 14.).color(
            if name.is_none() {
                theme.ink
            } else {
                theme.text
            },
        ))
        .fill(if name.is_none() {
            theme.accent
        } else {
            theme.raised
        })
        .truncate()
        .corner_radius(12.);
        if ui.put(account, button).clicked() && self.portal.page != Page::Account {
            self.portal.goto(Page::Account);
        }
        self.appearance_controls(ui, theme, account.left_center(), rect.width() >= 278.);
    }

    pub(super) fn appearance_controls(
        &mut self,
        ui: &mut Ui,
        theme: &Palette,
        edge: egui::Pos2,
        language: bool,
    ) {
        let l = lang(ui);
        let toggle = Rect::from_center_size(edge - egui::vec2(29., 0.), egui::Vec2::splat(38.));
        let light = self.portal.appearance.light;
        let label = if light { l.dark() } else { l.light() };
        let response = ui.interact(
            toggle,
            ui.make_persistent_id("day-night"),
            egui::Sense::click(),
        );
        response.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, true, label));
        let hover = motion::hover(&response);
        let painter = ui.painter();
        painter.rect_filled(
            toggle,
            12.,
            theme.raised.lerp_to_gamma(theme.accent, hover * 0.18),
        );
        let stroke = Stroke::new(1.6, theme.text);
        let c = toggle.center();
        if light {
            painter.circle_filled(c, 8., theme.text);
            painter.circle_filled(
                c + egui::vec2(3., -3.),
                6.8,
                theme.raised.lerp_to_gamma(theme.accent, hover * 0.18),
            );
        } else {
            painter.circle_stroke(c, 4.5, stroke);
            for i in 0..8 {
                let ray = egui::Vec2::angled(i as f32 * std::f32::consts::FRAC_PI_4 + hover * 0.32);
                painter.line_segment([c + ray * 7.5, c + ray * 9.7], stroke);
            }
        }
        if response
            .on_hover_text(label)
            .on_hover_cursor(egui::CursorIcon::PointingHand)
            .clicked()
        {
            self.portal.appearance.change(ui.ctx(), !light);
        }
        let select = Rect::from_center_size(
            toggle.left_center() - egui::vec2(38., 0.),
            egui::vec2(62., 38.),
        );
        if language {
            ui.scope_builder(egui::UiBuilder::new().max_rect(select), |ui| {
                ui.spacing_mut().combo_width = 62.;
                egui::ComboBox::from_id_salt("lang")
                    .width(62.)
                    .selected_text(l.code())
                    .show_ui(ui, |ui| {
                        for option in Language::ALL {
                            ui.selectable_value(
                                &mut self.preferences.language,
                                option,
                                option.name(),
                            );
                        }
                    });
            });
        }
    }

    pub(super) fn portal_search(&mut self, ui: &mut Ui, rect: Rect) {
        let theme = self.portal.appearance.palette();
        ui.painter().rect_filled(rect, 9.0, theme.raised);
        let l = lang(ui);
        navigation::icon(
            ui,
            rect.left_center() + egui::vec2(18., 0.),
            Page::Players,
            Stroke::new(1.6, theme.quiet),
        );
        let search = ui.put(
            Rect::from_min_max(
                rect.min + egui::vec2(34., 2.),
                rect.max - egui::vec2(6., 2.),
            ),
            egui::TextEdit::singleline(&mut self.portal.query)
                .hint_text(l.search_worlds())
                .char_limit(96)
                .frame(egui::Frame::NONE)
                .align(Align2::LEFT_CENTER)
                .lock_focus(false),
        );
        if search.changed() && (self.portal.page == Page::Home || self.portal.detail.is_some()) {
            self.portal.goto(Page::Explore);
        }
    }

    pub(super) fn portal_navigation(
        &mut self,
        ui: &mut Ui,
        content: Rect,
        area: Rect,
        theme: &Palette,
        compact: bool,
    ) {
        let nav = if compact {
            Rect::from_min_max(content.left_bottom(), area.right_bottom())
        } else {
            Rect::from_min_max(
                egui::pos2(area.left(), content.top()),
                egui::pos2(content.left(), area.bottom()),
            )
        };
        ui.painter().rect_filled(nav, 0.0, theme.rail);
        if compact {
            ui.painter()
                .hline(nav.x_range(), nav.top(), Stroke::new(1.0, theme.stroke));
        } else {
            ui.painter()
                .vline(nav.right(), nav.y_range(), Stroke::new(1.0, theme.stroke));
        }
        let items = if compact { COMPACT_NAV } else { NAV };
        let bottom_settings = !compact && nav.height() > 440.;
        if bottom_settings {
            let button = Rect::from_min_size(
                nav.left_bottom() + egui::vec2(12., -63.),
                egui::vec2(nav.width() - 24., 46.),
            );
            ui.painter().hline(
                button.x_range(),
                button.top() - 10.,
                Stroke::new(1., theme.stroke),
            );
            if navigation::item(
                ui,
                button,
                Page::Settings,
                self.portal.page == Page::Settings,
                false,
                theme,
            ) {
                self.portal.goto(Page::Settings);
            }
        }
        let gap = if nav.height() > 460. { 22. } else { 0. };
        for (index, page) in items.iter().copied().enumerate() {
            let active = self.portal.page == page
                || (page == Page::More
                    && !items.contains(&self.portal.page)
                    && !(self.portal.page == Page::Settings && bottom_settings)
                    && self.portal.page != Page::Account);
            let step = ((nav.height() - 25. - gap - if bottom_settings { 75. } else { 0. })
                / items.len() as f32)
                .clamp(26., 51.);
            let button = if compact {
                let width = nav.width() / items.len() as f32;
                Rect::from_min_size(
                    nav.min + egui::vec2(width * index as f32 + 3.0, 6.0),
                    egui::vec2(width - 6.0, 49.0),
                )
            } else {
                Rect::from_min_size(
                    nav.min
                        + egui::vec2(
                            11.0,
                            17.0 + index as f32 * step + if index >= 4 { gap } else { 0. },
                        ),
                    egui::vec2(nav.width() - 22.0, step - 4.0),
                )
            };
            if !compact && index == 4 && gap > 0. {
                ui.painter().hline(
                    button.shrink(9.).x_range(),
                    button.top() - gap / 2.,
                    Stroke::new(1., theme.stroke),
                );
            }
            let badge = self.portal.member.badge(page);
            if navigation::item(ui, button, page, active, compact, theme) {
                self.portal.goto(page);
            }
            if badge > 0 {
                let center = button.right_top() + egui::vec2(if compact { -8. } else { -12. }, 10.);
                ui.painter()
                    .circle_filled(center, 10., egui::Color32::from_rgb(174, 34, 69));
                ui.painter().text(
                    center,
                    Align2::CENTER_CENTER,
                    if badge > 99 {
                        "99+".into()
                    } else {
                        badge.to_string()
                    },
                    FontId::proportional(10.),
                    egui::Color32::WHITE,
                );
            }
        }
    }

    pub(super) fn portal_more(&mut self, ui: &mut Ui, theme: &Palette, compact: bool) {
        brand::page_title(ui, Page::More, theme);
        ui.add_space(12.0);
        for (title, pages) in groups(lang(ui)) {
            ui.label(typography::title(title, 16.).color(theme.quiet));
            ui.add_space(5.0);
            let columns = if compact && ui.available_width() < 305.0 {
                1
            } else if ui.available_width() < 580.0 {
                2
            } else {
                3
            };
            let width = (ui.available_width() - (columns - 1) as f32 * 8.0) / columns as f32;
            for row in pages.chunks(columns) {
                ui.horizontal(|ui| {
                    ui.spacing_mut().item_spacing.x = 8.0;
                    for &page in row {
                        let (rect, _) =
                            ui.allocate_exact_size(egui::vec2(width, 52.0), egui::Sense::hover());
                        ui.painter().rect_filled(rect, 10.0, theme.card);
                        if navigation::item(ui, rect, page, false, false, theme) {
                            self.portal.goto(page);
                        }
                    }
                });
                ui.add_space(5.0);
            }
            ui.add_space(11.0);
        }
    }
}
