# Native Rust Client Plan (Windows, Linux, Android)

Status: **Phases N1-N4 Implemented & Verified on Linux**; Windows (`.exe`/`.msi`) and Android (`.apk`/`.aab`) CI workflow & Tauri v2 configs ready.
Scope: Native installable applications for **Windows** (`.exe` / `.msi`), **Linux** (`.deb` / `.AppImage` / `.rpm`), and **Android** (`.apk` / `.aab`) built primarily in **Rust**, while preserving full parity with Mochi's web engine and `AGENTS.md` invariants.

---

## 1. Architecture Decision

### Recommended: Option A - Tauri v2 (Rust Shell) + Shared Rust Kernel + Existing Web Engine

We wrap the existing decoupled web builds (`mochi/dist/` for Player, `mochi/dist-studio/` for Studio) inside a **Tauri v2** Rust host, and share a **pure Rust workspace crate (`crates/mochi-kernel`)** between native targets (`x86_64` / `aarch64`) and the existing WebAssembly target (`wasm32-unknown-unknown`).

| Criterion | Option A: Tauri v2 + Shared Rust Kernel (Recommended) | Option B: Pure Native Rust (`wgpu` + `egui` + `mlua`) |
| --- | --- | --- |
| Feature parity (M1-M33) | 100% Day 1 (Three.js PBR, React 19 UI, CodeMirror 6, Luau, Team Create, Economy & 7-Slot Avatars) | Requires 6-12 month engine + Studio rewrite; breaks web parity |
| Platform coverage | Single Rust codebase for Windows, Linux, Android (and future macOS/iOS) | Separate Android Surface/JNI, IME, accessibility, and Studio UI stacks |
| Native Rust compute | Direct native `mochi-kernel` with Rayon multithreading, SIMD, native disk I/O | Full native, but duplicates every web engine feature |
| Installer size | ~5-12 MB desktop, ~12-18 MB Android APK (system WebView) | ~15-30 MB |
| License compliance | MIT / Apache-2.0 across Tauri v2 + Rust crates (0 GPL/LGPL) | MIT / Apache-2.0 |
| UGC / OTA updates | Instant map, asset, and Lua updates via Cloudflare R2 + signed app updater | Requires native engine sync with web Studio |

**Long-term optionality:** Because compute lives in `crates/mochi-kernel`, a future pure-`wgpu` renderer (if ever required for console or ultra-high-end desktop) can adopt the exact same Rust physics, terrain, lightmap, navigation, and replication crate without rework.

---

## 2. Current Dev Host Readiness (Verified)

Checked on this Linux workspace host:

- **Ready now (Linux + WASM):** `rustc 1.100.0` (`x86_64-unknown-linux-gnu`, `wasm32-unknown-unknown`), `webkit2gtk-4.1` (`2.52.6`), `gtk+-3.0` (`3.24.52`), `librsvg-2.0` (`2.62.1`), `dpkg-deb`. Linux native development and `.deb` packaging can run locally immediately.
- **Needs install/CI for Windows:** GitHub Actions `windows-latest` runner (MSVC + Edge WebView2 + NSIS + WiX), or optional local cross-packaging via `cargo-xwin` + `makensis`.
- **Needs install/CI for Android:** JDK 17+, Android SDK (`platforms;android-35`, `build-tools`), Android NDK r26+, and Rust targets (`aarch64-linux-android`, `armv7-linux-androideabi`, `x86_64-linux-android`).

---

## 3. Target Workspace & Directory Blueprint

