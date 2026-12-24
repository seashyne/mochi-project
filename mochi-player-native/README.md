# TONNAM Native Player Preview

[คู่มือภาษาไทยและแผนที่โค้ด](GUIDE_TH.md)

The desktop executable and Android NativeActivity use Rust and wgpu. They draw
the interface with egui and have no browser runtime dependency. The preview
opens free published Studio scenes and joins their public TONNAM rooms.

This development preview supports anchored primitives, local walking, jumping,
camera collision and respawn. The HUD reports unsupported objects, unavailable
panoramas. Script errors appear in the in-game settings.

## Studio rendering

The catalog worker reads the active published version and builds its static
geometry before switching to gameplay. The renderer accepts Studio boxes,
spawn cylinders, coins, spheres, cylinders, wedges, trusses, seats, jump pads
and serialized CSG triangles. Triangle GLBs can reference a public
TONNAM HTTPS asset or an access ID. The loader follows Studio's hierarchy,
largest-axis normalization and ground alignment. It reads embedded base-color
textures, vertex colors and material factors. No local file access, redirects
or external buffers are allowed. Asset downloads have a 16 MiB per-file limit
and a 48 MiB session budget. A scene can contain up to 1.2 million vertices.

The sky follows the authored day, sunset, night, fog, cloud and gradient settings.
The renderer can use bundled EXRs when the celestial layer is off, or a supported
creator panorama. Directional shadows, ACES tone mapping and six-direction
ambient light samples reproduce part of the Studio lighting pipeline. Reflections,
moon and star details, transparency sorting, custom part textures, procedural
patterns, local light shadows, post-processing and antialiasing can differ. Authored point and spot lights use their saved range, cone, color and flicker.
Static terrain reads Studio's compressed heights, material palette, caves, cuts
and water levels. The shared Rust kernel emits the solid mesh. The shader animates
water with the saved wave amplitude and speed in world space. The controller uses
merged column bounds and leaves water and cave openings clear. A scene accepts up
to 65,536 terrain cells. Individual grids have a maximum of 64 × 64 × 32 cells.
The limits on collision surfaces and total geometry still apply.

The player and moving parts sweep against boxes, spheres, cylinders and the
thin ramp collider used by Studio. The native runtime calls the same Rust
convex cast used by the web engine. Unanchored parts use authored friction and
restitution. Weld, hinge, spring, rope and rod constraints use the shared
solver. Rotational contact response, vehicles, swimming and terrain streaming
still need parity work.

Object and named GLB bone tracks use the saved keyframes. Supported state
graphs can change clips in response to Luau parameters and triggers.
For an imported GLB, select **Model animation** in Studio Properties to save
a looping clip with the model. The player reads translation, rotation, scale
and morph weights with step, linear and cubic interpolation. The skinning
path applies morph targets before skinning four joint weights per vertex.
Manifest v2 chunks and indexes load before gameplay within the scene budget.

## Gameplay scripts

The native build embeds Luau. It reads the published main script, part scripts
and enabled script objects. The in-game API covers touch and exit callbacks,
fixed-step updates, waits and delayed tasks, part lookup, translation and
visibility, local player health and respawn, scores and notifications.
Registration and execution are bounded per session. Lua can exchange game
events with the active room through `FireServer` and `OnClientEvent`, wait for
a reply with `InvokeServer` and read replicated state with `GetState`. Use
`require(nameOrId)` for a packaged ModuleScript, `input.onKey` for keyboard
events, and `game:GetService` for Workspace, Players, RunService and Debris.
The full Studio service and instance API is still in progress.

Local scores follow the author's script and reset when the scene closes.

## Online rooms and audio

The Native Player uses the existing TONNAM public WebSocket room. It displays
live peers, interpolates their movement, applies server corrections and sends
text chat through the room. The scene remains playable if the room fails to
connect. The room view displays up to 16 peers. Private servers, voice, emotes,
and remote avatar outfits remain pending. Dynamic parts exchange position and
yaw. `Instance.new` and `world.createPart` create supported primitives, and
`Destroy` removes them from rendering and collision. The room relays these
operations and, with the updated Cloud service, replays live objects to
late joiners and removes them when the creating player disconnects.

The native mixer plays Studio sound emitters, supported hosted samples
(WAV, MP3, Ogg Vorbis and FLAC), and built-in effects from Luau and touch events.
It follows start and repeat settings and uses the listener position for
attenuation and panning. Game settings contain a session volume control.
Linux builds require the ALSA development package (`libasound2-dev`).
Windows and Android use their system audio backends.

