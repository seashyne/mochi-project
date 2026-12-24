use super::{controls, label, App, Effect, Resource};
use crate::api::payments;
use eframe::egui::Ui;
use payments::{Provider, Providers};

#[derive(Default)]
pub(super) struct State {
    pub(super) confirmation: Option<Payment>,
    pub(super) plan: Resource<payments::Plan>,
    pub(super) packs: Resource<payments::Packs>,
    pub(super) orders: Resource<Vec<payments::Order>>,
    pub(super) plus: Resource<payments::Membership>,
}

pub(super) enum Payment {
    Order {
        pack: Option<String>,
        title: String,
        provider: Provider,
        amount: u32,
    },
    Cancel,
}

fn price(amount: u32, provider: Provider) -> String {
    format!(
        "{}.{:02} {}",
        amount / 100,
        amount % 100,
        provider.currency()
    )
}

fn options(
    ui: &mut Ui,
    providers: &Providers,
    title: &str,
    pack: Option<&str>,
    thb: u32,
    usd: u32,
    ready: bool,
) -> Option<Payment> {
    let mut picked = None;
    ui.label(format!(
        "{}   ·   {}",
        price(thb, Provider::PromptPay),
        price(usd, Provider::Stripe)
    ));
    ui.horizontal_wrapped(|ui| {
        for (available, provider, amount, button) in [
            (providers.promptpay, Provider::PromptPay, thb, "PromptPay"),
            (providers.stripe, Provider::Stripe, usd, "Stripe"),
        ] {
            if available && controls(ui, ready, button) {
                picked = Some(Payment::Order {
                    pack: pack.map(str::to_owned),
                    title: title.to_owned(),
                    provider,
                    amount,
                });
            }
        }
    });
    picked
}

fn availability(ui: &mut Ui, providers: &Providers) {
    let l = crate::app::language::lang(ui);
    if !providers.promptpay && !providers.stripe {
        ui.label(l.checkout_off());
    }
}

impl App {
    pub(super) fn payments_ui(&mut self, ui: &mut Ui, plus: bool) {
        let l = crate::app::language::lang(ui);
        let m = &mut self.portal.member;
        let auth = m.token();
        let busy = m.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            m.billing.plan = Resource::default();
            m.billing.packs = Resource::default();
            m.billing.orders = Resource::default();
            m.billing.plus = Resource::default();
            m.collection.wallet = Resource::default();
        }
        ui.add_space(8.);
        if plus {
            let mut inactive = false;
            if let Some(token) = auth.clone() {
                m.billing
                    .plus
                    .ensure(ui.ctx(), move || payments::plus(&token));
                if let Some(status) = m.billing.plus.read(ui) {
                    inactive = !status.active;
                    if status.active {
                        label(ui, &format!("{} · {}", l.active(), status.tier));
                        if controls(ui, !busy, l.cancel_plus()) {
                            m.billing.confirmation = Some(Payment::Cancel);
                        }
                    } else {
                        ui.label(l.inactive());
                    }
                }
            }
            m.billing.plan.ensure(ui.ctx(), payments::plan);
            if let Some(plan) = m.billing.plan.read(ui) {
                let p = &plan.plan;
                ui.add_space(8.);
                label(ui, &format!("{} MC {}", p.monthly_coins_grant, l.monthly()));
                if p.all_themes_free {
                    ui.label(l.included());
                }
                if let Some(intent) = options(
                    ui,
                    &plan.providers,
                    l.plan(),
                    None,
                    p.price_thb_satang,
                    p.price_usd_cents,
                    inactive && !busy,
                ) {
                    m.billing.confirmation = Some(intent);
                }
                availability(ui, &plan.providers);
            }
        } else {
            m.billing.packs.ensure(ui.ctx(), payments::packs);
            if let Some(snapshot) = m.billing.packs.read(ui) {
                availability(ui, &snapshot.providers);
                for pack in &snapshot.packs {
                    super::panel(ui, |ui| {
                        label(ui, &pack.label);
                        ui.label(format!(
                            "{} MC + {} {} MC",
                            pack.coins,
                            l.bonus(),
                            pack.bonus_coins
                        ));
                        if let Some(intent) = options(
                            ui,
                            &snapshot.providers,
                            &pack.label,
                            Some(&pack.id),
                            pack.thb_satang,
                            pack.usd_cents,
                            auth.is_some() && !busy,
                        ) {
                            m.billing.confirmation = Some(intent);
                        }
                    });
                    ui.add_space(6.);
                }
            }
        }
        if let Some(token) = auth {
            ui.add_space(12.);
            label(ui, l.orders());
            let bearer = token.clone();
            m.billing
                .orders
                .ensure(ui.ctx(), move || payments::orders(&bearer));
            if let Some(orders) = m.billing.orders.read(ui) {
                if orders.is_empty() {
                    ui.label(l.empty_orders());
                }
                for o in orders {
                    ui.label(format!(
                        "{} · {} MC · {} · {}",
                        o.created_at.get(..10).unwrap_or(&o.created_at),
                        o.coins_amount,
                        o.provider,
                        o.status
                    ));
                    ui.small(&o.id);
                }
            }
            if let Some(intent) = &m.billing.confirmation {
                let text = match intent {
                    Payment::Cancel => l.cancel_question().to_string(),
                    Payment::Order {
                        title,
                        provider,
                        amount,
                        ..
                    } => l
                        .order_question()
                        .replace("{price}", &price(*amount, *provider))
                        .replace("{provider}", provider.name())
                        .replace("{title}", title),
                };
                let (yes, no) =
                    super::confirm(ui, l.confirm_billing(), &text, busy, m.feedback.as_deref());
                if no {
                    m.billing.confirmation = None;
                }
                if yes {
                    if let Some(intent) = m.billing.confirmation.take() {
                        m.begin(ui.ctx(), move || match intent {
                            Payment::Order { pack, provider, .. } => {
                                payments::checkout(&token, pack.as_deref(), provider)
                                    .map(Effect::Order)
                            }
                            Payment::Cancel => {
                                payments::cancel_plus(&token).map(|()| Effect::Cancelled)
                            }
                        });
                    }
                }
            }
        }
    }
}