```text
Mochi Project/
|-- Cargo.toml                         # Root Rust workspace (resolver = "2")
|-- crates/
|   `-- mochi-kernel/                  # Shared pure Rust compute library (rlib)
|       |-- Cargo.toml                 # Optional feature: "parallel" (rayon) for native only
|       `-- src/                       # physics_primitives, broadphase, solver, terrain,
|                                      # lightmap, navigation, mesh_simplify, occlusion,
|                                      # particles, replication, media
|-- mochi-physics-wasm/                # Thin wasm32 cdylib wrapper (< 100 KB, 44 exports)
|   |-- Cargo.toml                     # Depends on mochi-kernel (default-features = false)
|   `-- src/                           # memory.rs (scratch arena) + extern "C" FFI glue (`lib.rs`, `core_ffi.rs`, `ugc_ffi.rs`)
|-- mochi-native/                      # Tauri v2 native host (Windows, Linux, Android)
|   |-- tauri.player.conf.json         # Mochi Player bundle (dist/, com.mochi.player)
|   |-- tauri.studio.conf.json         # Mochi Studio bundle (dist-studio/, com.mochi.studio)
|   |-- capabilities/                  # Least-privilege Tauri v2 ACL permissions
|   `-- src-tauri/
|       |-- Cargo.toml                 # tauri v2, mochi-kernel (parallel), tokio, reqwest
|       |-- build.rs
|       |-- icons/                     # Generated .ico, .png, .icns, Android mipmaps
|       `-- src/
|           |-- main.rs                # Desktop entry point
|           |-- lib.rs                 # Shared desktop + Android (`#[tauri::mobile_entry_point]`)
|           |-- cache.rs               # Native LRU disk cache for R2 GLB/textures/audio
|           |-- compute.rs             # Native multithreaded lightmap/terrain/nav IPC commands
|           |-- deep_link.rs           # mochi://play/:mapId and mochi://studio/:projectId
|           |-- studio_io.rs           # Native .mochi archive & .glb import/export (Studio only)
|           |-- updater.rs             # Signed R2 release updater (Desktop only)
|           `-- platform/              # linux_gpu.rs (Wayland/NVIDIA guard), android_lifecycle.rs
`-- mochi/src/native/
    |-- nativeBridge.ts                # Existing Capacitor bridge (kept working during transition)
    `-- tauriBridge.ts                 # Zero-bundle-cost Tauri IPC adapter (window.__TAURI_INTERNALS__)
```

**App Decoupling Invariant:** `tauri.player.conf.json` points strictly to `../mochi/dist` and omits Studio file-system commands; `tauri.studio.conf.json` points strictly to `../mochi/dist-studio`. Player never imports Studio and vice versa (`npm run verify:decoupling` remains green).

---

## 4. Platform-Specific Engineering Matrix

### 4.1 Windows (`x86_64-pc-windows-msvc`, optional `aarch64`)
- **Apps:** Separate **Mochi Player** (`MochiPlayer_x64-setup.exe`, `.msi`) and **Mochi Studio** (`MochiStudio_x64-setup.exe`, `.msi`).
- **Runtime:** Built-in Edge WebView2 (Chromium + ANGLE D3D11/WebGL2). Bundle WebView2 bootstrapper fallback (`downloadBootstrapper`) for older Windows 10 systems.
- **OS Integration:** Register `mochi://` URI protocol in NSIS/WiX installer, Start Menu shortcuts, optional single-instance lock (`tauri-plugin-single-instance`) so clicking a deep link focuses the running client.
- **Distribution & Signing:** Sign `.exe`/`.msi` with Authenticode (Azure Trusted Signing or EV cert) to eliminate SmartScreen warnings; publish signed update bundles to `https://assets-game.lenout.com/releases/latest.json`.

### 4.2 Linux (`x86_64-unknown-linux-gnu`, optional `aarch64`)
- **Apps:** Separate **Mochi Player** and **Mochi Studio** in `.deb`, `.AppImage`, and `.rpm` formats (optional Flathub/Flatpak later).
- **Runtime & Licensing:** Dynamically link system `webkit2gtk-4.1` and `gtk+-3.0` (standard OS libraries; never statically bundle LGPL code, keeping closed-source compliance under `AGENTS.md` Section 4).
- **WebGL2 / GPU Resilience:** Implement `platform/linux_gpu.rs` startup probe: detect NVIDIA proprietary driver + Wayland session where WebKitGTK DMABUF can blank WebGL canvases, and allow safe fallback (`WEBKIT_DISABLE_DMABUF_RENDERER=1` toggle in user config or `--safe-gpu` flag).
- **OS Integration:** `.desktop` manifest with `MimeType=x-scheme-handler/mochi;`, XDG cache path (`$XDG_CACHE_HOME/mochi/assets`) for native LRU asset cache, and AppImage auto-update support.

