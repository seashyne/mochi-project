//! All transitions stop requesting frames when settled. The gameplay camera runs separately.
use eframe::egui::{self, Context, Id, Response, Ui};

pub(in crate::app) fn configure(ctx: &Context, reduced: bool) {
    ctx.all_styles_mut(|style| style.animation_time = if reduced { 0. } else { 0.16 });
}

pub(super) fn state(response: &Response, key: &str, active: bool) -> f32 {
    let ctx = &response.ctx;
    if ctx.global_style().animation_time == 0. {
        return f32::from(active);
    }
    ctx.animate_bool_responsive(response.id.with(key), active)
}

pub(super) fn hover(response: &Response) -> f32 {
    state(
        response,
        "hover",
        response.hovered() || response.has_focus(),
    )
}
pub(super) fn press(response: &Response) -> f32 {
    state(response, "press", response.is_pointer_button_down_on())
}

#[derive(Default)]
pub(super) struct Transition {
    current: Option<Id>,
    start: f64,
}
impl Transition {
    fn progress(&mut self, route: Id, now: f64, reduced: bool) -> f32 {
        if self.current != Some(route) {
            self.start = if self.current.is_none() {
                now - 1.
            } else {
                now
            };
            self.current = Some(route);
        }
        if reduced {
            self.start = now - 1.;
            return 1.;
        }
        egui::emath::easing::cubic_out(((now - self.start) / 0.22).clamp(0., 1.) as f32)
    }

    pub(super) fn enter(&mut self, ui: &mut Ui, route: Id) {
        let t = self.progress(route, ui.input(|i| i.time), ui.style().animation_time == 0.);
        if t < 1. {
            ui.multiply_opacity(0.25 + 0.75 * t);
            ui.add_space(10. * (1. - t));
            ui.ctx().request_repaint();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn page_entry_settles_and_respects_reduced_motion() {
        let mut motion = Transition::default();
        let a = Id::unique("a");
        let b = Id::unique("b");
        assert_eq!(motion.progress(a, 1., false), 1.);
        assert_eq!(motion.progress(b, 2., false), 0.);
        assert!((0.5..1.).contains(&motion.progress(b, 2.1, false)));
        assert_eq!(motion.progress(b, 2.3, false), 1.);
        assert_eq!(motion.progress(a, 3., true), 1.);
        assert_eq!(motion.progress(a, 3.01, false), 1.);
    }
}
