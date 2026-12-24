use eframe::egui::{self, Ui};
use std::time::{Duration, Instant};

/// Counts distinct UI frames over a time window. Extra layout passes do not
/// count as frames and a long pause resets the sample.
#[derive(Default)]
pub(super) struct FrameMeter {
    last: Option<Instant>,
    last_frame: Option<u64>,
    elapsed: Duration,
    frames: u32,
    fps: Option<f32>,
}

impl FrameMeter {
    pub fn sample(&mut self, ctx: &egui::Context) -> Option<f32> {
        self.record(ctx.cumulative_frame_nr(), Instant::now());
        self.fps
    }
    fn record(&mut self, id: u64, now: Instant) {
        if self.last_frame == Some(id) {
            return;
        }
        self.last_frame = Some(id);
        let Some(previous) = self.last.replace(now) else {
            return;
        };
        let interval = now.saturating_duration_since(previous);
        if interval > Duration::from_secs(1) {
            self.frames = 0;
            self.elapsed = Duration::ZERO;
            self.fps = None;
            return;
        }
        self.elapsed += interval;
        self.frames += 1;
        if self.elapsed >= Duration::from_millis(750) {
            self.fps = Some(self.frames as f32 / self.elapsed.as_secs_f32());
            self.elapsed = Duration::ZERO;
            self.frames = 0;
        }
    }
}

#[derive(Clone, Copy, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(default)]
pub(super) struct Performance {
    target: u16,
    pub show_meter: bool,
}
impl Performance {
    pub fn settings(&mut self, ui: &mut Ui) {
        let l = super::language::lang(ui);
        ui.label(super::portal::typography::title(l.frame_rate(), 18.));
        ui.horizontal_wrapped(|ui| {
            for (value, label) in [(0, l.auto()), (30, "30"), (60, "60"), (120, "120")] {
                ui.selectable_value(&mut self.target, value, label);
            }
        });
        ui.checkbox(&mut self.show_meter, l.fps());
        ui.small(l.fps_note());
    }
    pub fn schedule(self, ctx: &egui::Context, active: bool) {
        if !active {
            ctx.request_repaint_after(Duration::from_millis(250));
            return;
        }
        // Frame requests are advisory. Input events can wake the UI earlier.
        match self.target {
            30 | 60 | 120 => ctx.request_repaint_after_secs(1. / self.target as f32),
            _ if cfg!(target_os = "android") => ctx.request_repaint_after_secs(1. / 30.),
            _ => ctx.request_repaint(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn measures_elapsed_frames_ignoring_repeated_layout_and_pause() {
        let start = Instant::now();
        let mut meter = FrameMeter::default();
        for n in 0..=40 {
            for _ in 0..2 {
                meter.record(n, start + Duration::from_millis(n * 20));
            }
        }
        assert!((meter.fps.unwrap() - 50.).abs() < 0.01);
        meter.record(41, start + Duration::from_secs(5));
        assert_eq!(meter.fps, None);
    }
}
