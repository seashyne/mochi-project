use eframe::egui::{self, TextureHandle};
use std::{collections::HashMap, io::Cursor, sync::mpsc::Receiver, time::Duration};

const IMAGE_HOSTS: &[&str] = &["assets.tonnam.online", "api.tonnam.online", "tonnam.online"];

enum Entry {
    Loading(Receiver<Option<egui::ColorImage>>),
    Ready(Option<TextureHandle>),
}

#[derive(Default)]
pub struct Thumbnails(HashMap<String, Entry>);

impl Thumbnails {
    pub fn poll(&mut self, ctx: &egui::Context) {
        for (url, entry) in &mut self.0 {
            if let Entry::Loading(job) = entry {
                match job.try_recv() {
                    Ok(pixels) => {
                        *entry = Entry::Ready(pixels.map(|image| {
                            ctx.load_texture(url, image, egui::TextureOptions::LINEAR)
                        }))
                    }
                    Err(std::sync::mpsc::TryRecvError::Disconnected) => *entry = Entry::Ready(None),
                    Err(std::sync::mpsc::TryRecvError::Empty) => {}
                }
            }
        }
    }

    pub fn fetch(&mut self, ctx: &egui::Context, url: &str) -> Option<TextureHandle> {
        if !self.0.contains_key(url) {
            // Only visible catalog cards request covers, with at most four concurrent downloads.
            if self
                .0
                .values()
                .filter(|entry| matches!(entry, Entry::Loading(_)))
                .count()
                >= 4
            {
                return None;
            }
            let source = url.to_owned();
            let job = super::super::background(ctx, move || download(&source));
            self.0.insert(url.to_owned(), Entry::Loading(job));
        }
        let entry = self.0.get(url)?;
        match entry {
            Entry::Ready(ready) => ready.clone(),
            Entry::Loading(_) => None,
        }
    }
}

fn download(url: &str) -> Option<egui::ColorImage> {
    let uri: ureq::http::Uri = url.parse().ok()?;
    if uri.scheme_str() != Some("https")
        || uri.port().is_some()
        || !uri
            .authority()
            .is_some_and(|a| IMAGE_HOSTS.iter().any(|host| a.as_str() == *host))
    {
        return None;
    }
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(6)))
        .max_redirects(0)
        .build()
        .new_agent();
    let mut response = agent.get(uri).call().ok()?;
    let bytes = response
        .body_mut()
        .with_config()
        .limit(3 * 1024 * 1024)
        .read_to_vec()
        .ok()?;
    let mut reader = image::ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(2048);
    limits.max_image_height = Some(2048);
    limits.max_alloc = Some(32 * 1024 * 1024);
    reader.limits(limits);
    let pixels = reader.decode().ok()?.thumbnail(640, 640).into_rgba8();
    Some(egui::ColorImage::from_rgba_unmultiplied(
        [pixels.width() as usize, pixels.height() as usize],
        pixels.as_raw(),
    ))
}
