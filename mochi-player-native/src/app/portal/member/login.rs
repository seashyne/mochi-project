//! Guest account page. Credentials are cleared on navigation, mode change and submit.
use super::{
    account,
    login_fields::{field, field_secret, primary, submitted},
    App, Effect, Member,
};
use crate::app::{
    language::lang,
    portal::{
        motion,
        typography::{font, title},
        Palette,
    },
};
use eframe::egui::{self, Align2, Rect, Sense, Stroke, Ui};

impl App {
    pub(super) fn login_page(&mut self, ui: &mut Ui) {
        let theme = self.portal.appearance.palette();
        let max = ui.available_width();
        let visible = ui.clip_rect().height();
        let split = max >= 690. && visible >= 390.;
        let width = max.min(if split { 950. } else { 460. });
        let pad = if width < 370. {
            18
        } else if split {
            32
        } else {
            24
        };
        let y = if split {
            ((visible - 563.) * 0.4).clamp(0., 130.)
        } else {
            0.
        };
        ui.add_space(y);
        ui.horizontal_top(|ui| {
            ui.add_space(((max - width) * 0.5 - 8.).max(0.));
            let left = if split { width * 0.51 } else { width };
            let frame = egui::Frame::new()
                .fill(theme.card)
                .stroke(Stroke::new(1., theme.stroke))
                .corner_radius(23.)
                .inner_margin(pad)
                .shadow(egui::epaint::Shadow {
                    offset: [0, 10],
                    blur: 34,
                    spread: 0,
                    color: egui::Color32::from_black_alpha(32),
                });
            let form = frame.show(ui, |ui| {
                ui.vertical(|ui| {
                    ui.set_width((left - 2. * (pad as f32 + 1.)).max(140.));
                    if !split && visible > 625. {
                        self.portal.art.account(ui, 128., true);
                        ui.add_space(8.);
                    }
                    if split {
                        ui.set_min_height(445.);
                    }
                    self.portal.member.login_form(ui, &theme, visible < 460.);
                });
            });
            if split {
                let height = form.response.rect.height();
                ui.add_space(8.);
                ui.vertical(|ui| {
                    ui.set_width(width - left - 16.);
                    self.portal.art.account(ui, height, false);
                });
            }
        });
    }
}

