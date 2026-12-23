use super::{controls, label, App, Effect, Resource};
use crate::api::commerce;
use eframe::egui::{self, TextEdit, Ui};

#[derive(Default)]
pub(super) struct State {
    pub(super) offers: Resource<Vec<commerce::Offer>>,
    pub(super) item: String,
    pub(super) recipient: String,
    pub(super) note: String,
    pub(super) review: Option<Review>,
}

pub(super) enum Review {
    Send {
        item: String,
        name: String,
        to: String,
        note: String,
    },
    Reply {
        id: String,
        name: String,
        accept: bool,
    },
}

impl App {
    pub(super) fn trade_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let m = &mut self.portal.member;
        let Some(token) = m.token() else { return };
        let busy = m.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            m.trade.offers = Resource::default();
            m.collection.owned = Resource::default();
            m.trade.review = None;
        }
        let auth = token.clone();
        m.trade
            .offers
            .ensure(ui.ctx(), move || commerce::trades(&auth));
        let auth = token.clone();
        m.collection
            .owned
            .ensure(ui.ctx(), move || commerce::inventory(&auth));
        ui.add_space(8.);
        label(ui, l.send_offer());
        if let Some(items) = m.collection.owned.read(ui) {
            let selected = items
                .iter()
                .filter_map(|entry| entry.item.as_ref())
                .find(|item| item.id == m.trade.item);
            if items.is_empty() {
                ui.label(l.no_trade_items());
            } else {
                egui::ComboBox::from_id_salt("trade-item")
                    .selected_text(
                        selected
                            .map(|item| item.name.as_str())
                            .unwrap_or(l.choose()),
                    )
                    .show_ui(ui, |ui| {
                        for item in items.iter().filter_map(|entry| entry.item.as_ref()) {
                            ui.selectable_value(&mut m.trade.item, item.id.clone(), &item.name);
                        }
                    });
                ui.add(
                    TextEdit::singleline(&mut m.trade.recipient)
                        .hint_text(l.recipient())
                        .char_limit(100),
                );
                ui.add(
                    TextEdit::multiline(&mut m.trade.note)
                        .desired_rows(2)
                        .hint_text(l.note())
                        .char_limit(250),
                );
                let to = m.trade.recipient.trim().trim_start_matches(['#', '@']);
                if let Some(item) = selected {
                    if controls(ui, !busy && !to.is_empty(), l.review_offer()) {
                        m.trade.review = Some(Review::Send {
                            item: item.id.clone(),
                            name: item.name.clone(),
                            to: to.to_owned(),
                            note: m.trade.note.trim().to_owned(),
                        });
                    }
                }
            }
        }
        ui.add_space(14.);
        label(ui, l.history());
        if let Some(offers) = m.trade.offers.read(ui) {
            if offers.is_empty() {
                ui.label(l.no_offers());
            }
            for o in offers {
                super::panel(ui, |ui| {
                    label(ui, &o.item_name);
                    ui.label(format!(
                        "{} → {} · {}",
                        o.sender_name, o.recipient_name, o.status
                    ));
                    if let Some(note) = &o.note {
                        ui.add(egui::Label::new(note).wrap());
                    }
                    if o.status == "open" {
                        ui.horizontal_wrapped(|ui| {
                            if o.is_incoming && controls(ui, !busy, l.accept()) {
                                m.trade.review = Some(Review::Reply {
                                    id: o.id.clone(),
                                    name: o.item_name.clone(),
                                    accept: true,
                                });
                            }
                            if controls(
                                ui,
                                !busy,
                                if o.is_incoming {
                                    l.decline()
                                } else {
                                    l.withdraw_offer()
                                },
                            ) {
                                m.trade.review = Some(Review::Reply {
                                    id: o.id.clone(),
                                    name: o.item_name.clone(),
                                    accept: false,
                                });
                            }
                        });
                    }
                });
            }
        }
        if let Some(review) = &m.trade.review {
            let description = match review {
                Review::Send { name, to, .. } => {
                    l.trade_send().replace("{user}", to).replace("{item}", name)
                }
                Review::Reply {
                    name, accept: true, ..
                } => l.trade_accept().replace("{item}", name),
                Review::Reply { name, .. } => l.trade_close().replace("{item}", name),
            };
            let (yes, no) = super::confirm(
                ui,
                l.review_offer(),
                &description,
                busy,
                m.feedback.as_deref(),
            );
            if no {
                m.trade.review = None;
            }
            if yes {
                if let Some(review) = m.trade.review.take() {
                    m.begin(ui.ctx(), move || match review {
                        Review::Send { item, to, note, .. } => {
                            commerce::offer(&token, &item, &to, &note).map(|()| Effect::Trade(true))
                        }
                        Review::Reply { id, accept, .. } => {
                            commerce::respond(&token, &id, accept).map(|()| Effect::Trade(false))
                        }
                    });
                }
            }
        }
    }
}
