# AGENTS.md — Binding Standard for Every Agent on This Project

This file is the single source of truth for how work is done in this repository.
It applies to every agent and every human contributor, regardless of role,
model, or session. If a task instruction conflicts with this file, stop and ask
the user — do not silently pick one.

Read these before editing anything:

| File | Why |
| --- | --- |
| `PROJECT.md` | Architecture, feature inventory, milestones, interface contracts |
| `docs/OPEN_SOURCE_POLICY.md` | Which upstream code we may reuse, and the confidentiality rules |
| `docs/PLAYCANVAS_ADOPTION.md` | The only approved plan for bringing engine code in |
| `docs/KERNEL_AUDIT.md` | Measured Rust/WASM vs TypeScript timings and routing rules |

## 1. Hard invariants

These are enforced by tooling. Do not negotiate with them, and do not weaken a
check to make your change pass.

| Invariant | Limit | Enforced by |
| --- | --- | --- |
| File size (SRP) | every file <= 300 lines (<= 350 for `.rs`) | `npm run lint:lines` |
| i18n parity | identical keys across `en`, `th`, `ja`, `zh`, `id` | `vitest tests/i18n.test.ts tests/challenger_i18n_m2.test.ts` |
| No Unicode emoji | zero, in any file | `vitest` (probe suite) |
| No legacy brand strings | zero | `vitest tests/rebrand.test.ts` |
| Studio colours | `studio-*` / `--studio-*` tokens only, never raw palette classes | `vitest` (theme suite) |
| App decoupling | Player must not import Studio, and vice versa | `npm run verify:decoupling` |
| Third-party notices | regenerated and current | `npm run verify:standards` |
| WASM kernel budget | `mochi_physics_wasm.wasm < 100 KB`, all 44 exports verified | `npm run build:wasm` & `tests/tier5_physics_kernel.test.ts` |
| Rust crate licenses | zero GPL/LGPL/AGPL across Cargo workspace | `npm run verify:rust-licenses` |

Run `npm run verify:standards` before you hand off. It chains line counts,
notices, decoupling, and asset-host checks. It is not a substitute for the test suite.

## 2. When a file hits 300 lines (350 for Rust)

Do not delete comments to squeeze under the cap. Split by responsibility:

1. Extract a subcomponent into its own file in the same directory.
2. Extract pure helpers into a `*.helpers.ts` or `*.ops.ts` sibling (or Rust submodule).
3. Extract copy into the matching i18n domain file.

Every split must keep the public import path working, or update every importer
in the same change.

## 3. Where new copy goes

The main locale files (`i18n/locales/en.ts`, `th.ts`, `ja.ts`, `zh.ts`, `id.ts`) are at
the 300-line ceiling. **Never add keys to them.** Add to the smallest existing
domain file instead:

- Portal pages, footer, social, settings -> `locales/<lang>Pages.ts`
- In-game Esc menu, chat, roster, audio, report -> `locales/<lang>PlayerMenu.ts`
- Studio collaboration -> `locales/<lang>StudioTeam.ts`
- Install flow -> `locales/<lang>Install.ts`
- Animation -> `locales/<lang>Animation.ts`

Then add the field to the matching type file (`pagesTypes.ts`,
`playerMenuTypes.ts`, `studioTeamTypes.ts`, ...). All five languages (`th`, `en`,
`ja`, `zh`, `id`) must land in the same change, or the parity test fails.

## 4. Dependencies and licensing

- Closed-source, commercial product. Never add a copyleft dependency. LGPL and
  GPL are both disqualifying, even transitively (both npm and Cargo).
- Permissive only: MIT, ISC, BSD, Apache-2.0, 0BSD, zlib, OFL-1.1.
- OFL-1.1 is allowed for fonts only. A vendored font needs both
  `mochi/public/fonts/OFL-<family>.txt` and an entry in `VENDORED` inside
  `scripts/gen-notices.mjs`. Fetch via `node scripts/fetch-fonts.mjs`; never
  link fonts from a third-party CDN at runtime.
- After any `package.json` dependency change, run `npm run notices` and commit
  the regenerated `mochi/public/THIRD_PARTY_NOTICES.txt`.
