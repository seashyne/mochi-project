mod animation;
mod api;
mod app;
mod audio;
mod catalog;
mod environment;
mod gameplay;
mod physics;
mod play;
mod render;
mod room;
mod touch;
mod world;

fn options() -> eframe::NativeOptions {
    eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default().with_inner_size([1120.0, 720.0]),
        renderer: eframe::Renderer::Wgpu,
        depth_buffer: 24,
        ..Default::default()
    }
}

const TITLE: &str = "TONNAM Native Player Preview";

#[cfg(not(target_os = "android"))]
pub fn run() -> eframe::Result {
    eframe::run_native(
        TITLE,
        options(),
        Box::new(|ctx| Ok(Box::new(app::App::new(ctx, desktop_data_dir())?))),
    )
}

#[cfg(not(target_os = "android"))]
fn desktop_data_dir() -> Option<std::path::PathBuf> {
    let base = if cfg!(windows) {
        std::env::var_os("LOCALAPPDATA").map(std::path::PathBuf::from)
    } else {
        std::env::var_os("XDG_CONFIG_HOME")
            .map(std::path::PathBuf::from)
            .filter(|path| path.is_absolute())
            .or_else(|| std::env::home_dir().map(|home| home.join(".config")))
    };
    base.map(|path| path.join("tonnam-native-preview"))
}

#[cfg(target_os = "android")]
mod android;

#[cfg(test)]
mod tests;
