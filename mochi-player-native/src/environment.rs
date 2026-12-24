// Keep in sync with engine/environment/{environmentTypes,atmosphereSky,celestialSkyHelpers}.ts.
use crate::world::color;
use bytemuck::{Pod, Zeroable};
use glam::Vec3;
use serde::Deserialize;

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Environment {
    pub skybox_id: String,
    pub celestial_enabled: Option<bool>,
    custom_skybox_url: Option<String>,
    custom_skybox_access_id: Option<String>,
    sky_zenith_color: Option<String>,
    sky_horizon_color: Option<String>,
    sun_azimuth: Option<f32>,
    sun_elevation: Option<f32>,
    sun_size: Option<f32>,
    moon_size: Option<f32>,
    moon_phase: Option<f32>,
    cloud_cover: Option<f32>,
    cloud_speed: Option<f32>,
    cloud_color: Option<String>,
    star_intensity: Option<f32>,
    exposure: Option<f32>,
    brightness: Option<f32>,
    ambient_intensity: Option<f32>,
    ambient_color: Option<String>,
    outdoor_ambient_color: Option<String>,
    diffuse_scale: Option<f32>,
    specular_scale: Option<f32>,
    fog_enabled: bool,
    fog_color: Option<String>,
    fog_density: Option<f32>,
}

// A row per vec4 keeps the uniform portable between Vulkan, D3D and GLES.
#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct Lighting {
    pub zenith: [f32; 4],  // w = panorama intensity, negative for procedural
    pub horizon: [f32; 4], // w = star visibility
    ground: [f32; 4],      // w = cloud speed
    mie: [f32; 4],
    pub light: [f32; 4], // w = sun radius
    direct: [f32; 4],    // w = exposure
    fill: [f32; 4],      // w = moon phase
    ambient: [f32; 4],
    outdoor: [f32; 4],
    pub fog: [f32; 4],   // w = density
    pub cloud: [f32; 4], // w = cover
    shadow: [f32; 4],
    tint: [f32; 4],
    moon: [f32; 4],
    irradiance: [[f32; 4]; 6],
}