impl Member {
    fn login_form(&mut self, ui: &mut Ui, theme: &Palette, short: bool) {
        let l = lang(ui);
        let busy = self.action.is_pending();
        let form = &mut self.account;
        if !short || form.register {
            ui.label(title(
                if form.register { l.join() } else { l.welcome() },
                if ui.available_width() < 300. {
                    26.
                } else {
                    31.
                },
            ));
            ui.label(
                egui::RichText::new(if form.register {
                    l.register_note()
                } else {
                    l.sign_in_intro()
                })
                .size(14.)
                .color(theme.quiet),
            );
            ui.add_space(13.);
        }
        let mut intent = None;
        ui.add_enabled_ui(!busy, |ui| {
            if !form.register {
                let (row, _) =
                    ui.allocate_exact_size(egui::vec2(ui.available_width(), 45.), Sense::hover());
                ui.painter().rect_filled(row, 13., theme.rail);
                let w = row.width() * 0.5;
                let offset = if ui.style().animation_time == 0. {
                    f32::from(form.use_code)
                } else {
                    ui.ctx().animate_value_with_time(
                        ui.make_persistent_id("login-tab"),
                        f32::from(form.use_code),
                        0.15,
                    )
                };
                let tab = Rect::from_min_size(
                    row.min + egui::vec2(w * offset, 0.),
                    egui::vec2(w, row.height()),
                )
                .shrink(4.);
                ui.painter()
                    .rect_filled(tab, 10., theme.raised.lerp_to_gamma(theme.accent, 0.15));
                for (idx, text) in [l.password(), l.email_code()].iter().enumerate() {
                    let cell = Rect::from_min_size(
                        row.min + egui::vec2(idx as f32 * w, 0.),
                        egui::vec2(w, row.height()),
                    );
                    let r =
                        ui.interact(cell, ui.make_persistent_id(("login", idx)), Sense::click());
                    let selected = form.use_code == (idx == 1);
                    r.widget_info(|| {
                        egui::WidgetInfo::selected(egui::Role::Button, !busy, selected, *text)
                    });
                    ui.painter().text(
                        cell.center(),
                        Align2::CENTER_CENTER,
                        *text,
                        font(14.),
                        if selected {
                            theme.accent
                        } else {
                            theme.quiet.lerp_to_gamma(theme.text, motion::hover(&r))
                        },
                    );
                    if r.on_hover_cursor(egui::CursorIcon::PointingHand).clicked() && !selected {
                        form.clear_secrets();
                        form.use_code = idx == 1;
                        form.code_sent = false;
                        self.feedback = None;
                    }
                }
                ui.add_space(10.);
            }
            let caption = if form.register {
                l.username()
            } else if form.use_code {
                l.email()
            } else {
                l.identifier()
            };
            let identifier = field(ui, theme, caption, &mut form.login_name, None);
            if identifier.changed() {
                form.code_sent = false;
                form.code.clear();
            }
            let name = form.login_name.trim().to_owned();
            ui.add_space(9.);
            if form.use_code {
                if primary(
                    ui,
                    theme,
                    if form.code_sent {
                        l.resend_code()
                    } else {
                        l.send_code()
                    },
                    name.contains('@'),
                ) {
                    intent = Some(Login::Send(name.clone()));
                }
                if form.code_sent {
                    ui.add_space(6.);
                    let code = field_secret(ui, theme, l.email_code(), &mut form.code);
                    let ready = !form.code.trim().is_empty();
                    if primary(ui, theme, l.verify(), ready) || (ready && submitted(ui, &code)) {
                        intent = Some(Login::Verify(name, std::mem::take(&mut form.code)));
                    }
                }
            } else {
                let pass = field(
                    ui,
                    theme,
                    l.password(),
                    &mut form.password,
                    Some(&mut form.show_password),
                );
                if submitted(ui, &identifier) {
                    pass.request_focus();
                }
                ui.add_space(13.);
                let ready = !name.is_empty() && !form.password.is_empty();
                if primary(
                    ui,
                    theme,
                    if form.register {
                        l.sign_up()
                    } else {
                        l.sign_in()
                    },
                    ready,
                ) || (ready && submitted(ui, &pass))
                {
                    form.show_password = false;
                    intent = Some(Login::Password(
                        name,
                        std::mem::take(&mut form.password),
                        form.register,
                    ));
                }
            }
            ui.add_space(6.);
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    egui::RichText::new(if form.register {
                        l.already()
                    } else {
                        l.new_here()
                    })
                    .size(14.)
                    .color(theme.quiet),
                );
                if ui
                    .link(
                        title(
                            if form.register {
                                l.sign_in()
                            } else {
                                l.sign_up()
                            },
                            14.,
                        )
                        .color(theme.accent),
                    )
                    .clicked()
                {
                    let register = !form.register;
                    form.clear_secrets();
                    form.register = register;
                    form.use_code = false;
                    form.code_sent = false;
                    self.feedback = None;
                }
            });
        });
        if busy {
            ui.spinner();
        }
        if let Some(message) = &self.feedback {
            ui.label(message);
        }
        if let Some(intent) = intent {
            self.begin(ui.ctx(), move || intent.execute());
        }
    }
}

enum Login {
    Password(String, String, bool),
    Send(String),
    Verify(String, String),
}
impl Login {
    fn execute(self) -> crate::api::Result<Effect> {
        match self {
            Self::Password(name, password, register) => {
                let authenticate = if register {
                    account::register
                } else {
                    account::login
                };
                authenticate(&name, &password).map(Effect::Session)
            }
            Self::Send(email) => account::send_code(&email).map(|()| Effect::CodeSent),
            Self::Verify(email, code) => {
                account::verify_code(&email, code.trim()).map(Effect::Session)
            }
        }
    }
}
