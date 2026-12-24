use super::{language::Language, performance::Performance};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::PathBuf,
    time::{Duration, Instant},
};
#[derive(Clone, Copy, Deserialize, Serialize, PartialEq)]
struct Camera {
    sensitivity: f32,
    invert_y: bool,
    #[serde(default)]
    performance: Performance,
    #[serde(default)]
    language: Language,
    #[serde(default)]
    reduced_motion: bool,
}
pub(super) struct Preferences {
    path: Option<PathBuf>,
    saved: Camera,
    pub performance: Performance,
    pub language: Language,
    pub reduced_motion: bool,
    changed_at: Option<Instant>,
}
impl Preferences {
    pub fn load(directory: Option<&std::path::Path>) -> (Self, f32, bool) {
        let path = directory.map(|path| path.join("camera.json"));
        let saved = path
            .as_ref()
            .and_then(|file| fs::read(file).ok())
            .and_then(|data| serde_json::from_slice::<Camera>(&data).ok())
            .filter(|p| (0.0015..=0.012).contains(&p.sensitivity))
            .unwrap_or(Camera {
                sensitivity: 0.004,
                invert_y: false,
                performance: Performance::default(),
                language: Language::default(),
                reduced_motion: false,
            });
        (
            Self {
                path,
                saved,
                performance: saved.performance,
                language: saved.language,
                reduced_motion: saved.reduced_motion,
                changed_at: None,
            },
            saved.sensitivity,
            saved.invert_y,
        )
    }
    pub fn sync(&mut self, ctx: &eframe::egui::Context, sensitivity: f32, invert_y: bool) {
        let next = Camera {
            sensitivity,
            invert_y,
            performance: self.performance,
            language: self.language,
            reduced_motion: self.reduced_motion,
        };
        if self.saved != next {
            self.saved = next;
            self.changed_at = Some(Instant::now());
        }
        if let Some(when) = self.changed_at {
            let wait = Duration::from_millis(350).saturating_sub(when.elapsed());
            if wait.is_zero() {
                self.flush();
            } else {
                ctx.request_repaint_after(wait);
            }
        }
    }
    fn flush(&mut self) {
        if self.changed_at.take().is_none() {
            return;
        }
        if let Some(file) = &self.path {
            let result = fs::create_dir_all(file.parent().unwrap_or(file))
                .and_then(|_| fs::write(file, serde_json::to_vec(&self.saved)?));
            if let Err(error) = result {
                eprintln!("TONNAM camera settings {error}");
            }
        }
    }
}
impl Drop for Preferences {
    fn drop(&mut self) {
        self.flush();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restores_camera_and_rejects_unsupported_sensitivity() {
        let dir = std::env::temp_dir().join(format!("tonnam-preferences-{}", std::process::id()));
        let (mut prefs, _, _) = Preferences::load(Some(&dir));
        prefs.language = Language::Id;
        prefs.reduced_motion = true;
        prefs.sync(&Default::default(), 0.007, true);
        drop(prefs);
        let (prefs, sensitivity, invert) = Preferences::load(Some(&dir));
        assert_eq!((sensitivity, invert), (0.007, true));
        assert!(prefs.reduced_motion);
        assert_eq!(prefs.language, Language::Id);
        fs::write(
            dir.join("camera.json"),
            br#"{"sensitivity":42,"invert_y":true}"#,
        )
        .unwrap();
        let (_, sensitivity, invert) = Preferences::load(Some(&dir));
        assert_eq!((sensitivity, invert), (0.004, false));
        fs::remove_file(dir.join("camera.json")).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
