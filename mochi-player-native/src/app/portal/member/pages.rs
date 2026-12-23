use super::{controls, panel, App, Page};
use crate::app::language::lang;
use eframe::egui::Ui;

impl App {
    pub(in crate::app::portal) fn portal_member(&mut self, ui: &mut Ui, page: Page) {
        let l = lang(ui);
        if page == Page::Account && !self.portal.member.signed_in() {
            self.login_page(ui);
            return;
        }
        super::super::brand::page_title(ui, page, &self.portal.appearance.palette());
        ui.add_space(10.0);
        if let Some(feedback) = &self.portal.member.feedback {
            ui.label(feedback);
            ui.add_space(5.0);
        }
        if page == Page::Friends && ui.button(l.players()).clicked() {
            self.portal.goto(Page::Players);
            return;
        }
        if page.requires_account() && self.portal.member.session.is_none() {
            ui.label(l.required());
            if ui.button(l.sign_in()).clicked() {
                self.portal.goto(Page::Account);
                self.portal.after_login = Some(page);
            }
            return;
        }
        if self.portal.member.session.is_none()
            && matches!(
                page,
                Page::Groups | Page::Market | Page::Themes | Page::News | Page::TopUp | Page::Plus
            )
            && controls(ui, true, l.sign_in())
        {
            self.portal.goto(Page::Account);
            self.portal.after_login = Some(page);
            return;
        }
        match page {
            Page::Avatar => self.avatar_ui(ui),
            Page::Trade => self.trade_ui(ui),
            Page::TopUp | Page::Plus => self.payments_ui(ui, page == Page::Plus),
            Page::Account => panel(ui, |ui| self.account_ui(ui)),
            Page::Players => panel(ui, |ui| self.profile_ui(ui)),
            Page::Friends => panel(ui, |ui| self.friends_ui(ui)),
            Page::Messages => panel(ui, |ui| self.messages_ui(ui)),
            Page::Groups => self.groups_ui(ui),
            Page::News => self.news_ui(ui),
            Page::Market | Page::Themes => self.market_ui(ui, page == Page::Themes),
            Page::Inventory => self.inventory_ui(ui),
            Page::Wallet => self.wallet_ui(ui),
            _ => {}
        }
    }
}
