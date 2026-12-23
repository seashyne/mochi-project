//! Guest account page. Credentials are cleared on navigation, mode change and submit.
use super::{
    account,
    login_fields::{field, field_secret, primary, submitted},
    Effect, Member,
};
use crate::app::{
    language::lang,
    portal::{
        motion,
        typography::{font, title},
        Palette,
    },
};
use eframe::egui::{self, Align2, Rect, Sense, Ui};

impl Member {
    pub(in crate::app::portal) fn login_form(
        &mut self,
        ui: &mut Ui,
        theme: &Palette,
        short: bool,
        tight: bool,
        inline: bool,
    ) {
        let l = lang(ui);
        let busy = self.action.is_pending();
        let form = &mut self.account;
        if !inline && (!short || form.register) {
            ui.vertical_centered(|ui| {
                ui.label(title(
                    if form.register { l.join() } else { l.welcome() },
                    if ui.available_width() < 300. {
                        25.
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
            });
            ui.add_space(12.);
        }
        let mut intent = None;
        ui.add_enabled_ui(!busy, |ui| {
            if !inline && !form.register {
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
            if inline {
                let count = if form.use_code && !form.code_sent {
                    2.
                } else {
                    3.
                };
                let width = (ui.available_width() + ui.spacing().item_spacing.x) / count
                    - ui.spacing().item_spacing.x;
                intent = ui
                    .horizontal_top(|ui| form.credentials(ui, theme, tight, Some(width)))
                    .inner;
                return;
            }
            intent = form.credentials(ui, theme, tight, None);
            ui.add_space(if tight { 0. } else { 6. });
            let (prompt, link) = if form.register {
                (l.already(), l.sign_in())
            } else {
                (l.new_here(), l.sign_up())
            };
            let width = |text: &str, font| {
                ui.painter()
                    .layout_no_wrap(text.to_owned(), font, theme.text)
                    .size()
                    .x
            };
            let content = width(prompt, egui::FontId::proportional(14.))
                + width(link, font(14.))
                + ui.spacing().item_spacing.x;
            let margin = ((ui.available_width() - content) * 0.5).max(0.);
            ui.horizontal_wrapped(|ui| {
                ui.add_space(margin);
                ui.label(egui::RichText::new(prompt).size(14.).color(theme.quiet));
                if ui.link(title(link, 14.).color(theme.accent)).clicked() {
                    let register = !form.register;
                    form.clear_secrets();
                    form.register = register;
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

// Preserve field IDs and submission logic when rotating between a stack and a row.
fn cell<T>(ui: &mut Ui, width: Option<f32>, space: f32, draw: impl FnOnce(&mut Ui) -> T) -> T {
    if let Some(width) = width {
        ui.vertical(|ui| {
            ui.set_width(width);
            draw(ui)
        })
        .inner
    } else {
        if space > 0. {
            ui.add_space(space);
        }
        draw(ui)
    }
}

impl super::account_ui::State {
    fn credentials(
        &mut self,
        ui: &mut Ui,
        theme: &Palette,
        tight: bool,
        width: Option<f32>,
    ) -> Option<Login> {
        let l = lang(ui);
        let caption = if self.register {
            l.username()
        } else if self.use_code {
            l.email()
        } else {
            l.identifier()
        };
        let identifier = cell(ui, width, 0., |ui| {
            field(ui, theme, caption, &mut self.login_name, None, tight)
        });
        if identifier.changed() {
            self.code_sent = false;
            self.code.clear();
        }
        let name = self.login_name.trim().to_owned();
        if self.use_code {
            if !self.code_sent || width.is_none() {
                let label = if self.code_sent {
                    l.resend_code()
                } else {
                    l.send_code()
                };
                if cell(ui, width, 9., |ui| {
                    primary(ui, theme, label, name.contains('@'))
                }) {
                    return Some(Login::Send(name));
                }
            }
            if self.code_sent {
                let code = cell(ui, width, 6., |ui| {
                    field_secret(ui, theme, l.email_code(), &mut self.code, tight)
                });
                let ready = !self.code.trim().is_empty();
                if cell(ui, width, 0., |ui| primary(ui, theme, l.verify(), ready))
                    || (ready && submitted(ui, &code))
                {
                    return Some(Login::Verify(name, std::mem::take(&mut self.code)));
                }
            }
        } else {
            let pass = cell(ui, width, 9., |ui| {
                field(
                    ui,
                    theme,
                    l.password(),
                    &mut self.password,
                    Some(&mut self.show_password),
                    tight,
                )
            });
            if submitted(ui, &identifier) {
                pass.request_focus();
            }
            let ready = !name.is_empty() && !self.password.is_empty();
            let label = if self.register {
                l.sign_up()
            } else {
                l.sign_in()
            };
            if cell(ui, width, 13., |ui| primary(ui, theme, label, ready))
                || (ready && submitted(ui, &pass))
            {
                self.show_password = false;
                return Some(Login::Password(
                    name,
                    std::mem::take(&mut self.password),
                    self.register,
                ));
            }
        }
        None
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
