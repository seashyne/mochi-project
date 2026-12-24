//! A separate sign-in surface. The catalog, sidebar and mobile tabs are never
//! built under it, so keyboard and pointer events cannot reach a hidden page.
use super::{brand, navigation, typography, App, Page, Palette, Portal};
use crate::app::language::lang;
use eframe::egui::{self, Align2, Color32, Key, Rect, Stroke, Ui};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum LoginOrigin {
    Launch,
    Portal,
}

impl Portal {
    fn dismiss_login(&mut self) {
        self.member.dismiss_login();
        self.login = None;
    }
}

struct Layout {
    header: Rect,
    art: Option<Rect>,
    form: Rect,
    short: bool,
    inline: bool,
    padding: i8,
}

impl Layout {
    fn new(area: Rect) -> Self {
        let w = area.width();
        let h = area.height();
        let short = h < 585.;
        let inset = if w < 560. { 14. } else { (w * 0.04).min(72.) };
        let header = Rect::from_min_size(
            area.min + egui::vec2(inset, if short { 5. } else { (h * 0.035).min(30.) }),
            egui::vec2((w - 2. * inset).max(1.), 40.),
        );
        let top = header.bottom() + if short { 6. } else { 12. };
        let bottom = area.bottom() - if short { 0. } else { 8. };
        let height = (bottom - top).max(1.);
        let split = w >= 780. && h >= 330.;
        let inline = h < 235. && w >= 560.;
        let width = if inline {
            (w - 2. * inset).min(890.)
        } else if split {
            (w * 0.425).min(448.)
        } else {
            (w - 2. * inset).clamp(1., 448.)
        };
        let padding = if inline {
            8
        } else if h < 430. {
            12
        } else if width < 360. || short {
            18
        } else {
            30
        };
        let body_width = (w - inset * 2.).min(1190.);
        let right = area.center().x
            + if split {
                body_width * 0.5 - 12.
            } else {
                width * 0.5
            };
        let left = right - width;
        let banner = if split || height < 630. {
            0.
        } else {
            (height - 525.).min(290.)
        };
        let art = if split {
            Some(Rect::from_min_max(
                egui::pos2(area.center().x - body_width * 0.5, top),
                egui::pos2(left - 18., bottom),
            ))
        } else if banner > 0. {
            Some(Rect::from_min_size(
                egui::pos2(left, top),
                egui::vec2(width, banner),
            ))
        } else {
            None
        };
        let form = Rect::from_min_max(egui::pos2(left, top + banner), egui::pos2(right, bottom));
        Self {
            header,
            art,
            form,
            short,
            inline,
            padding,
        }
    }
}

impl App {
    pub(super) fn login_screen(&mut self, ui: &mut Ui, area: Rect, origin: LoginOrigin) {
        let theme = self.portal.appearance.palette();
        let layout = Layout::new(area);
        self.portal
            .art
            .login_background(ui, self.portal.appearance.light, layout.art);
        if self.login_toolbar(ui, layout.header, &theme, origin) {
            self.portal.dismiss_login();
            ui.ctx().request_repaint();
            return;
        }

        // Keep one scroll area and field identity while the Android IME changes the viewport.
        let route = egui::Id::unique("login-screen");
        let form = layout.form;
        let pad = layout.padding;
        let key = route.with("form-height");
        let measured = ui
            .ctx()
            .data(|data| data.get_temp::<f32>(key))
            .unwrap_or(500.);
        let offset = ((form.height() - measured) * 0.43).max(0.);
        ui.scope_builder(egui::UiBuilder::new().max_rect(form), |ui| {
            ui.set_clip_rect(form.expand2(egui::vec2(65., 0.)).intersect(area));
            egui::ScrollArea::vertical()
                .id_salt(route)
                .auto_shrink([false; 2])
                .show(ui, |ui| {
                    ui.add_space(offset);
                    self.portal.transition.enter(ui, route);
                    let card = egui::Frame::new()
                        .fill(theme.card.gamma_multiply(0.98))
                        .stroke(Stroke::new(
                            1.,
                            theme.stroke.lerp_to_gamma(theme.text, 0.12),
                        ))
                        .corner_radius(24.)
                        .inner_margin(pad)
                        .shadow(egui::epaint::Shadow {
                            offset: [0, 14],
                            blur: 48,
                            spread: 0,
                            color: Color32::from_black_alpha(64),
                        })
                        .show(ui, |ui| {
                            ui.set_width((form.width() - 2. * (pad as f32 + 1.)).max(1.));
                            self.portal.member.login_form(
                                ui,
                                &theme,
                                layout.short,
                                form.height() < 380.,
                                layout.inline,
                            );
                        });
                    let height = card.response.rect.height();
                    if (measured - height).abs() > 0.5 {
                        ui.ctx().data_mut(|data| data.insert_temp(key, height));
                        ui.ctx().request_discard("Center resized sign-in form");
                    }
                    ui.add_space(8.);
                });
        });
    }

