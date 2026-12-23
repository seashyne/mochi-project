use glam::{EulerRot, Mat4, Quat, Vec3};
use serde::Deserialize;

#[derive(Deserialize)]
struct Coordinates {
    x: f32,
    y: f32,
    z: f32,
}

impl Coordinates {
    fn vector(&self) -> Vec3 {
        Vec3::new(self.x, self.y, self.z)
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Object {
    #[serde(rename = "type")]
    kind: String,
    position: Coordinates,
    rotation: Option<Coordinates>,
    scale: Coordinates,
    color: Option<String>,
    can_collide: Option<bool>,
    anchored: Option<bool>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct PlatformAccess {
    desktop: Option<bool>,
    mobile: Option<bool>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Settings {
    playability: Option<String>,
    paid_access_enabled: bool,
    playable_devices: PlatformAccess,
    gravity: Option<f32>,
    walk_speed: Option<f32>,
    sprint_multiplier: Option<f32>,
    jump_power: Option<f32>,
    fall_respawn_y: Option<f32>,
    camera_min_zoom: Option<f32>,
    camera_max_zoom: Option<f32>,
    camera_mode: Option<String>,
    allow_shift_lock: Option<bool>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    objects: Vec<Object>,
    #[serde(default)]
    experience_settings: Settings,
    #[serde(default)]
    script_code: String,
}

pub struct Block {
    pub transform: Mat4,
    pub color: [f32; 3],
    pub min: Vec3,
    pub max: Vec3,
    pub solid: bool,
    pub hazard: bool,
}

pub struct World {
    pub title: String,
    pub blocks: Vec<Block>,
    pub skipped: usize,
    pub has_script: bool,
    pub spawn: Vec3,
    pub gravity: f32,
    pub walk: f32,
    pub sprint: f32,
    pub jump: f32,
    pub fall: f32,
    pub min_zoom: f32,
    pub max_zoom: f32,
    pub can_shift_lock: bool,
}

pub fn color(hex: Option<&str>, fallback: [f32; 3]) -> [f32; 3] {
    hex.and_then(|s| s.strip_prefix('#'))
        .filter(|s| s.len() == 6)
        .and_then(|s| u32::from_str_radix(s, 16).ok())
        .map(|value| [16, 8, 0].map(|shift| ((value >> shift) & 255) as f32 / 255.0))
        .unwrap_or(fallback)
}

impl World {
    pub fn from_manifest(title: String, json: &str) -> Result<Self, String> {
        let manifest: Manifest = serde_json::from_str(json)
            .map_err(|_| "This preview requires a published block scene manifest.".to_string())?;
        let settings = manifest.experience_settings;
        let allowed = if cfg!(target_os = "android") {
            settings.playable_devices.mobile
        } else {
            settings.playable_devices.desktop
        };
        if settings.paid_access_enabled
            || allowed == Some(false)
            || settings
                .playability
                .as_deref()
                .is_some_and(|mode| mode != "public")
        {
            return Err(
                "This preview can open only free public worlds available on this device.".into(),
            );
        }
        if settings.camera_mode.as_deref() == Some("lock_first_person") {
            return Err(
                "This world requires first-person controls, which are outside this preview.".into(),
            );
        }
        if manifest.objects.len() > 20_000 {
            return Err("This scene exceeds the native preview's 20,000 object limit.".into());
        }
        let mut blocks = Vec::new();
        let mut spawn = None;
        let mut skipped = 0;
        for object in manifest.objects {
            let hazard = object.kind == "hazard";
            let supported = matches!(
                object.kind.as_str(),
                "block" | "platform" | "spawn" | "hazard" | "coin"
            );
            if !supported || object.anchored == Some(false) {
                skipped += 1;
                continue;
            }
            let position = object.position.vector();
            let size = object.scale.vector().abs();
            if !position.is_finite() || !size.is_finite() || size.min_element() < 0.001 {
                skipped += 1;
                continue;
            }
            let angle = object
                .rotation
                .as_ref()
                .map(Coordinates::vector)
                .unwrap_or(Vec3::ZERO);
            let rotation = Quat::from_euler(EulerRot::XYZ, angle.x, angle.y, angle.z);
            let transform = Mat4::from_scale_rotation_translation(size, rotation, position);
            let half = (transform.x_axis.truncate().abs()
                + transform.y_axis.truncate().abs()
                + transform.z_axis.truncate().abs())
                / 2.0;
            if object.kind == "spawn" && spawn.is_none() {
                spawn = Some(position + Vec3::Y * (half.y + 0.08));
            }
            let solid = object.can_collide.unwrap_or(true) && object.kind != "coin";
            blocks.push(Block {
                transform,
                color: color(object.color.as_deref(), [0.40, 0.47, 0.60]),
                min: position - half,
                max: position + half,
                solid,
                hazard,
            });
        }
        if !blocks.iter().any(|block| block.solid && !block.hazard) {
            return Err("The published scene has no supported platforms.".into());
        }
        let spawn = spawn
            .or_else(|| {
                blocks.iter().find(|b| b.solid && !b.hazard).map(|b| {
                    let middle = (b.min + b.max) * 0.5;
                    Vec3::new(middle.x, b.max.y + 0.08, middle.z)
                })
            })
            .ok_or("No supported spawn surface.")?;
        let min_zoom = settings.camera_min_zoom.unwrap_or(2.0).clamp(1.0, 40.0);
        Ok(Self {
            title,
            blocks,
            skipped,
            spawn,
            has_script: !manifest.script_code.trim().is_empty(),
            gravity: settings.gravity.unwrap_or(18.0).clamp(1.0, 100.0),
            walk: settings.walk_speed.unwrap_or(7.5).clamp(1.0, 60.0),
            sprint: settings.sprint_multiplier.unwrap_or(1.55).clamp(1.0, 3.0),
            jump: settings.jump_power.unwrap_or(10.5).clamp(1.0, 50.0),
            fall: settings.fall_respawn_y.unwrap_or(spawn.y - 70.0),
            min_zoom,
            max_zoom: settings
                .camera_max_zoom
                .unwrap_or(22.0)
                .clamp(min_zoom, 60.0),
            can_shift_lock: settings.allow_shift_lock.unwrap_or(true),
        })
    }
}
