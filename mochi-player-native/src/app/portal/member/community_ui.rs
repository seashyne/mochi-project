use super::{controls, label, App, Effect, Resource};
use crate::api::community;
use eframe::egui::Ui;

#[derive(Default)]
pub(super) struct State {
    pub(super) name: String,
    pub(super) description: String,
    pub(super) groups: Resource<Vec<community::Group>>,
    pub(super) news: Resource<Vec<community::Notice>>,
}

impl App {
    pub(super) fn groups_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let token = member.token();
        let busy = member.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            member.community.groups = Resource::default();
        }
        let auth = token.clone();
        member
            .community
            .groups
            .ensure(ui.ctx(), move || community::groups(auth.as_deref()));
        if let Some(auth) = token.clone() {
            ui.collapsing(l.create(), |ui| {
                ui.add(
                    eframe::egui::TextEdit::singleline(&mut member.community.name)
                        .hint_text(l.group_name())
                        .char_limit(64),
                );
                ui.add(
                    eframe::egui::TextEdit::multiline(&mut member.community.description)
                        .hint_text(l.description())
                        .char_limit(400),
                );
                if controls(
                    ui,
                    !busy && !member.community.name.trim().is_empty(),
                    l.create(),
                ) {
                    let name = member.community.name.trim().to_owned();
                    let desc = member.community.description.trim().to_owned();
                    member.begin(ui.ctx(), move || {
                        community::create(&auth, &name, &desc).map(|()| Effect::CreatedGroup)
                    });
                }
            });
        }
        let mut toggle = None;
        if let Some(groups) = member.community.groups.read(ui) {
            if groups.is_empty() {
                ui.label(l.no_groups());
            }
            for group in groups {
                super::panel(ui, |ui| {
                    label(ui, &group.name);
                    ui.label(format!("{} {}", group.members, l.members()));
                    ui.add(eframe::egui::Label::new(&group.description).wrap());
                    if controls(
                        ui,
                        token.is_some() && !busy,
                        if group.joined {
                            l.leave()
                        } else {
                            l.join_group()
                        },
                    ) {
                        toggle = Some(group.id.clone());
                    }
                });
                ui.add_space(8.0);
            }
        }
        if let (Some(token), Some(id)) = (token, toggle) {
            member.begin(ui.ctx(), move || {
                community::toggle_group(&token, &id).map(|()| Effect::Groups)
            });
        }
    }

    pub(super) fn news_ui(&mut self, ui: &mut Ui) {
        let l = crate::app::language::lang(ui);
        let member = &mut self.portal.member;
        let token = member.token();
        let busy = member.action.is_pending();
        if controls(ui, !busy, l.refresh()) {
            member.community.news = Resource::default();
        }
        let auth = token.clone();
        member
            .community
            .news
            .ensure(ui.ctx(), move || community::news(auth.as_deref()));
        let mut read = None;
        if let Some(news) = member.community.news.read(ui) {
            if news.is_empty() {
                ui.label(l.no_news());
            }
            for notice in news {
                super::panel(ui, |ui| {
                    ui.small(format!("{} · {}", notice.tag, notice.date));
                    label(ui, &notice.title);
                    ui.add(eframe::egui::Label::new(&notice.body).wrap());
                    if token.is_some() && !notice.is_read && controls(ui, !busy, l.mark_read()) {
                        read = Some(notice.id.clone());
                    }
                });
                ui.add_space(8.0);
            }
        }
        if let (Some(token), Some(id)) = (token, read) {
            member.begin(ui.ctx(), move || {
                community::mark_news_read(&token, &id).map(|()| Effect::News)
            });
        }
    }
}
