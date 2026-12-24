// Public, unauthenticated scene assets only. No file paths, redirects or external GLB references.
use crate::environment::Environment;
use image::{DynamicImage, ImageReader, RgbaImage};
use std::{
    io::Cursor,
    time::{Duration, Instant},
};
use ureq::http::Uri;

fn uri(source: &str) -> Option<Uri> {
    let url: Uri = if source.starts_with('/') && !source.starts_with("//") {
        let host = if source.starts_with("/api/") {
            "api.tonnam.online"
        } else {
            "tonnam.online"
        };
        format!("https://{host}{source}").parse().ok()?
    } else {
        source.parse().ok()?
    };
    let host = url.authority()?.as_str();
    (url.scheme_str() == Some("https")
        && matches!(
            host,
            "tonnam.online"
                | "assets.tonnam.online"
                | "access-assets.tonnam.online"
                | "api.tonnam.online"
        ))
    .then_some(url)
}

pub(crate) struct Downloads {
    agent: ureq::Agent,
    deadline: Instant,
    remaining: u64,
    requests: usize,
}
impl Downloads {
    pub fn new() -> Self {
        Self {
            agent: ureq::Agent::config_builder()
                .max_redirects(0)
                .timeout_global(Some(Duration::from_secs(7)))
                .build()
                .new_agent(),
            deadline: Instant::now() + Duration::from_secs(24),
            remaining: 48 * 1024 * 1024,
            requests: 32,
        }
    }
    pub fn chunks() -> Self {
        Self {
            requests: 97,
            deadline: Instant::now() + Duration::from_secs(45),
            ..Self::new()
        }
    }

    pub fn get(&mut self, source: &str, limit: u64) -> Option<Vec<u8>> {
        if self.requests == 0 || self.remaining == 0 || Instant::now() >= self.deadline {
            return None;
        }
        self.requests -= 1;
        let mut response = self.agent.get(uri(source)?).call().ok()?;
        if !response.status().is_success() {
            return None;
        }
        let bytes = response
            .body_mut()
            .with_config()
            .limit(limit.min(self.remaining))
            .read_to_vec()
            .ok()?;
        self.remaining -= bytes.len() as u64;
        Some(bytes)
    }
    pub fn asset(&mut self, key: &str) -> Option<Vec<u8>> {
        let url = if let Some(id) = key.strip_prefix("acc_") {
            if id.len() != 20
                || !id
                    .bytes()
                    .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
            {
                return None;
            }
            #[derive(serde::Deserialize)]
            struct Access {
                url: String,
            }
            let bytes = self.get(
                &format!("https://api.tonnam.online/api/v1/access/assets/{key}"),
                64 * 1024,
            )?;
            serde_json::from_slice::<Access>(&bytes).ok()?.url
        } else {
            key.to_owned()
        };
        self.get(&url, 16 * 1024 * 1024)
    }
}

fn decode(bytes: &[u8]) -> Option<DynamicImage> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    limits.max_alloc = Some(64 * 1024 * 1024);
    reader.limits(limits);
    let img = reader.decode().ok()?;
    if img.width() == 0 || img.height() == 0 {
        return None;
    }
    Some(if img.width().max(img.height()) > 2048 {
        img.thumbnail(2048, 2048)
    } else {
        img
    })
}

pub(super) fn texture(bytes: &[u8]) -> Option<RgbaImage> {
    Some(decode(bytes)?.into_rgba8())
}

fn preset(id: &str) -> Option<&'static [u8]> {
    macro_rules! skies {
        ($($name:literal),*)=>{match id {
            $($name=>Some(include_bytes!(concat!("../../../mochi/public/skyboxes/",$name,"/env.exr"))),)*
            _=>None
        }}
    }
    skies!(
        "day_clear",
        "day_soft",
        "day_bright",
        "day_haze",
        "sunset",
        "night_moon",
        "night_stars"
    )
}

pub(super) fn panorama(env: &Environment, downloads: &mut Downloads) -> Option<RgbaImage> {
    let img = if let Some(key) = env.panorama() {
        decode(&downloads.asset(key)?)?
    } else {
        decode(preset(if env.skybox_id.is_empty() {
            "day_clear"
        } else {
            &env.skybox_id
        })?)?
    };
    if !matches!(
        img,
        DynamicImage::ImageRgb32F(_) | DynamicImage::ImageRgba32F(_)
    ) {
        return Some(img.into_rgba8());
    }
    // Same upper-hemisphere normalization as computeHdrIblScale in Studio.
    let pixels = img.into_rgb32f();
    let count = (pixels.width() * pixels.height() / 2).max(1) as usize;
    let avg = pixels
        .pixels()
        .take(count)
        .map(|p| (p[0] * 0.2126 + p[1] * 0.7152 + p[2] * 0.0722).max(0.))
        .sum::<f32>()
        / count as f32;
    let scale = if avg > 0.45 {
        (0.42 / avg).clamp(0.24, 1.)
    } else {
        1.
    };
    Some(RgbaImage::from_fn(
        pixels.width(),
        pixels.height(),
        |x, y| {
            let [r, g, b] = pixels
                .get_pixel(x, y)
                .0
                .map(|v| ((v * scale).clamp(0., 1.).powf(1. / 2.2) * 255.).round() as u8);
            image::Rgba([r, g, b, 255])
        },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricts_assets_to_public_origins() {
        for source in [
            "file:///tmp/scene.glb",
            "https://tonnam.online@other.test/",
            "https://tonnam.online:8080/",
            "//other.test/",
            "http://assets.tonnam.online/x",
            "https://example.com",
        ] {
            assert!(uri(source).is_none())
        }
        assert!(uri("https://access-assets.tonnam.online/a.glb").is_some());
    }
    #[test]
    fn starter_exr_decodes_for_disabled_celestial_layer() {
        let sky = panorama(&Environment::default(), &mut Downloads::new()).unwrap();
        assert_eq!(sky.width(), sky.height() * 2);
    }
}
