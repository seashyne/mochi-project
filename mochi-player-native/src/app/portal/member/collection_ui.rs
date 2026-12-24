use super::{controls, label, App, Effect, Resource};
use crate::api::{commerce, payments};
use crate::app::portal::{cards, theme::Palette, Page};
use eframe::egui::{self, Ui};

#[derive(Default)]
pub(super) struct State {
    pub(super) query: String,
    pub(super) market: Resource<Vec<commerce::Item>>,
    pub(super) themes: Resource<Vec<commerce::Item>>,
    pub(super) owned: Resource<Vec<commerce::Owned>>,
    pub(super) wallet: Resource<commerce::Wallet>,
    pub(super) ledger: Resource<Vec<commerce::Entry>>,
    pub(super) pending_purchase: Option<commerce::Item>,
}

impl App {
    pub(super) fn market_ui(&mut self, ui: &mut Ui, themes: bool) {
        let l = crate::app::language::lang(ui);
        let theme = self.portal.appearance.palette();
        let m = &mut self.portal.member;
        let token = m.token();
        let busy = m.action.is_pending();
        let mut switch = false;
        let mut refresh = false;
        ui.horizontal_wrapped(|ui| {
            ui.add(
                egui::TextEdit::singleline(&mut m.collection.query)
                    .hint_text(l.search_items())
                    .desired_width(170.)
                    .char_limit(80),
            );
            switch = controls(ui, !busy, if themes { l.market() } else { l.themes() });
            refresh = controls(ui, !busy, l.refresh());
        });
        if switch {
            self.portal
                .goto(if themes { Page::Market } else { Page::Themes });
            return;
        }
        let catalog = if themes {
            &mut m.collection.themes
        } else {
            &mut m.collection.market
        };
        if refresh {
            *catalog = Resource::default();
            m.collection.owned = Resource::default();
            m.collection.wallet = Resource::default();
            m.billing.plus = Resource::default();
        }
        catalog.ensure(ui.ctx(), move || {
            commerce::marketplace(themes.then_some("theme"))
        });
        let mut unlocked = false;
        if let Some(auth) = token.clone() {
            m.collection
                .owned
                .ensure(ui.ctx(), move || commerce::inventory(&auth));
            if themes {
                let auth = token.clone().unwrap();
                m.billing
                    .plus
                    .ensure(ui.ctx(), move || payments::plus(&auth));
                m.billing.plan.ensure(ui.ctx(), payments::plan);
                unlocked = m
                    .billing
                    .plus
                    .data()
                    .is_some_and(|s| s.as_ref().is_ok_and(|s| s.active))
                    && m.billing
                        .plan
                        .data()
                        .is_some_and(|s| s.as_ref().is_ok_and(|s| s.plan.all_themes_free));
            }
        }
        let mut buy = None;
        let mut apply = None;
        let inventory = if token.is_some() {
            m.collection.owned.read(ui)
        } else {
            None
        };
        ui.add_space(8.);
        if let Some(items) = catalog.read(ui) {
            let query = m.collection.query.trim().to_lowercase();
            let filtered = items
                .iter()
                .filter(|i| {
                    (i.slot == "theme") == themes
                        && (i.name.to_lowercase().contains(&query)
                            || i.slot.to_lowercase().contains(&query))
                })
                .collect::<Vec<_>>();
            if filtered.is_empty() {
                ui.label(if query.is_empty() {
                    l.no_items()
                } else {
                    l.no_results()
                });
            }
            let count = (ui.available_width() / 270.).floor().clamp(1., 4.) as usize;
            for row in filtered.chunks(count) {
                ui.columns(count, |columns| {
                    for (item, col) in row.iter().zip(columns) {
                        let owned = inventory
                            .is_some_and(|list| list.iter().any(|entry| entry.item_id == item.id));
                        let palette = Palette::preset(&item.id);
                        super::panel(col, |ui| {
                            if let Some((_, p)) = palette {
                                let (rect, _) = ui.allocate_exact_size(
                                    egui::vec2(ui.available_width(), 50.),
                                    egui::Sense::hover(),
                                );
                                ui.painter().rect_filled(rect, 8., p.bg);
                                for (i, c) in [p.rail, p.card, p.quiet, p.text, p.accent]
                                    .into_iter()
                                    .enumerate()
                                {
                                    ui.painter().circle_filled(
                                        rect.left_center() + egui::vec2(25. + i as f32 * 30., 0.),
                                        11.,
                                        c,
                                    );
                                }
                            }
                            label(ui, &item.name);
                            ui.label(
                                egui::RichText::new(format!(
                                    "{}   ·   {} MC",
                                    item.slot, item.price
                                ))
                                .color(theme.accent),
                            );
                            ui.allocate_ui(egui::vec2(ui.available_width(), 55.), |ui| {
                                if let Some(text) = &item.description {
                                    ui.add(
                                        egui::Label::new(
                                            egui::RichText::new(text).color(theme.quiet),
                                        )
                                        .wrap(),
                                    );
                                }
                            });
                            if themes && (unlocked || owned || item.price == 0) && palette.is_some()
                            {
                                if ui.add(cards::button(l.apply(), &theme)).clicked() {
                                    apply = Some(item.id.clone());
                                }
                            } else if owned {
                                ui.strong(l.owned());
                            } else if token.is_some()
                                && controls(ui, inventory.is_some() && !busy, l.review_purchase())
                            {
                                buy = Some((*item).clone());
                            }
                        });
                    }
                });
                ui.add_space(6.);
            }
        }
        if let Some(id) = apply {
            self.portal.appearance.apply_preset(ui.ctx(), &id);
            m.feedback = Some(l.applied().into());
        }
        if let Some(item) = buy {
            m.collection.pending_purchase = Some(item);
            m.feedback = None;
            m.collection.wallet = Resource::default();
        }
        if let (Some(item), Some(auth)) = (m.collection.pending_purchase.clone(), token) {
            let bearer = auth.clone();
            m.collection
                .wallet
                .ensure(ui.ctx(), move || commerce::wallet(&bearer));
            let mut buy = false;
            let mut cancel = false;
            egui::Modal::new(egui::Id::unique("checkout")).show(ui.ctx(), |ui| {
                ui.set_max_width((ui.ctx().content_rect().width() - 50.).clamp(145., 340.));
                label(ui, l.review_purchase());
                ui.label(format!("{} · {} MC", item.name, item.price));
                let balance = m.collection.wallet.read(ui).map(|wallet| wallet.balance);
                if let Some(balance) = balance {
                    ui.label(format!("{} {balance} MC", l.balance()));
                    if balance < item.price {
                        ui.label(l.insufficient());
                    }
                }
                if let Some(error) = &m.feedback {
                    ui.label(error);
                }
                ui.horizontal_wrapped(|ui| {
                    buy = controls(
                        ui,
                        !busy && balance.is_some_and(|coins| coins >= item.price),
                        l.buy(),
                    );
                    cancel = controls(ui, !busy, l.cancel());
                });
            });
            if cancel {
                m.collection.pending_purchase = None;
            }
            if buy {
                m.begin(ui.ctx(), move || {
                    commerce::buy(&auth, &item.id).map(|()| Effect::Purchase)
                });
            }
        }
    }
    pub(super) fn inventory_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let Some(token) = member.token() else {
            return;
        };
        if ui.button(l.refresh()).clicked() {
            member.collection.owned = Resource::default();
        }
        member
            .collection
            .owned
            .ensure(ui.ctx(), move || commerce::inventory(&token));
        if let Some(items) = member.collection.owned.read(ui) {
            if items.is_empty() {
                ui.label(l.empty_inventory());
            }
            for entry in items {
                super::panel(ui, |ui| {
                    if let Some(item) = &entry.item {
                        label(ui, &item.name);
                        ui.small(&item.slot);
                    } else {
                        ui.label(format!("{} · {}", l.unavailable_item(), entry.item_id));
                    }
                });
                ui.add_space(8.0);
            }
        }
    }

    pub(super) fn wallet_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let Some(token) = member.token() else {
            return;
        };
        if ui.button(l.refresh()).clicked() {
            member.collection.wallet = Resource::default();
            member.collection.ledger = Resource::default();
        }
        let auth = token.clone();
        member
            .collection
            .ledger
            .ensure(ui.ctx(), move || commerce::ledger(&auth));
        member
            .collection
            .wallet
            .ensure(ui.ctx(), move || commerce::wallet(&token));
        if let Some(wallet) = member.collection.wallet.read(ui) {
            label(ui, l.coins());
            ui.heading(format!("{} MC", wallet.balance));
        }
        ui.add_space(14.);
        label(ui, l.transactions());
        if let Some(list) = member.collection.ledger.read(ui) {
            if list.is_empty() {
                ui.label(l.no_transactions());
            }
            for item in list {
                ui.label(format!(
                    "{} · {:+} MC · {}",
                    item.created_at.get(..10).unwrap_or(&item.created_at),
                    item.delta,
                    item.reason
                ));
                ui.small(format!("{} {} MC", l.after(), item.balance_after));
            }
        }
    }
}