When the web avatar or sky assets change, run these commands from this directory
with workspace Node dependencies installed. Commit the regenerated assets with the
source change. The native application reads only the generated data at runtime.

```sh
node tools/bake-avatar.mjs
node tools/bake-light.mjs
```

The rig is built from the shared explorer meshes and part pivots. The light
samples use the Studio EXR loader and ambient luminance clamp. See
[Three.js license](assets/THREE-LICENSE.txt) for the shader attribution.

## Native portal

The player starts with a dedicated sign-in screen that fills the app window.
Browse as guest opens Home. Opening sign-in from another page keeps its game,
profile and search state. Back or Escape returns without signing in. Completing
sign-in returns to the same page with the new session. Sign-up and email-code
login share the same full-window layout. The main navigation stays hidden
until the player leaves this screen.

The portal shares the web Player's explorer art, typography and theme presets.
Desktop uses a sidebar and responsive catalog grid. Android puts Home, Explore,
Friends, Messages and More on the bottom bar. It supports both orientations.
The sign-in form adapts to the space left by the keyboard. Use Settings to
reduce hover, press, tab and page transitions.

Search filters the first 50 games in the public catalog by title or creator.
Select a cover or game title to see details. The creator link opens a public
profile. Back restores the game. Open preview loads its published scene locally.
The app saves the language, reduced motion, target frame rate, FPS display,
camera and light or dark mode in its data directory. Store presets apply for
the current session.

## Player menus

| Section | Coverage |
| --- | --- |
| Home and Explore | Home shortcuts, friend activity, published worlds, profile links, public server snapshots, likes, dislikes and favorites. Missing totals stay unavailable. A local preview does not join a live server. |
| Find players | Look up a username or numeric ID without signing in, then inspect the public avatar and published games. |
| Account | Instant registration, password or email-code login, display name, password change, device list and sign out. The session token stays in memory. |
| Avatar | Six body colors, ten wearable selectors, a rotatable preview and server save. The shared explorer rig shows supported primitive styles. Uploaded meshes, decals, custom body parts and emote playback need further work. |
| Friends and Messages | Search, send, accept, decline, withdraw, remove, profile links, conversations, send and read. The client requires the server's request list before offering an invitation. |
| Communities and News | Create, join and leave communities, read announcements and record read status. |
| Marketplace, Themes and Inventory | Catalog search, price, balance check, purchase confirmation, inventory, eight matching Web palette presets and Plus entitlement checks. |
| Trade | Send an owned item, accept, decline or withdraw an offer. Acceptance transfers the item without a return item. |
| Wallet, Top up and Plus | Coin ledger, order history, packs, membership status, plan and cancellation. Order creation is gated by the live providers. The client does not settle payments. |
| More and Settings | Navigation, camera sensitivity, inversion, reset and display preferences. |

The game settings offer Auto, 30, 60 and 120 FPS targets. Auto schedules 30 FPS
on Android and follows the desktop redraw loop on PC. The counter measures UI
frames over elapsed time. It does not measure GPU presentation. Input events
and display synchronization can change the observed rate.

The preview uses the production TONNAM API. Account changes, messages, trades
and purchases made in the app affect the signed-in account. Exiting the
process discards local credentials. Use Sign out to request server revocation.
The portal excludes the creator tools, administrative console and downloads.
Thai is the default language. The menu also offers English, Japanese, Chinese
and Indonesian. IBM Plex Sans Thai is bundled. Japanese and Chinese glyphs
depend on installed system fonts. Creator content, server responses and some
diagnostics retain their original language.

## Local integration verification

With Node supporting node:sqlite and the workspace dependencies installed,
run the following from the repository root.

```sh
cd mochi-cloud
TONNAM_NATIVE_CONTRACT=1 ../node_modules/.bin/vitest run tests/native_portal.test.ts tests/friend_requests.test.ts
```

The integration runner starts the Worker on a loopback port using the real
D1 migrations in memory. It exercises two local accounts, social workflows,
avatar edits, a free purchase, trade withdrawal and acceptance, and device
revocation. It renders all 18 portal pages with signed-in state at 360 and
1120 points using egui. The loopback option exists only in the Rust test
build. Normal builds have no endpoint override.