- After any `Cargo.toml` / `Cargo.lock` change, run `npm run verify:rust-licenses`.
- Upstream engine code goes only into `mochi/src/engine/vendor/<project>/`,
  verbatim, headers intact, registered in `scripts/gen-notices.mjs`.
- `engine open source/` is a read-only reference shelf (gitignored). Never
  import from it or copy files out without going through the vendor process.

## 5. Rust CPU kernel and native multi-core rules

All CPU-heavy engine systems live in the shared pure-Rust crate
`crates/mochi-kernel`, compiled to both **WebAssembly** (`mochi-physics-wasm`)
and **Native Desktop/Mobile** (`mochi-native`, with Rayon `feature = "parallel"`).

- **Single source of truth:** Write compute once in `crates/mochi-kernel/src/`.
  Expose flat C-ABI wrappers in `mochi-physics-wasm` and safe Tokio + Rayon
  commands in `crates/mochi-kernel/src/native_api/` + `mochi-native/src-tauri/src/compute.rs`.
- **Keep WASM lean (< 100 KB):** Never use `std::collections::HashMap`/`HashSet`,
  `format!`, or panic-formatting bloat in WASM hot paths — use deterministic flat
  tables (`FlatGrid`, `FlatTripleMap`) and zero-copy scratch arena buffers
  (`scratch_reset` / `scratch_alloc`). Gate per-thread scratch with `UnsafeCell`
  on `wasm32` and `thread_local!` only under `#[cfg(not(target_arch = "wasm32"))]`.
- **Build through the pipeline:** Always rebuild WASM with `npm run build:wasm`
  (`wasm-release` profile, export-list assertion). Never leave a stale `.wasm`.
- **Measure before routing (`docs/KERNEL_AUDIT.md`):** The JS-to-WASM call costs
  ~6 ns plus buffer packing. Route bulk O(n), SoA batch, per-cell, per-triangle,
  or multi-pass loops to Rust; keep tiny scalar checks or 1-pass loops inline in
  TypeScript when measurement shows TS wins.
- **Ship complete, live-wired kernels:** Every kernel function requires (1) a
  TypeScript reference fallback, (2) a parity test, (3) a measured benchmark
  logged in `docs/KERNEL_AUDIT.md`, and (4) live wiring at the real engine call
  site (no unused test-only performance claims).
- **Native multi-core boundary:** Heavy async workloads (lightmap baking,
  multi-chunk terrain batches, large terrain meshing, large GLB LOD decimation)
  offload to Tokio `spawn_blocking` + Rayon via `isTauri()` bridges and degrade
  cleanly to WASM/TS on web. Real-time 60 Hz loops stay in-process WASM.

## 6. Studio UX/UI, tokens, 3D viewport and controls

- **Eye-friendly token-only styling:** Use semantic `studio-*` / `--studio-*`
  tokens (`studio-theme.css`, `studio-tokens.css`). Keep surfaces neutral dark
  graphite with calm slate-blue accents; avoid harsh neon saturation on chrome.
  New Studio UI must respect user-customizable tokens (`useStudioUiTokens.ts`).
- **Customizable docking & viewport integrity:** Register Studio panels inside
  the split-tree workspace (`layoutTypes.ts`, `layoutPresets.ts`). Every
  wrapper around `Studio3DCanvas` / `StudioViewport` must keep
  `flex-1 flex flex-col min-h-0 w-full h-full` so the WebGL canvas never
  collapses to 0 px; guard `ResizeObserver` against zero-sized frames.
- **Transform vs structural updates:** Keep transform-only part drags separate
  from `rebuildRevision` so gizmos and viewport dragging never rebuild meshes
  mid-drag.
- **Player controls & avatar rig:** Keep standard third-person movement (`A`
  left / `D` right, `W/S` camera-relative, right-drag & Shift-Lock orbit, wheel
  zoom) and keep avatar limbs anchored cleanly to shoulder/hip pivots.
- **End-to-end cross-system integration (no siloed features):** Every object,
  material, texture, property, gizmo, script, save checkpoint, and publish
  version MUST work seamlessly across all connected surfaces: **Explorer <->
  Toolbox <-> Properties <-> 3D Viewport <-> Script Editor <-> Save/Publish <->
  Playtest & Published Player Runtime**. Never ship read-only `"None"` stubs
  when a real catalog/picker exists, never duplicate conflicting controls across
  panels, and never let Studio rendering/physics/scripting diverge from Runtime.