### 4.3 Android (`aarch64`, `armv7`, `x86_64`)
- **App Scope:** **Mochi Player only** (`tauri.player.conf.json`, `com.mochi.player` or existing `com.mochi.game` to preserve Play Console app ID). Studio remains desktop/web.
- **Packages:** Signed `.apk` (direct download from `game.lenout.com/download`) and `.aab` (Google Play Store).
- **Runtime & WebGL2:** Android System WebView (Chromium + Vulkan/ANGLE) + native Rust `libmochi_native.so` loaded via JNI (`tauri android build`).
- **Mobile Hardening (aligning with `docs/mobile_architecture_report.md`):**
  - `AndroidManifest.xml`: `android:hardwareAccelerated="true"`, `android:largeHeap="true"`, `screenOrientation="sensorLandscape"` during gameplay.
  - **LMKD Crash Recovery:** Kotlin hook on `WebViewClient.onRenderProcessGone` to cleanly reload the active room/session instead of crashing to launcher.
  - **UX & Hardware Bridge:** Native haptics (`tauri-plugin-haptics`), immersive full-screen system bars, hardware back-button intercept (pause menu / exit confirmation), audio focus handling on backgrounding, Android App Links (`https://game.lenout.com/play/:mapId`).
  - **Transition from Capacitor:** Existing `mochi/capacitor.config.ts` and `mochi/src/native/nativeBridge.ts` only touch two files (`nativeBridge.ts`, `useInstallPrompt.ts`). `tauriBridge.ts` will be checked first at runtime; once Android Tauri v2 passes on-device smoke tests, Capacitor Android packages can be retired (keeping Capacitor only if iOS still uses it, or unifying iOS onto Tauri v2 later).

---

## 5. Native Rust Value-Add (Why Rust Matters Beyond Wrapping)

1. **Native Disk LRU Asset Cache (`cache.rs`):** Custom protocol `mochi-cache://` or Rust fetch command storing immutable R2 GLB models, textures, and audio blobs on disk (SHA-256 verified, configurable 1-4 GB LRU budget). Eliminates repeated WebView HTTP cache eviction across maps.
2. **Native Multithreaded `mochi-kernel` (`compute.rs`):** Studio lightmap baking (`bake_lightmap`), large voxel terrain meshing (`build_terrain_mesh`), and navmesh baking run via native Rust + `rayon` thread pool over Tauri IPC (with automatic fallback to `mochi_physics_wasm.wasm` on browser). Real-time 60 Hz physics stays in-process WASM inside the WebView to avoid per-frame IPC serialization overhead.
3. **Studio Local File Workflow (`studio_io.rs`):** Native open/save dialogs for `.mochi` project bundles, local `.glb` / `.png` / `.ogg` import, and offline autosave recovery.
4. **Secure Deep Links & Auth Handoff (`deep_link.rs`):** Launch directly into a multiplayer room from browser links (`mochi://play/<mapId>?join=<roomCode>`) without re-entering credentials.

---

## 6. Backend, Tooling & Compliance Changes

- **`mochi-cloud/wrangler.jsonc`:** Add Tauri origins (`http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`) to `ALLOWED_ORIGINS` and deploy `mochi-cloud-api`.
- **Release Hosting (R2):** Store versioned installers + Ed25519-signed updater JSON under `mochi-assets` (`releases/player/latest.json`, `releases/studio/latest.json`) served via `https://assets-game.lenout.com/releases/...`.
- **Download UI & i18n:** Add `/download` portal section detecting OS (Windows / Linux / Android / Web) with direct links; add copy to `mochi/src/i18n/locales/<lang>Pages.ts` across all five locales (`en`, `th`, `ja`, `zh`, `id`) + `pagesTypes.ts`.
- **Repo Guardrails:**
  - `scripts/check-line-counts.mjs`: ignore Rust `target` and Tauri generated `gen` directories while keeping every authored web/doc file `<= 300` lines and `.rs` files `<= 350` lines.
  - `scripts/build-physics-wasm.mjs`: read workspace `target/wasm32-unknown-unknown/wasm-release/mochi_physics_wasm.wasm`, preserving all 44 export assertions and `< 100 KB` binary cap (`tests/tier5_physics_kernel.test.ts`).
  - `scripts/gen-notices.mjs`: include MIT/Apache-2.0 attributions for Tauri npm + Rust dependencies; block any GPL/LGPL crate in CI (`cargo metadata` license check).

---

## 7. Phased Implementation Roadmap

### Phase N1: Cargo Workspace & Shared `crates/mochi-kernel` [DONE]
- **Work:** Created root `Cargo.toml` workspace; extracted pure Rust compute modules into `crates/mochi-kernel/` with optional `parallel` (Rayon) feature and safe APIs (`native_api/`); kept `mochi-physics-wasm` as thin WASM FFI wrapper (`< 100 KB`, 36/36 exports verified including M31 `ugc_ffi`); updated `scripts/build-physics-wasm.mjs` and `scripts/check-line-counts.mjs` (`<= 350` lines for `.rs`).
- **Verified:** `npm run build:wasm`, `cargo test --workspace`, `cargo test -p mochi-kernel --features parallel`, and all `mochi` Rust kernel Vitest suites pass.

