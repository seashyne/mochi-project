use super::{account, controls, label, App, Effect, Resource};
use eframe::egui::{TextEdit, Ui};

#[derive(Default)]
pub(super) struct State {
    pub(super) login_name: String,
    pub(super) register: bool,
    pub(super) password: String,
    pub(super) new_password: String,
    pub(super) devices: Resource<Vec<account::Device>>,
    pub(super) revoke: Option<(String, String)>,
    pub(super) repeat_password: String,
    pub(super) use_code: bool,
    pub(super) show_password: bool,
    pub(super) code_sent: bool,
    pub(super) code: String,
    pub(super) display_name: String,
}

impl State {
    pub(super) fn clear_secrets(&mut self) {
        self.show_password = false;
        self.code_sent = false;
        self.register = false;
        self.use_code = false;
        self.password.clear();
        self.new_password.clear();
        self.repeat_password.clear();
        self.code.clear();
        self.revoke = None;
    }
}

impl App {
    pub(super) fn account_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let busy = member.action.is_pending();
        if let Some(session) = &member.session {
            let user = session.user.clone();
            let auth = session.token.clone();
            label(ui, user.name());
            ui.label(format!("@{} · #{}", user.username, user.numeric_id));
            if user.is_verified == Some(true) {
                ui.label(l.verified());
            }
            ui.add_space(12.0);
            if controls(ui, !busy, l.my_profile()) {
                self.portal.open_profile(user.id.clone());
                return;
            }
            ui.add_space(12.0);
            label(ui, l.display_name());
            ui.label(l.name_note());
            ui.add(
                TextEdit::singleline(&mut member.account.display_name)
                    .hint_text(user.name())
                    .char_limit(30),
            );
            if controls(
                ui,
                !busy && !member.account.display_name.trim().is_empty(),
                l.save_name(),
            ) {
                let name = member.account.display_name.trim().to_owned();
                let token = auth.clone();
                member.begin(ui.ctx(), move || {
                    account::rename(&token, &name).map(Effect::Rename)
                });
            }
            ui.add_space(12.0);
            ui.collapsing(l.devices(), |ui| {
                if ui.button(l.refresh()).clicked() {
                    member.account.devices = Resource::default();
                }
                let token = auth.clone();
                member
                    .account
                    .devices
                    .ensure(ui.ctx(), move || account::devices(&token));
                if let Some(devices) = member.account.devices.read(ui) {
                    for d in devices {
                        ui.label(&d.device_label);
                        ui.small(format!("{} {}", l.seen(), d.last_seen_at));
                        if d.is_current {
                            ui.strong(l.this_device());
                        } else if controls(ui, !busy, l.sign_out_device()) {
                            member.account.revoke = Some((d.id.clone(), d.device_label.clone()));
                        }
                    }
                }
            });
            if let Some((id, device)) = member.account.revoke.clone() {
                let (yes, no) = super::confirm(
                    ui,
                    l.sign_out_device(),
                    &l.end_session().replace("{device}", &device),
                    busy,
                    None,
                );
                if yes || no {
                    member.account.revoke = None;
                }
                if yes {
                    let token = auth.clone();
                    member.begin(ui.ctx(), move || {
                        account::sign_out_device(&token, &id).map(|()| Effect::DeviceRemoved)
                    });
                }
            }
            ui.collapsing(l.change_password(), |ui| {
                ui.add(
                    TextEdit::singleline(&mut member.account.password)
                        .password(true)
                        .hint_text(l.current_password())
                        .char_limit(256),
                );
                ui.add(
                    TextEdit::singleline(&mut member.account.new_password)
                        .password(true)
                        .hint_text(l.new_password())
                        .char_limit(256),
                );
                ui.add(
                    TextEdit::singleline(&mut member.account.repeat_password)
                        .password(true)
                        .hint_text(l.repeat_password())
                        .char_limit(256),
                );
                let matches = member.account.new_password == member.account.repeat_password;
                if !member.account.repeat_password.is_empty() && !matches {
                    ui.label(l.mismatch());
                }
                if controls(
                    ui,
                    !busy
                        && matches
                        && member.account.new_password.chars().count() >= 6
                        && !member.account.password.is_empty(),
                    l.save_password(),
                ) {
                    let current = std::mem::take(&mut member.account.password);
                    let new = std::mem::take(&mut member.account.new_password);
                    member.account.repeat_password.clear();
                    let token = auth.clone();
                    member.begin(ui.ctx(), move || {
                        account::password(&token, &current, &new).map(|()| Effect::PasswordChanged)
                    });
                }
            });
            if controls(ui, !busy, l.sign_out()) {
                let token = auth.clone();
                member.begin(ui.ctx(), move || {
                    Ok(Effect::SignedOut(account::logout(&token).is_ok()))
                });
            }
        }
        if busy {
            ui.spinner();
        }

        ui.add_space(15.0);
        if controls(ui, true, crate::app::language::lang(ui).players()) {
            self.portal.goto(super::Page::Players);
        }
    }
}