## 7. Working in parallel with other agents

Multiple agents edit this repo at the same time. Assume you are not alone.

- **Stay in your lane.** Only edit files inside the area your task owns. If you
  need a change outside it, report it instead of making it.
- **Never reformat or re-save a file you did not need to change.** A whitespace
  diff on someone else's file creates conflicts and hides real changes.
- **Never revert someone else's work** to make your build pass. If their change
  breaks a check, say so with the file and line, and let the user decide.
- **Do not fight over `dist/`.** If a build fails at `prepare-out-dir`, the
  output directory is locked by another run; wait, or build to a temp out dir.
  Do not delete `dist/` or `dist-studio/` to "fix" it.
- **Report, do not guess.** If a check fails in a file you never touched, state
  that plainly with evidence (path, line count, timestamp).

## 8. Definition of done

A change is not done until all of these are true:

- [ ] `npm run typecheck` (`mochi/` and `mochi-cloud/`) is clean
- [ ] `npm run lint:lines` and `npm run verify:standards` pass
- [ ] `npx vitest run` passes, or any failure is pre-existing and proven so
- [ ] If Rust/WASM changed: `npm run build:wasm` (< 100 KB, all exports), `cargo test -p mochi-kernel --features parallel`, `cargo test --manifest-path mochi-native/src-tauri/Cargo.toml --lib`, and `npm run verify:rust-licenses` pass
- [ ] New user-facing copy exists in all five languages (`en`, `th`, `ja`, `zh`, `id`)
- [ ] No new dependency, or the dependency is permissive and notices regenerated
- [ ] CPU-bound work is in `crates/mochi-kernel` with parity + benchmark in `docs/KERNEL_AUDIT.md`, or the handoff says why it stays in TypeScript
- [ ] When releasing web/desktop: both Player (`build:player`) and Studio (`build:studio`) build cleanly; native `.deb` bundles are rebuilt when Rust or desktop assets change
- [ ] End-to-end parity verified across Explorer, Toolbox, Properties, 3D Viewport, Script Editor, Save/Publish, and Playtest/Player Runtime
- [ ] The handoff states exactly which files changed and which checks were run

## 9. Commands

| Command | Purpose |
| --- | --- |
| `npm run dev:player` / `dev:studio` | Local dev servers |
| `npm run build:player` / `build:studio` | Production web builds |
| `npm run build:wasm` | Build `mochi_physics_wasm.wasm` (< 100 KB) & verify exports |
| `npm run native:build:player` / `native:build:studio` | Build Tauri v2 native desktop bundles |
| `npm run typecheck` | TypeScript across workspaces |
| `npm test` | Vitest across workspaces |
| `npm run lint:lines` | 300-line ceiling (350 for `.rs`) |
| `npm run notices` | Regenerate third-party attribution |
| `npm run verify:standards` | lint + notices + decoupling + asset hosts |
| `npm run verify:rust-licenses` | Audit Cargo workspace licenses (zero GPL/LGPL) |
| `npm run verify:decoupling` | Player/Studio import isolation |
| `npm run benchmark:room` | 30-peer room tick cost |
| `npm run benchmark:client` | Render counters in real Chrome (reports draw calls) |
| `npm run benchmark:kernel` | Kernel versus TypeScript timings; see `docs/KERNEL_AUDIT.md` |
| `npm run verify:fonts` | Proves self-hosted fonts load in a real browser |

## 10. Product decisions already made

Do not reopen these without the user asking:

- Engine reuse: PlayCanvas (MIT) only. Godot is read-only reference. LÖVE is
  blocked because of its LGPL audio dependency.
- Attribution: `mochi/public/THIRD_PARTY_NOTICES.txt`, generated, linked from
  `/credits` and the footer.
- Theme: eye-friendly dark palette through `--studio-*` tokens, customizable via
  Studio Workspace Customizer (`useStudioUiTokens.ts`).
- Native desktop/mobile shell: Tauri v2 (`mochi-native`) sharing `crates/mochi-kernel`.
- No mock data in shipped UI. Empty states are the answer, not placeholders.