fn smooth(lo: f32, hi: f32, v: f32) -> f32 {
    let t = ((v - lo) / (hi - lo)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}
fn direction(az: f32, el: f32) -> Vec3 {
    let (a, b) = az.to_radians().sin_cos();
    let (y, h) = el.to_radians().sin_cos();
    Vec3::new(a * h, y, b * h)
}
fn rgb(hex: &str) -> Vec3 {
    Vec3::from_array(color(Some(hex), [1.; 3]).map(|x| {
        if x <= 0.04045 {
            x / 12.92
        } else {
            ((x + 0.055) / 1.055).powf(2.4)
        }
    }))
}
fn row(c: Vec3, w: f32) -> [f32; 4] {
    c.extend(w).to_array()
}

impl Environment {
    pub fn panorama(&self) -> Option<&str> {
        if self.celestial_enabled != Some(false)
            && (self.sky_zenith_color.is_some() || self.sky_horizon_color.is_some())
        {
            return None;
        }
        self.custom_skybox_url
            .as_deref()
            .filter(|s| !s.is_empty())
            .or(self.custom_skybox_access_id.as_deref())
    }

    pub fn lighting(&self, panorama: bool) -> Lighting {
        let id = self.skybox_id.to_ascii_lowercase();
        let az = self.sun_azimuth.unwrap_or(135.).clamp(0., 360.);
        let el = self.sun_elevation.unwrap_or(55.).clamp(-10., 90.);
        let dark = id.contains("night") || id.contains("moonrise");
        let sunset = ["sunset", "dusk", "twilight"]
            .iter()
            .any(|s| id.contains(s));
        let night = dark || el < -2.;
        let day = if dark { 0. } else { smooth(-6., 18., el) };
        let dusk = if dark {
            0.
        } else {
            (-((el - 5.) / 13.).powi(2))
                .exp()
                .max(if sunset { 0.8 } else { 0. })
        };
        let blend = |n, d, s, w| rgb(n).lerp(rgb(d), day).lerp(rgb(s), dusk * w);
        let mut zenith = blend("#060c1f", "#1b63d6", "#22306a", 0.85);
        let mut horizon = blend("#182b52", "#c4e6ff", "#ff9854", 0.92);
        let mut ground = blend("#091122", "#7eb4de", "#56415c", 0.75);
        if let Some(c) = &self.sky_zenith_color {
            zenith = rgb(c)
        }
        if let Some(c) = &self.sky_horizon_color {
            horizon = rgb(c);
            ground = horizon * 0.38
        }
        let mut moon_el = az.to_radians().cos() * 68.;
        if dark && moon_el < 34. {
            moon_el = 44.
        }
        let moon = direction(az + 180., moon_el);
        let sun = if night { moon } else { direction(az, el) };
        let (base, power) = match id.as_str() {
            "day_soft" => ("#fdf4e8", 1.5),
            "day_bright" => ("#ffffff", 1.7),
            "day_haze" => ("#ffeccd", 1.4),
            "sunset" => ("#ffb37a", 1.4),
            "night_stars" => ("#8ea6d8", 0.35),
            "night_moon" => ("#b9c9ef", 0.5),
            _ => ("#fff6e5", 1.55),
        };
        let direct = if night {
            rgb("#9cb9ee") * 0.34
        } else {
            rgb(base)
                .lerp(rgb("#fff8eb"), 0.25)
                .lerp(rgb("#ff9e59"), dusk * 0.78)
                * (0.62 + 0.38 * smooth(0., 28., el))
        };
        let (fill, mut cloud, mut shadow, mut tint) = if night {
            (
                rgb("#445882") * 0.18,
                rgb("#5e749b"),
                rgb("#1a243b"),
                rgb("#9eb8e8"),
            )
        } else if dusk > 0.35 {
            (
                rgb("#d4a6cf") * 0.36,
                rgb("#ffd0a3"),
                rgb("#7a5970"),
                rgb("#ff9952"),
            )
        } else {
            (
                rgb("#a6d0ff") * 0.48,
                rgb("#ffffff"),
                rgb("#b4cbe0"),
                rgb("#fff3d6"),
            )
        };
        if let Some(c) = &self.cloud_color {
            cloud = rgb(c);
            shadow = cloud * 0.62;
            tint = horizon
        }
        let celestial = self.celestial_enabled != Some(false);
        let boost = self.star_intensity.unwrap_or(1.).clamp(0., 2.);
        let mut stars = if dark { 0.95 } else { smooth(-2., 8., -el) } * boost;
        if self.sky_zenith_color.is_some() || self.sky_horizon_color.is_some() {
            stars = stars.max((boost - 1.) * 0.9)
        }
        let brightness = self.brightness.unwrap_or(1.).clamp(0., 2.);
        let ambient = self.ambient_intensity.unwrap_or(0.5).clamp(0., 3.) * brightness;
        let exposure = self.exposure.unwrap_or(1.).clamp(0.1, 4.);
        let scale = self.diffuse_scale.unwrap_or(1.).clamp(0., 2.);
        let ibl = if dark {
            1.
        } else if night {
            0.28
        } else {
            0.65 + 0.35 * day
        };
        let presets: std::collections::HashMap<String, [[f32; 3]; 6]> =
            serde_json::from_str(include_str!("../assets/irradiance.json"))
                .expect("baked Studio irradiance");
        let irradiance = presets.get(&id).unwrap_or(&presets["day_clear"]).map(|v| {
            row(
                Vec3::from_array(v)
                    * ibl
                    * exposure
                    * self.specular_scale.unwrap_or(1.).clamp(0., 2.),
                0.,
            )
        });
        Lighting {
            irradiance,
            zenith: row(
                zenith,
                if panorama {
                    exposure * scale * ibl
                } else {
                    -1.
                },
            ),
            horizon: row(horizon, if celestial { stars.min(1.) } else { 0. }),
            ground: row(ground, self.cloud_speed.unwrap_or(1.).clamp(0., 4.)),
            mie: if night {
                row(rgb("#7ca3e6"), 0.35)
            } else {
                row(
                    rgb("#ffbe7a").lerp(rgb("#ff8442"), dusk),
                    0.45 + dusk * 0.85,
                )
            },
            light: row(
                sun,
                if celestial && !night && !panorama {
                    11. / 340. * self.sun_size.unwrap_or(1.).clamp(0.2, 3.)
                } else {
                    0.
                },
            ),
            direct: row(direct * (power * brightness * 1.12), exposure),
            fill: row(
                fill * brightness,
                self.moon_phase.unwrap_or(0.5).clamp(0., 1.),
            ),
            ambient: row(
                rgb(self.ambient_color.as_deref().unwrap_or("#ffffff")) * ambient,
                smooth(-4., 6., el),
            ),
            outdoor: row(
                rgb(self.outdoor_ambient_color.as_deref().unwrap_or("#738499")) * ambient,
                smooth(-3., 8., moon_el) * if night || el < 4. { 1. } else { 0.45 },
            ),
            fog: row(
                rgb(self.fog_color.as_deref().unwrap_or("#a8c0d8")),
                if self.fog_enabled {
                    self.fog_density.unwrap_or(0.0025).clamp(0., 0.2)
                } else {
                    0.
                },
            ),
            cloud: row(
                cloud,
                if celestial {
                    self.cloud_cover.unwrap_or(0.45).clamp(0., 1.)
                } else {
                    0.
                },
            ),
            shadow: row(shadow, 0.),
            tint: row(tint, 0.),
            moon: row(
                moon,
                if celestial {
                    14. / 340. * self.moon_size.unwrap_or(1.).clamp(0.2, 3.)
                } else {
                    0.
                },
            ),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matches_studio_day_night_and_custom_overrides() {
        let day = Environment::default().lighting(false);
        assert!((day.light[1] - 55_f32.to_radians().sin()).abs() < 1e-6);
        assert_eq!(day.fog[3], 0.);
        assert_eq!(day.cloud[3], 0.45);
        let env:Environment=serde_json::from_str(r##"{"skyboxId":"night_stars","skyZenithColor":"#ff0000","fogEnabled":true,"fogDensity":0.02,"customSkyboxUrl":"/sky.jpg"}"##).unwrap();
        assert!(env.panorama().is_none());
        let night = env.lighting(false);
        assert_eq!(night.zenith, [1., 0., 0., -1.]);
        assert_eq!(night.fog[3], 0.02);
        assert_eq!(night.light[3], 0.);
        assert_eq!(night.horizon[3], 0.95);
    }
}