    fn login_toolbar(
        &mut self,
        ui: &mut Ui,
        rect: Rect,
        theme: &Palette,
        origin: LoginOrigin,
    ) -> bool {
        let l = lang(ui);
        let launch = origin == LoginOrigin::Launch;
        let label = if launch { l.guest() } else { l.back() };
        let face = typography::font(14.);
        let width = ui
            .painter()
            .layout_no_wrap(label.to_owned(), face.clone(), theme.text)
            .size()
            .x
            + 51.;
        let exit = Rect::from_min_size(
            rect.right_top() - egui::vec2(width, 0.),
            egui::vec2(width, 40.),
        );
        let language = rect.width() >= width + 120.;
        let available = exit.left() - rect.left() - if language { 117. } else { 48. };
        if available > 33. {
            let mark = Rect::from_center_size(
                rect.left_center() + egui::vec2(17., 0.),
                egui::Vec2::splat(34.),
            );
            brand::logo(ui, mark);
            if available >= 134. {
                ui.painter().text(
                    mark.right_center() + egui::vec2(10., 0.),
                    Align2::LEFT_CENTER,
                    "TONNAM",
                    typography::font(21.),
                    Color32::WHITE,
                );
            }
        }
        let escape = !egui::Popup::is_any_open(ui.ctx())
            && ui.input(|i| i.key_pressed(Key::Escape) || i.key_pressed(Key::BrowserBack));
        self.appearance_controls(ui, theme, exit.left_center(), language);
        let busy = self.portal.member.login_busy();
        let r = ui.interact(
            exit,
            ui.make_persistent_id("leave-login"),
            if busy {
                egui::Sense::hover()
            } else {
                egui::Sense::click()
            },
        );
        r.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, !busy, label));
        let hover = super::motion::hover(&r);
        let p = ui.painter();
        let color = if busy { theme.quiet } else { theme.text };
        p.rect(
            exit,
            12.,
            theme.card.lerp_to_gamma(theme.raised, hover),
            Stroke::new(1., theme.stroke.lerp_to_gamma(theme.accent, hover)),
            egui::StrokeKind::Inside,
        );
        let c = exit.left_center() + egui::vec2(20., 0.);
        let stroke = Stroke::new(1.7, color);
        if launch {
            navigation::icon(ui, c, Page::Explore, stroke);
        } else {
            p.line_segment([c - egui::vec2(7., 0.), c + egui::vec2(7., 0.)], stroke);
            p.line(
                vec![
                    c - egui::vec2(1., 6.),
                    c - egui::vec2(7., 0.),
                    c - egui::vec2(1., -6.),
                ],
                stroke,
            );
        }
        p.text(
            c + egui::vec2(15., 0.),
            Align2::LEFT_CENTER,
            label,
            face,
            color,
        );
        !busy && (escape || r.on_hover_cursor(egui::CursorIcon::PointingHand).clicked())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use eframe::egui::{Context, Pos2};

    #[test]
    fn login_uses_the_whole_safe_area_without_portal_chrome() {
        for (w, h) in [
            (1120., 720.),
            (411., 842.),
            (360., 610.),
            (320., 480.),
            (866., 387.),
            (866., 149.),
        ] {
            let area = Rect::from_min_size(egui::pos2(12., 24.), egui::vec2(w, h));
            let layout = Layout::new(area);
            assert_eq!(layout.inline, h < 235. && w >= 560.);
            assert!(area.contains_rect(layout.header));
            assert!(area.contains_rect(layout.form));
            assert!(!layout.form.intersects(layout.header));
            if let Some(art) = layout.art {
                assert!(area.contains_rect(art));
                assert!(art.right() <= layout.form.left() || art.bottom() <= layout.form.top());
            }
        }
        let phone = |height| Layout::new(Rect::from_min_size(Pos2::ZERO, egui::vec2(411., height)));
        assert!(phone(842.).art.is_some());
        assert!(phone(547.).art.is_none() && phone(547.).short);
    }

    #[test]
    fn skip_opens_home_and_back_restores_the_underlying_profile() {
        let mut portal = Portal::new(&Context::default(), None);
        assert_eq!(portal.login, Some(LoginOrigin::Launch));
        portal.dismiss_login();
        assert!(portal.login.is_none());
        assert_eq!(portal.page, Page::Home);
        portal.goto(Page::Explore);
        portal.open_profile("creator".into());
        portal.goto(Page::Account);
        assert_eq!(portal.login, Some(LoginOrigin::Portal));
        portal.dismiss_login();
        assert_eq!(portal.member.profile_id(), Some("creator"));
        portal.close_profile();
        assert_eq!(portal.page, Page::Explore);
    }
}
