use serde::Deserialize;

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub(super) struct PlatformAccess {
    pub(super) desktop: Option<bool>,
    pub(super) mobile: Option<bool>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub(super) struct Settings {
    pub(super) playability: Option<String>,
    pub(super) paid_access_enabled: bool,
    pub(super) playable_devices: PlatformAccess,
    pub(super) gravity: Option<f32>,
    pub(super) avatar_scale: Option<f32>,
    pub(super) walk_speed: Option<f32>,
    pub(super) sprint_multiplier: Option<f32>,
    pub(super) jump_power: Option<f32>,
    pub(super) fall_respawn_y: Option<f32>,
    pub(super) camera_min_zoom: Option<f32>,
    pub(super) camera_max_zoom: Option<f32>,
    pub(super) camera_mode: Option<String>,
    pub(super) allow_shift_lock: Option<bool>,
}
