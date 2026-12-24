mod game;
mod language;
mod performance;
mod portal;
mod preferences;
mod room;

use crate::{
    catalog::{self, Game, LoadedWorld},
    gameplay::Gameplay,
    play::Player,
    render,
    touch::TouchControls,
    world::World,
};
use eframe::egui::{self, RichText, Ui};
use std::{
    path::PathBuf,
    sync::mpsc::{self, Receiver},
    thread,
};

struct Session {
    world: World,
    published_version: String,
    mesh: render::Scene,
    player: Player,
    gameplay: Gameplay,
    room: crate::room::Room,
    chat: String,
    room_open: bool,
    audio: crate::audio::Audio,
    touch: TouchControls,
    meter: performance::FrameMeter,
}

enum Location {
    Catalog,
    Loading(String, Receiver<Result<LoadedWorld, String>>),
    Playing(Box<Session>),
}

pub struct App {
    #[cfg(target_os = "android")]
    android: Option<winit::platform::android::activity::AndroidApp>,
    portal: portal::Portal,
    catalog: Option<Result<Vec<Game>, String>>,
    catalog_job: Receiver<Result<Vec<Game>, String>>,
    location: Location,
    notice: Option<String>,
    preferences: preferences::Preferences,
    sensitivity: f32,
    invert_y: bool,
    settings: bool,
}

fn background<T: Send + 'static>(
    context: &egui::Context,
    work: impl FnOnce() -> T + Send + 'static,
) -> Receiver<T> {
    let (send, receive) = mpsc::channel();
    let context = context.clone();
    thread::spawn(move || {
        let _ = send.send(work());
        context.request_repaint();
    });
    receive
}

impl App {
    pub fn new(
        ctx: &eframe::CreationContext<'_>,
        data_dir: Option<PathBuf>,
        #[cfg(target_os = "android")] android: Option<
            winit::platform::android::activity::AndroidApp,
        >,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let state = ctx
            .wgpu_render_state
            .as_ref()
            .ok_or("A native GPU backend is required")?;
        render::setup(state);
        let (preferences, sensitivity, invert_y) =
            preferences::Preferences::load(data_dir.as_deref());
        preferences.language.install(&ctx.egui_ctx);
        portal::motion::configure(&ctx.egui_ctx, preferences.reduced_motion);
        Ok(Self {
            #[cfg(target_os = "android")]
            android,
            portal: portal::Portal::new(&ctx.egui_ctx, data_dir),
            catalog: None,
            catalog_job: background(&ctx.egui_ctx, catalog::list),
            location: Location::Catalog,
            notice: None,
            preferences,
            sensitivity,
            invert_y,
            settings: false,
        })
    }

    fn controls_rect(&self, ui: &Ui) -> egui::Rect {
        let screen = ui.max_rect();
        #[cfg(target_os = "android")]
        {
            let content = self
                .android
                .as_ref()
                .map(|app| app.content_rect())
                .map(|area| {
                    let scale = ui.ctx().pixels_per_point();
                    egui::Rect::from_min_max(
                        egui::pos2(area.left as f32, area.top as f32) / scale,
                        egui::pos2(area.right as f32, area.bottom as f32) / scale,
                    )
                });
            safe_controls(screen, content)
        }
        #[cfg(not(target_os = "android"))]
        {
            screen
        }
    }

    fn select(&mut self, ctx: &egui::Context, game: Game) {
        self.notice = None;
        self.location = Location::Loading(
            game.title.clone(),
            background(ctx, move || catalog::load(&game)),
        );
    }

    fn leave(&mut self, ctx: &egui::Context) {
        game::grab(ctx, false);
        self.settings = false;
        self.location = Location::Catalog;
    }
}

