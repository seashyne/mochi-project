use super::{controls, label, App, Effect, Resource};
use crate::api::social;
use eframe::egui::{self, TextEdit, Ui};

impl App {
    pub(super) fn messages_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let Some(token) = member.token() else {
            return;
        };
        let busy = member.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            member.social.inbox = Resource::default();
        }
        let auth = token.clone();
        member
            .social
            .inbox
            .ensure(ui.ctx(), move || social::inbox(&auth));
        let mut select = None;
        let active = member.social.peer.clone();
        if let Some(threads) = member.social.inbox.read(ui) {
            label(ui, l.inbox());
            if threads.is_empty() {
                ui.label(l.empty_inbox());
            }
            for thread in threads {
                let name = if thread.unread > 0 {
                    format!("{} ({})", thread.name, thread.unread)
                } else {
                    thread.name.clone()
                };
                if ui
                    .selectable_label(active.as_deref() == Some(thread.peer_id.as_str()), name)
                    .on_hover_text(format!("@{}", thread.username))
                    .clicked()
                {
                    select = Some((thread.peer_id.clone(), thread.unread));
                }
            }
            if let Some(thread) = threads
                .iter()
                .find(|thread| Some(thread.peer_id.as_str()) == active.as_deref())
            {
                ui.add_space(13.0);
                label(ui, &thread.name);
                egui::ScrollArea::vertical()
                    .id_salt(&thread.peer_id)
                    .max_height(240.0)
                    .stick_to_bottom(true)
                    .show(ui, |ui| {
                        for message in &thread.messages {
                            ui.add(
                                egui::Label::new(format!(
                                    "{}: {}",
                                    if message.is_self {
                                        l.you()
                                    } else {
                                        &message.author
                                    },
                                    message.body
                                ))
                                .wrap(),
                            );
                        }
                    });
            }
        }
        if let Some((id, unread)) = select.filter(|_| !busy) {
            member.open_chat(id.clone());
            if unread > 0 {
                member.begin(ui.ctx(), move || {
                    social::mark_read(&token, &id).map(|()| Effect::ReadMessage)
                });
                return;
            }
        }
        ui.add_space(12.0);
        label(ui, l.message());
        if ui
            .add_enabled(
                !busy,
                TextEdit::singleline(&mut member.social.recipient)
                    .hint_text(l.recipient())
                    .char_limit(100),
            )
            .changed()
        {
            member.social.peer = None;
        }
        ui.add_enabled(
            !busy,
            TextEdit::multiline(&mut member.social.message)
                .hint_text(l.compose())
                .desired_rows(2)
                .char_limit(1000),
        );
        if controls(
            ui,
            !busy
                && !member.social.recipient.trim().is_empty()
                && !member.social.message.trim().is_empty(),
            l.send(),
        ) {
            let to = member.social.recipient.trim().to_owned();
            let body = member.social.message.trim().to_owned();
            member.begin(ui.ctx(), move || {
                social::send_message(&token, &to, &body).map(Effect::Message)
            });
        }
    }
}
