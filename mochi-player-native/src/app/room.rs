use super::{language::Language, Session};
use crate::room::Status;
use eframe::egui;

pub(super) fn panel(ui: &egui::Ui, session: &mut Session, language: Language) {
    if !session.room_open {
        return;
    }
    let connected = session.room.status == Status::Online;
    egui::Window::new(language.room())
        .open(&mut session.room_open)
        .anchor(egui::Align2::CENTER_TOP, egui::vec2(0., 62.))
        .max_width((ui.max_rect().width() - 36.).clamp(220., 420.))
        .max_height(ui.max_rect().height() * 0.65)
        .collapsible(false)
        .show(ui.ctx(), |ui| {
            if let Some(shard) = session.room.shard {
                ui.weak(format!("{} {}", language.room(), shard + 1));
            }
            ui.strong(format!(
                "{} · {}",
                language.room_players(),
                session.room.peers.len() + usize::from(connected)
            ));
            for peer in session.room.peers.values() {
                ui.label(&peer.name);
            }
            if !connected {
                ui.weak(status(session.room.status, language));
                return;
            }
            ui.separator();
            egui::ScrollArea::vertical()
                .max_height(160.)
                .stick_to_bottom(true)
                .show(ui, |ui| {
                    for (name, text) in &session.room.messages {
                        ui.label(format!("{name}  {text}"));
                    }
                });
            ui.horizontal(|ui| {
                let response = ui.add(
                    egui::TextEdit::singleline(&mut session.chat)
                        .hint_text(language.room_chat())
                        .char_limit(180)
                        .desired_width(155.),
                );
                let submitted =
                    response.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter));
                if (ui.button(language.room_send()).clicked() || submitted)
                    && session.room.chat(&session.chat)
                {
                    session.chat.clear();
                }
            });
        });
}

pub(super) fn status(status: Status, l: Language) -> &'static str {
    match status {
        Status::Connecting => l.room_connecting(),
        Status::Online => l.room(),
        Status::Offline => l.room_offline(),
    }
}
