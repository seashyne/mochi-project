use super::{App, Location};
use crate::{play::Input, render, touch::TouchControls};
use eframe::egui::{self, Color32, Event, Key, RichText, Ui};

impl App {
    pub(super) fn game(&mut self, ui: &mut Ui) {
        let l = self.preferences.language;
        let hud = self.controls_rect(ui);
        let Location::Playing(session) = &mut self.location else {
            return;
        };
        let rect = ui.max_rect();
        let desktop = !cfg!(target_os = "android");
        if ui.input(|i| i.key_pressed(Key::Escape)) {
            self.settings = !self.settings;
            session.touch = TouchControls::default();
        }
        let focused = ui.input(|i| i.focused);
        if !focused || self.settings || session.room_open {
            session.touch = TouchControls::default();
        }

        let dt = ui.input(|i| i.stable_dt);
        session.room.poll(&mut session.player, dt);
        session
            .gameplay
            .network(&mut session.room, &mut session.world, &mut session.player);
        session.room.replicate(&mut session.world);
        let active = !self.settings && !session.room_open && focused;
        let fps = if active {
            session.meter.sample(ui.ctx())
        } else {
            session.meter = Default::default();
            None
        };
        if active {
            ui.input(|input| session.gameplay.input(&input.events));
            let mut input = ui.input(|i| {
                let mut input = Input::default();
                if desktop {
                    let pressed = |key| f32::from(i.key_down(key));
                    input.movement = glam::Vec2::new(
                        pressed(Key::D) - pressed(Key::A),
                        pressed(Key::W) - pressed(Key::S),
                    );
                    input.sprint = i.modifiers.shift;
                    input.jump = i.events.iter().any(|event| {
                        matches!(
                            event,
                            Event::Key {
                                key: Key::Space,
                                pressed: true,
                                repeat: false,
                                ..
                            }
                        )
                    });
                    if session.player.shift_lock {
                        let delta = i.pointer.motion().unwrap_or_else(|| i.pointer.delta());
                        input.orbit = glam::Vec2::new(delta.x, delta.y);
                    } else if i.pointer.secondary_down()
                        || i.pointer.button_released(egui::PointerButton::Secondary)
                    {
                        input.orbit = glam::Vec2::new(i.pointer.delta().x, i.pointer.delta().y);
                    }
                    input.zoom = -i.smooth_scroll_delta().y / 84.0;
                }
                input
            });
            if !desktop {
                ui.input(|i| session.touch.collect(hud, &i.events, &mut input));
            }
            session.player.advance(
                &mut session.world,
                input,
                dt,
                self.sensitivity,
                self.invert_y,
                |world, player| session.gameplay.tick(world, player),
            );
        }

        let (_, right) = session.player.basis();
        for request in session.gameplay.sounds() {
            session.audio.play(request, session.player.feet, right);
        }
        session.room.broadcast(&session.player);
        session.room.publish_bodies(&session.world);
        render::draw(
            ui,
            rect,
            &session.mesh,
            &session.player,
            &session.world,
            &self.portal.look(),
            &session.room,
        );
        if !desktop && !self.settings {
            session.touch.draw(hud, ui.painter(), l.jump());
        }
        let mut toggle_lock = desktop
            && !self.settings
            && ui.input(|i| {
                i.events.iter().any(|event| {
                    matches!(
                        event,
                        Event::Key {
                            key: Key::L,
                            pressed: true,
                            repeat: false,
                            ..
                        }
                    )
                })
            });
        let mut leave = false;
        egui::Area::new(egui::Id::unique("player_header"))
            .fixed_pos(hud.left_top() + egui::vec2(12.0, 10.0))
            .show(ui.ctx(), |ui| {
                egui::Frame::popup(ui.style()).show(ui, |ui| {
                    ui.horizontal_wrapped(|ui| {
                        if ui.button(l.games()).clicked() {
                            leave = true;
                        }
                        if ui.button(l.settings()).clicked() {
                            self.settings = !self.settings;
                        }
                        if desktop
                            && session.world.can_shift_lock
                            && ui.button("Shift Lock · L").clicked()
                        {
                            toggle_lock = true;
                        }
                        let status = super::room::status(session.room.status, l);
                        if ui.button(status).clicked() {
                            session.room_open = !session.room_open;
                            session.touch = TouchControls::default();
                        }
                        ui.label(RichText::new(&session.world.title).strong());
                        ui.small(format!("v{}", session.published_version));
                    });
                });
            });
        if desktop && toggle_lock && session.world.can_shift_lock {
            session.player.shift_lock = !session.player.shift_lock;
            grab(ui.ctx(), session.player.shift_lock);
        }
        if (!focused || self.settings || session.room_open) && session.player.shift_lock {
            session.player.shift_lock = false;
            grab(ui.ctx(), false);
        }
        if self.settings {
            egui::Window::new(l.game_settings())
                .max_width((hud.width() - 46.).clamp(210., 360.))
                .max_height((hud.height() - 60.).max(120.))
                .vscroll(true)
                .collapsible(false)
                .resizable(false)
                .anchor(egui::Align2::CENTER_CENTER, egui::Vec2::ZERO)
                .show(ui.ctx(), |ui| {
                    self.preferences.performance.settings(ui);
                    ui.add_space(8.);
                    ui.label(l.sensitivity());
                    ui.add(egui::Slider::new(&mut self.sensitivity, 0.0015..=0.012));
                    ui.checkbox(&mut self.invert_y, l.invert_y());
                    ui.add(
                        egui::Slider::new(&mut session.audio.volume, 0.0..=1.0)
                            .text(l.game_volume()),
                    );
                    let issues = session.gameplay.issues();
                    if !issues.is_empty() {
                        ui.collapsing(l.script_messages(), |ui| {
                            for issue in issues {
                                ui.small(issue);
                            }
                        });
                    }
                    if desktop {
                        ui.small(l.controls());
                    }
                    ui.horizontal_wrapped(|ui| {
                        if ui.button(l.resume()).clicked() {
                            self.settings = false;
                        }
                        if ui.button(l.respawn()).clicked() {
                            session.player.reset(&session.world);
                            self.settings = false;
                        }
                        if ui.button(l.leave()).clicked() {
                            leave = true;
                        }
                    });
                });
        }
        {
            let mut message = String::from(l.geometry());
            if session.world.sky_unavailable {
                message.push_str(" · ");
                message.push_str(l.sky_unavailable());
            } else if hud.width() >= 560. && session.world.skipped == 0 {
                message.push_str(" · ");
                message.push_str(l.materials());
            }

            if session.world.skipped > 0 {
                message.push_str(&format!(" · {} {}", l.skipped(), session.world.skipped));
            }
            ui.painter().text(
                hud.center_bottom() - egui::vec2(0.0, 9.0),
                egui::Align2::CENTER_BOTTOM,
                message,
                egui::FontId::proportional(12.0),
                Color32::WHITE,
            );
        }
        let scores = session.gameplay.scores();
        if !scores.is_empty() || session.gameplay.notice().is_some() {
            egui::Area::new(egui::Id::unique("game_scores"))
                .anchor(egui::Align2::RIGHT_TOP, egui::vec2(-14., 70.))
                .interactable(false)
                .show(ui.ctx(), |ui| {
                    egui::Frame::popup(ui.style()).show(ui, |ui| {
                        for (name, value) in scores {
                            ui.label(format!("{name}  {value}"));
                        }
                        if let Some(notice) = session.gameplay.notice() {
                            ui.label(notice);
                        }
                    });
                });
        }
        super::room::panel(ui, session, l);
        if leave {
            self.leave(ui.ctx());
        }
        if self.preferences.performance.show_meter {
            if let Some(fps) = fps {
                let rect = egui::Rect::from_min_size(
                    hud.left_top() + egui::vec2(14., 78.),
                    egui::vec2(149., 28.),
                );
                ui.painter()
                    .rect_filled(rect, 7., Color32::from_black_alpha(184));
                ui.painter().text(
                    rect.center(),
                    egui::Align2::CENTER_CENTER,
                    format!("{fps:.0} FPS  ·  {:.1} ms", 1000. / fps),
                    egui::FontId::proportional(13.),
                    Color32::WHITE,
                );
            }
        }
        self.preferences
            .performance
            .schedule(ui.ctx(), focused && !self.settings);
    }
}

pub(super) fn grab(ctx: &egui::Context, enabled: bool) {
    ctx.send_viewport_cmd(egui::ViewportCommand::CursorGrab(if enabled {
        egui::CursorGrab::Confined
    } else {
        egui::CursorGrab::None
    }));
    ctx.send_viewport_cmd(egui::ViewportCommand::CursorVisible(!enabled));
}