### Phase N2: Tauri v2 Scaffolding & Dual Configs [DONE]
- **Work:** Created `mochi-native/src-tauri/` with decoupled `tauri.player.conf.json` (`com.mochi.game`, `mochi-player`) and `tauri.studio.conf.json` (`com.mochi.studio`, `mochi-studio`); added zero-bundle-cost `mochi/src/native/tauriBridge.ts`; wired `isNative()` in `nativeBridge.ts`, `useInstallPrompt.ts`, and `registerServiceWorker.ts`; added Tauri origins to `ALLOWED_ORIGINS` in `mochi-cloud/wrangler.jsonc` and `cors.ts`; added `scripts/check-rust-licenses.mjs` (388 crates audited, 0 GPL/LGPL/AGPL).
- **Verified:** `cargo test --workspace` (10/10), `npm run verify:rust-licenses`, `npm run typecheck`, `npm run verify:standards`, and `mochi` (187/187) + `mochi-cloud` (63/63) Vitest suites pass.

### Phase N3: Native Rust Capabilities [DONE]
- **Work:** Implemented `cache.rs` (SHA-256 allowlisted LRU disk cache), `compute.rs` (native Tokio + Rayon `mochi_bake_lightmap`, `mochi_pack_lightmap_atlas`, `mochi_build_terrain_mesh`, `mochi_build_terrain_colliders`), `deep_link.rs` (`mochi://`, `mochi-studio://`, App Links), and `studio_io.rs` (Studio-only native `.mochi`/`.glb`/`.lua` dialogs). Wired async native-first helpers in `lightmapBaker.ts` (`bakeLightmapAtlasAsync`) and `terrainWasm.ts` (`buildTerrainMeshAsync`).
- **Verified:** Rust unit tests + `mochi/tests/tauri_bridge.test.ts` pass.

### Phase N4: Linux Packaging (Local Build) [DONE]
- **Work:** Generated Player (`#d9536f`) & Studio (`#2e6fe8`) icons, implemented `platform.rs` Wayland/NVIDIA DMABUF guard (`WEBKIT_DISABLE_DMABUF_RENDERER=1`), added `scripts/build-native.mjs`, and built side-by-side `.deb` installers locally.
- **Verified Artifacts (M33 CalVer build):**
  - `target/release/bundle/deb/Mochi Player_26.1.0_amd64.deb` (17.85 MiB, `/usr/bin/mochi-player`, `MimeType=x-scheme-handler/mochi`)
  - `target/release/bundle/deb/Mochi Studio_26.0.0_amd64.deb` (17.89 MiB, `/usr/bin/mochi-studio`, `MimeType=x-scheme-handler/mochi-studio`)

### Phase N5: Windows Packaging, R2 Manifest & Updater [READY FOR SIGNING SECRETS]
- **Work:** Added `.github/workflows/release-native.yml` matrix (`windows-latest` NSIS `.exe` + WiX `.msi`, `ubuntu-22.04` `.deb`/`.AppImage`/`.rpm`) + `publish-release` R2 job, `scripts/gen-release-manifest.mjs` (`releases/latest.json` + SHA-256 checksums), native `mochi-native/src-tauri/src/updater.rs` (`mochi_check_update` allowlisted CalVer checker), and `/download` OS detection portal across all 5 languages (`en`, `th`, `ja`, `zh`, `id`). Remaining release ops: configure Authenticode / Cloudflare API secrets on GitHub Actions.

### Phase N6: Android Packaging & Store Hardening [READY FOR DEVICE TEST]
- **Work:** Added `#[cfg_attr(mobile, tauri::mobile_entry_point)]`, mobile-safe `Cargo.toml` target gating, App Links config, `scripts/patch-android-recovery.mjs` (idempotent `WebViewClient.onRenderProcessGone` LMKD reload hook), and keystore APK signing step in `.github/workflows/release-native.yml`. Remaining device steps: configure Android keystore secrets and verify `.apk` on physical Android hardware.

---

## 8. Open Decisions Before Phase N1

1. **Desktop App Packaging:** Separate **Mochi Player** and **Mochi Studio** installers (Recommended, matches web decoupling) vs a single launcher binary with mode switch?
2. **Android Container Direction:** Migrate Android fully to **Tauri v2** (retiring Capacitor Android after Phase N6 verification) vs keep Capacitor for mobile and use Rust/Tauri for Windows + Linux only?
3. **Android App ID:** Reuse existing `com.mochi.game` (already in `mochi/capacitor.config.ts`) for Android Player?
4. **Signing & Release Automation:** Start immediately with **Phases N1-N4** locally (Workspace + Tauri v2 + Native Cache/Compute + Linux `.deb`/`.AppImage`), then enable GitHub Actions for Windows/Android in Phases N5-N6?