impl eframe::App for App {
    fn logic(&mut self, ctx: &egui::Context, frame: &mut eframe::Frame) {
        if !matches!(self.location, Location::Playing(_)) {
            if let Some(state) = frame.wgpu_render_state() {
                render::release_scene(state)
            }
        }
        self.portal.poll(ctx);
        if let Ok(result) = self.catalog_job.try_recv() {
            self.catalog = Some(result);
        }
        if let Location::Loading(_, job) = &self.location {
            if let Ok(result) = job.try_recv() {
                self.location = match result {
                    Ok(LoadedWorld {
                        scene: mut world,
                        game_id,
                        mesh,
                        published_version,
                    }) => {
                        let mut player = Player::new(&world);
                        let gameplay =
                            Gameplay::new(&mut world, &mut player, self.portal.player_name());
                        Location::Playing(Box::new(Session {
                            published_version,
                            mesh,
                            player,
                            gameplay,
                            room: crate::room::Room::connect(
                                game_id,
                                self.portal.room_token(),
                                ctx.clone(),
                            ),
                            chat: String::new(),
                            room_open: false,
                            audio: crate::audio::Audio::new(),
                            touch: TouchControls::default(),
                            meter: Default::default(),
                            world,
                        }))
                    }
                    Err(error) => {
                        self.notice = Some(error);
                        Location::Catalog
                    }
                };
            }
        }
    }

    fn ui(&mut self, ui: &mut Ui, _: &mut eframe::Frame) {
        let l = self.preferences.language;
        match &self.location {
            Location::Catalog => self.portal(ui),
            Location::Loading(title, _) => {
                let cancel = ui
                    .vertical_centered(|ui| {
                        ui.add_space(ui.available_height() * 0.31);
                        ui.spinner();
                        ui.label(
                            RichText::new(format!("{} {title}", l.opening()))
                                .size(22.0)
                                .strong(),
                        );
                        ui.add_space(12.0);
                        ui.button(l.cancel()).clicked()
                    })
                    .inner;
                if cancel {
                    self.leave(ui.ctx());
                }
            }
            Location::Playing(_) => self.game(ui),
        }
        self.preferences
            .sync(ui.ctx(), self.sensitivity, self.invert_y);
    }

    fn clear_color(&self, _: &egui::Visuals) -> [f32; 4] {
        [0.063, 0.082, 0.141, 1.0]
    }
}

#[cfg(any(target_os = "android", test))]
fn safe_controls(screen: egui::Rect, content: Option<egui::Rect>) -> egui::Rect {
    // The NativeActivity may still report the old portrait bounds on the
    // first landscape frame, or the entire window under edge-to-edge mode.
    let mut area = content
        .filter(|area| {
            screen.expand(2.).contains_rect(*area) && area.width() >= screen.width() * 0.65
        })
        .and_then(|mut area| {
            // A fullscreen IME may report zero content height in landscape, even
            // when its extract view is hidden. Keep the top strip for the focused
            // field and preserve the system bar insets supplied by the activity.
            if screen.width() > screen.height() && area.height() == 0. {
                area.max.y = screen.top() + screen.height() * 0.42;
            }
            (area.height() >= 90.).then_some(area)
        })
        .unwrap_or(screen);
    area = screen.intersect(area);
    area.min.y = area.min.y.max(screen.top() + 24.);
    if screen.width() > screen.height() {
        if area.left() - screen.left() < 8. && screen.right() - area.right() < 8. {
            area = area.shrink2(egui::vec2(48., 0.));
        }
    } else if screen.bottom() - area.bottom() < 12. {
        area.max.y = screen.bottom() - 48.;
    }
    area
}

#[cfg(test)]
mod layout_tests {
    use super::*;
    #[test]
    fn reserves_system_controls_during_rotation_and_keyboard_input() {
        let portrait = egui::Rect::from_min_size(egui::Pos2::ZERO, egui::vec2(412., 914.));
        let landscape = egui::Rect::from_min_size(egui::Pos2::ZERO, egui::vec2(914., 412.));
        let fallback = safe_controls(landscape, Some(portrait));
        assert_eq!((fallback.left(), fallback.right()), (48., 866.));
        let known = egui::Rect::from_min_max(egui::pos2(0., 24.), egui::pos2(866., 412.));
        assert_eq!(safe_controls(landscape, Some(known)), known);
        let mut ime = known;
        ime.max.y = ime.top();
        let strip = safe_controls(landscape, Some(ime));
        assert_eq!(strip.right(), known.right());
        assert!(strip.height() >= 100. && strip.bottom() < 189.);
        ime.max.y = 145.;
        assert_eq!(safe_controls(landscape, Some(ime)), ime);
        assert_eq!(safe_controls(landscape, Some(egui::Rect::ZERO)), fallback);
        let keyboard = egui::Rect::from_min_max(egui::pos2(0., 24.), egui::pos2(412., 560.));
        assert_eq!(safe_controls(portrait, Some(keyboard)), keyboard);
        assert_eq!(safe_controls(portrait, None).bottom(), 866.);
    }
}
