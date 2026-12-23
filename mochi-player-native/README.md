# TONNAM Native Player Preview

[คู่มือภาษาไทยและแผนที่โค้ด](GUIDE_TH.md)

The desktop executable and Android NativeActivity use Rust and wgpu. They draw
the interface with egui and have no browser runtime dependency. The preview
opens free published block scenes from the TONNAM public catalog for local inspection.

This is a development preview. It draws anchored blocks, platforms, spawn
markers, hazards and coin geometry. It supports a local avatar, camera collision,
walking, jumping and respawn. Other scene objects are skipped and reported in
the game HUD. Rotated solids use conservative axis-aligned collision bounds.
It displays preview colors and lighting. Multiplayer, asset streaming, authored
materials, environment settings and scripts are outside this build.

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

## Player menus in 0.3.3

| Section | Coverage |
| --- | --- |
| Home and Explore | Home shortcuts, friend activity, published worlds, profile links, public server snapshots, likes, dislikes and favorites. Missing totals stay unavailable. A local preview does not join a live server. |
| Find players | Look up a username or numeric ID without signing in, then inspect the public avatar and published games. |
| Account | Instant registration, password or email-code login, display name, password change, device list and sign out. The session token stays in memory. |
| Avatar | Six body colors, ten wearable selectors, a rotatable preview and server save. The simplified block model shows supported primitive styles. Uploaded meshes, decals, custom body parts and emote playback need further work. |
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

## Build

- Desktop on Windows or Linux
  - Run `cargo build --locked --manifest-path mochi-player-native/Cargo.toml`.
  - Launch `mochi-player-native/target/debug/mochi-player-native` or the
    corresponding `.exe` file.
- Android debug APK from Linux
  - Use an Android 8.0+ device with Vulkan support and install SDK platform/build-tools 36 and NDK 27.2.12479018.
  - Use a JDK with `javac` on PATH or set `JAVA_HOME` (tested on JDK 21).
    `PlayerActivity.java` passes keyboard options to Android while Rust draws the UI.
  - Add Rust targets `aarch64-linux-android` and `x86_64-linux-android`.
  - Have a standard Android debug keystore at `~/.android/debug.keystore` or
    point `ANDROID_DEBUG_KEYSTORE` to one.
  - Run `mochi-player-native/android/build-debug.sh`. The APK installs as
    `com.mochi.player.preview` alongside the public Player app.

Run the Rust verification with
`cargo test --locked --manifest-path mochi-player-native/Cargo.toml`.

## Controls

- PC uses WASD to move, Shift to sprint, Space to jump, right-drag to look,
  the wheel to zoom, L for Shift Lock and Escape for settings.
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
| Physics and controls | Local fixed-step walking and jumping, box collisions, fallback avatar, mouse and touch input |
| Assets and presentation | Preview colors and lights. Chunk streaming, textures, skyboxes and authored effects require implementation |
| Runtime behavior | Scripts, animations, collectible state and multiplayer need shared runtime support and comparison with Studio and Player |

Verify a representative published world with scripted state, textures, chunked
assets and a fixed sequence of control inputs on PC and Android before
releasing an equivalent Native Player.
