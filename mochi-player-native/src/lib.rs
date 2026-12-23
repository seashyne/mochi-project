mod api;
mod app;
mod catalog;
mod play;
mod render;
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

fn open(options: eframe::NativeOptions, data_dir: Option<std::path::PathBuf>) -> eframe::Result {
    #[cfg(target_os = "android")]
    let android = options.android_app.clone();
    eframe::run_native(
        "TONNAM Native Player Preview",
        options,
        Box::new(move |ctx| {
            Ok(Box::new(app::App::new(
                ctx,
                data_dir,
                #[cfg(target_os = "android")]
                android,
            )?))
        }),
    )
}

#[cfg(not(target_os = "android"))]
pub fn run() -> eframe::Result {
    open(options(), desktop_data_dir())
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
#[no_mangle]
fn android_main(app: winit::platform::android::activity::AndroidApp) {
    let mut options = options();
    let data_dir = app.internal_data_path();
    options.android_app = Some(app);
    if let eframe::egui_wgpu::WgpuSetup::CreateNew(setup) = &mut options.wgpu_options.wgpu_setup {
        setup.instance_descriptor.backends = wgpu::Backends::VULKAN;
        // Keep validation enabled. Android's emulator can reject WGSL source
        // debug metadata in otherwise compatible SPIR-V modules.
        setup
            .instance_descriptor
            .flags
            .remove(wgpu::InstanceFlags::DEBUG);
    }
    if let Err(error) = open(options, data_dir) {
        eprintln!("TONNAM Native Player: {error}");
    }
}

#[cfg(test)]
mod tests;
