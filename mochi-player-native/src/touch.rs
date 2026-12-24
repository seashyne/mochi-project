use crate::play::Input;
use eframe::egui::{self, Event, Pos2, Rect, TouchId, TouchPhase, Vec2};

const STICK_RADIUS: f32 = 48.0;

#[derive(Default)]
pub struct TouchControls {
    movement: Option<(TouchId, Vec2)>,
    look: Option<(TouchId, Pos2)>,
}

impl TouchControls {
    fn positions(rect: Rect) -> (Pos2, Pos2) {
        (
            rect.left_bottom() + egui::vec2(79.0, -80.0),
            rect.right_bottom() + egui::vec2(-66.0, -76.0),
        )
    }

    pub fn collect(&mut self, rect: Rect, events: &[Event], input: &mut Input) {
        let (stick, jump) = Self::positions(rect);
        for event in events {
            let Event::Touch { id, phase, pos, .. } = event else {
                continue;
            };
            match phase {
                TouchPhase::Start if rect.contains(*pos) && pos.y > rect.top() + 66.0 => {
                    if pos.distance(jump) < 44.0 {
                        input.jump = true;
                    } else if pos.distance(stick) < 88.0 && self.movement.is_none() {
                        self.movement = Some((*id, *pos - stick));
                    } else if self.look.is_none() {
                        self.look = Some((*id, *pos));
                    }
                }
                TouchPhase::Move => {
                    if let Some((finger, delta)) = &mut self.movement {
                        if finger == id {
                            *delta = *pos - stick;
                        }
                    }
                    if let Some((finger, last)) = &mut self.look {
                        if finger == id {
                            let delta = *pos - *last;
                            input.orbit += glam::Vec2::new(delta.x, delta.y);
                            *last = *pos;
                        }
                    }
                }
                TouchPhase::End | TouchPhase::Cancel => {
                    if self.movement.is_some_and(|(finger, _)| finger == *id) {
                        self.movement = None;
                    }
                    if self.look.is_some_and(|(finger, _)| finger == *id) {
                        self.look = None;
                    }
                }
                _ => {}
            }
        }
        if let Some((_, delta)) = self.movement {
            input.movement += glam::Vec2::new(delta.x, -delta.y) / STICK_RADIUS;
        }
    }

    pub fn draw(&self, rect: Rect, painter: &egui::Painter, jump_label: &str) {
        let (stick, jump) = Self::positions(rect);
        let offset = self
            .movement
            .map(|(_, delta)| {
                if delta.length() > STICK_RADIUS {
                    delta.normalized() * STICK_RADIUS
                } else {
                    delta
                }
            })
            .unwrap_or(Vec2::ZERO);
        let fill = egui::Color32::from_rgba_unmultiplied(22, 28, 50, 175);
        let outline = egui::Stroke::new(1.0, egui::Color32::from_gray(140));
        painter.circle(stick, STICK_RADIUS, fill, outline);
        painter.circle_filled(stick + offset, 22.0, egui::Color32::from_rgb(151, 164, 255));
        painter.circle(jump, 37.0, fill, outline);
        painter.text(
            jump,
            egui::Align2::CENTER_CENTER,
            jump_label,
            egui::FontId::proportional(16.0),
            egui::Color32::WHITE,
        );
    }
}
