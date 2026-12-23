use super::{controls, label, App, Effect, Page, Resource};
use crate::api::games;
use eframe::egui::{Context, Ui};
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

#[derive(Default)]
pub(super) struct State {
    pub(super) id: String,
    pub(super) engagement: Resource<games::Engagement>,
    pub(super) snapshot: Resource<games::Snapshot>,
    pub(super) snapshot_at: Option<std::time::Instant>,
}

const REFRESH: Duration = Duration::from_secs(45);

#[derive(Default)]
pub(in crate::app::portal) struct Counts(HashMap<String, (Instant, Resource<games::Snapshot>)>);

impl Counts {
    pub(in crate::app::portal) fn visible(&mut self, ctx: &Context, id: &str) -> Option<u32> {
        let loading = self.0.values().filter(|(_, r)| r.is_pending()).count();
        let refresh = self
            .0
            .get(id)
            .is_none_or(|(then, _)| then.elapsed() >= REFRESH);
        if refresh && loading < 3 {
            let key = id.to_owned();
            let mut job = Resource::default();
            job.request(ctx, move || games::snapshot(&key, true));
            self.0.insert(id.to_owned(), (Instant::now(), job));
        }
        let (when, resource) = self.0.get_mut(id)?;
        ctx.request_repaint_after(
            REFRESH
                .saturating_sub(when.elapsed())
                .max(Duration::from_secs(1)),
        );
        if when.elapsed() >= REFRESH {
            return None;
        }
        resource.data()?.as_ref().ok()?.active_players
    }
    pub(in crate::app::portal) fn poll(&mut self) {
        for (_, resource) in self.0.values_mut() {
            let _ = resource.data();
        }
    }
}

impl App {
    pub(in crate::app::portal) fn world_info(&mut self, ui: &mut Ui, id: &str) {
        let l = crate::app::language::lang(ui);
        let m = &mut self.portal.member;
        let token = m.token();
        let busy = m.action.is_pending();
        let mut profile = None;
        let mut action = None;
        if m.world.id != id {
            m.world = State {
                id: id.to_owned(),
                ..Default::default()
            };
        }
        let key = id.to_owned();
        let auth = token.clone();
        m.world
            .engagement
            .ensure(ui.ctx(), move || games::engagement(auth.as_deref(), &key));
        if let Some(info) = m.world.engagement.read(ui) {
            ui.horizontal_wrapped(|ui| {
                for (title, count, vote) in [
                    (l.like(), info.likes_count, 1),
                    (l.dislike(), info.dislikes_count, -1),
                ] {
                    let selected = info.user_vote == vote;
                    if ui
                        .add_enabled(
                            token.is_some() && !busy,
                            eframe::egui::Button::new(format!("{title}  {count}"))
                                .selected(selected),
                        )
                        .clicked()
                    {
                        action = Some(games::Action::Vote(if selected { 0 } else { vote }));
                    }
                }
                if ui
                    .add_enabled(
                        token.is_some() && !busy,
                        eframe::egui::Button::new(format!(
                            "{}  {}",
                            l.favorite(),
                            info.favorites_count
                        ))
                        .selected(info.is_favorite),
                    )
                    .clicked()
                {
                    action = Some(games::Action::Favorite(!info.is_favorite));
                }
            });
        }
        if token.is_none() && ui.link(l.vote_login()).clicked() {
            self.portal.goto(Page::Account);
            return;
        }
        if let Some(text) = &m.feedback {
            ui.label(text);
        }
        ui.add_space(10.);
        label(ui, l.servers());
        if controls(ui, true, l.refresh())
            || m.world
                .snapshot_at
                .is_none_or(|then| then.elapsed() >= REFRESH)
        {
            m.world.snapshot = Resource::default();
            m.world.snapshot_at = Some(Instant::now());
        }
        ui.ctx()
            .request_repaint_after(REFRESH.saturating_sub(m.world.snapshot_at.unwrap().elapsed()));
        let key = id.to_owned();
        m.world
            .snapshot
            .ensure(ui.ctx(), move || games::snapshot(&key, false));
        if let Some(snapshot) = m.world.snapshot.read(ui) {
            match snapshot.active_players {
                Some(total) => {
                    ui.label(format!("{total} {}", l.playing()));
                }
                None => {
                    ui.label(l.unavailable());
                }
            }
            for room in &snapshot.servers {
                if room.capacity == 0
                    || (snapshot.active_players.is_none() && room.active_players == 0)
                {
                    continue;
                }
                ui.horizontal_wrapped(|ui| {
                    ui.label(format!(
                        "{} {} · {} / {}",
                        l.server(),
                        room.shard,
                        room.active_players,
                        room.capacity
                    ));
                    for player in &room.players {
                        if ui.link(&player.username).clicked() {
                            profile = Some(player.id.clone());
                        }
                    }
                });
            }
        }
        if let (Some(token), Some(action)) = (token, action) {
            let key = id.to_owned();
            m.begin(ui.ctx(), move || {
                games::update(&token, &key, action).map(|result| Effect::Engagement(key, result))
            });
        }
        if let Some(player) = profile {
            self.portal.open_profile(player);
        }
    }
}