## Build the standalone Player

From the repository root, use the following shortcuts. They call Cargo and the
Android SDK directly. No Vite server or web build is needed.

| Target | Command |
| --- | --- |
| Run on desktop | `npm run native:dev:player` |
| Windows or Linux release | `npm run native:build:player` |
| Debian package on Linux | `npm run native:build:player -- --bundles deb` |
| Android APK on Linux | `npm run native:build:android` |
| Android debug, install and launch on the selected adb device | `npm run native:dev:android` |

Alternatively, enter `mochi-player-native` and build without Node.

```sh
cargo test --locked
cargo build --locked --release --bin mochi-player-native
python3 tools/verify-native.py target/release/mochi-player-native
bash tools/package-deb.sh
rustup target add aarch64-linux-android x86_64-linux-android
bash android/build.sh --output target/TONNAM-Player.apk
python3 tools/verify-native.py target/TONNAM-Player.apk
```

On Windows the desktop executable ends in `.exe`. Linux packaging uses
`dpkg-deb`. Use `--target TRIPLE` with the desktop build and checker for a
cross-compiled executable. Set `CARGO_TARGET_DIR` to change the output directory.

For Android use Linux x86_64, SDK platform 36, build-tools 36.0.0, NDK
27.2.12479018, a JDK with javac, Python 3, patch, zip and unzip. Set `ANDROID_SDK_ROOT` or
`ANDROID_HOME` and `JAVA_HOME` as needed. The app requires Android 8+ and Vulkan.
The Java NativeActivity adapter configures the soft keyboard. Rust draws the UI.

The Android build applies [a lifecycle fix](android/winit-lifecycle.patch) to
a private copy of winit 0.30.13 under the build directory. The registry copy
and PC builds are unchanged. Each Android activity has its own looper thread.
Destroy must exit that loop so the Java UI thread can finish. Review the patch
when changing winit. To check rapid activity replacement on a dedicated emulator
with this APK installed, run the following from `mochi-player-native`. The test
restarts the preview three times and checks that the process survives.

```sh
ANDROID_SERIAL=emulator-5554 bash android/check-relaunch.sh
```

The default APK uses optimized Rust code with debugging disabled. For local
installation it uses a development key from `ANDROID_DEBUG_KEYSTORE` or
`~/.android/debug.keystore`, creating one if needed. To sign with a different
key set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`
and optionally `ANDROID_KEY_PASSWORD`. Add `--apk --aab` with `BUNDLETOOL_JAR`
pointing to a standalone bundletool JAR to also build and validate an App Bundle.
The preview installs as `com.mochi.player.preview` alongside the public Player.

The native CI workflow builds preview artifacts on pull requests touching the
client, manual dispatch and `native-player-v*` tags. It checks resolved crates
and packaged files for browser dependencies. The separate `release-webview.yml`
retains existing Studio and public client releases using `v*` tags. Tauri and
Capacitor Player builds are under `legacy:*`. Web Studio is still the authoring
reference. This preview does not change the public download channel.

## Controls

- PC uses WASD to move, Shift to sprint, Space to jump, right-drag to look,
  the wheel to zoom, L for Shift Lock and Escape for settings.
- Games using Studio’s locked first-person mode use a 0.5–0.8 radius without Shift Lock.
- Android uses the left thumbstick to move, the right part of the screen to
  look and the Jump button to jump.

## Compatibility with published games

Use the same game ID and active published version to compare the preview,
Studio playtest and the existing Player. The preview displays the version it
loaded. A change to quality or input can adapt to the device. Published scene
transforms, collision, spawn, scripts, game state and authored presentation
must match before this client can replace the existing Player.

| Check | Preview coverage |
| --- | --- |
| Live public catalog and active version | Uses the production public API and matches the active published version ID and its owning game |
| Static transforms and spawn | Reads supported geometry, placement, scale, rotation in radians and initial spawn |
| Physics and controls | Local fixed-step walking and jumping, box collisions, animated explorer, mouse and touch input |
| Assets and presentation | Studio primitives, static GLBs, atmosphere, scene lighting and directional shadows within the limits above |
| Runtime behavior | Public rooms, movement, text chat, room script events, client Luau subset, joints, local audio and authored animation tracks |

Verify a representative published world with scripted state, textures, chunked
assets and a fixed sequence of control inputs on PC and Android before
releasing an equivalent Native Player.
