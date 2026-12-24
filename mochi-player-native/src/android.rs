use winit::platform::android::activity::AndroidApp;

#[no_mangle]
fn android_main(app: AndroidApp) {
    let mut options = super::options();
    let data_dir = app.internal_data_path();
    if let eframe::egui_wgpu::WgpuSetup::CreateNew(setup) = &mut options.wgpu_options.wgpu_setup {
        setup.instance_descriptor.backends = wgpu::Backends::VULKAN;
        // Keep validation enabled. Android's emulator can reject WGSL source
        // debug metadata in otherwise compatible SPIR-V modules.
        setup
            .instance_descriptor
            .flags
            .remove(wgpu::InstanceFlags::DEBUG);
    }
    options.android_app = Some(app.clone());
    if let Err(error) = eframe::run_native(
        super::TITLE,
        options,
        Box::new(move |ctx| Ok(Box::new(super::app::App::new(ctx, data_dir, Some(app))?))),
    ) {
        eprintln!("TONNAM Native Player: {error}");
    }
}
