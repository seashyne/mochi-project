// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mochi_native_lib::platform::apply_linux_gpu_guard();
    mochi_native_lib::run();
}
