# Project: Mochi Studio Revamp & Experience Hub

## Architecture

[Thai project map](docs/START_HERE.html) · [Terrain modules](mochi/src/engine/terrain/README.md) · [Studio design](mochi/src/design-system/studio/README.md)

### Split apps (Studio vs Player)

The web client builds as two independent apps that share one engine and one API client:

| App | Document | Entry | Root | Output | Domain |
| --- | --- | --- | --- | --- | --- |
| Player | `mochi/index.html` | `src/apps/player/main.tsx` | `mochi` | `dist/` | tonnam.online |
| Studio | `mochi/apps/studio/index.html` | `apps/studio/main.tsx` | `mochi/apps/studio` | `dist-studio/` | studio.tonnam.online |

- Shared, app-agnostic: `src/engine`, `src/api`, `src/store`, `src/i18n`, `src/routes`, `src/apps/shared/useAppBootstrap.ts`.
- Player root is `src/App.tsx` (portal, catalog, social, shop, admin, game viewport). It must never import `components/studio/` or `pages/StudioPage`.
- Studio root is `src/apps/studio/StudioApp.tsx` (Hub + editor + auth). It must never import `AppContent`, `MochiNavbar`, `Sidebar` or `AdminPortal`.
- Cross-app handoff goes through `resolveStudioExternalUrl` / `resolvePlayerExternalUrl` in `src/routes/studioRouting.ts`, which honour `VITE_STUDIO_URL` / `VITE_PLAYER_URL` (defaults in `.env.development`).
- Legacy `/studio` links on the player origin redirect to the Studio app; publishing from Studio opens the new map in the Player app.
- Build scripts: `build:player` / `build:studio`; deploys: `wrangler.jsonc` (player) and `wrangler.studio.jsonc` (studio).
- Invariants are pinned by `mochi/tests/app_split.test.ts`.

- **Frontend Core (`mochi/src`)**:
  - <u>`routes/studioRouting.ts`: URL parser and router resolver supporting `/studio`, `/studio/:mapId`, and `/play/:mapId`.</u>
  - <u>`App.tsx`: Top-level application routing and view switching, keying pages by mapId for full context isolation.</u>
  - <u>`components/studio/`: Studio components including the Experience Hub (`StudioHub.tsx`), templates (`templates/studioTemplates.ts`), and 3D editor panels.</u>
  - <u>`components`</u>`/studio/assets/`: Asset library panel, access sharing dialog, and the `useAssetLibrary` controller.
  - `engine/environment/`: Starter skybox catalog (CC0 HDRIs), environment state contract, and `SceneEnvironment` (EXR + PMREM lighting).
  - `engine/scripting/`: Server script manifest contract and the rate-limited `RemoteEventBus`.
  - `components/FriendsBar.tsx`: Social presence bar with real authenticated user presence and clean empty states (zero dummy mock data).
  - `index.css` & `tailwind.config.js`: Studio semantic design tokens (`colors.studio` and `--studio-*`) providing an eye-friendly dark palette (#1e1e24, #25252b, #282830, #363640, #ededf2).
- **Cloud Backend (`mochi-cloud/src`)**:
  - `routes/drafts.ts`: Hono REST API for `/api/v1/games/drafts` (`save`, `listMine`, `get`, `delete`) backed by D1 SQLite `studio_project_drafts`.
  - `routes/assetAccess.ts`: Grant and share-token management under `/api/v1/access`.
  - `services/assetAccess.ts`: Pure access policy (owner/admin, visibility, user/public/token grants, expiry).
  - `services/serverScriptValidation.ts`: Server-authority validation of `serverScripts` and `remoteEvents` in draft manifests.
  - `routes/auth.ts`: Authentication and community presence endpoint `/api/v1/auth/community`.
  - `routes/studioTeam.ts`: Team Create REST gateway (`/shared`, `/:id/team`, members, `/:id/team/ws`).
  - `do/StudioDraftDO.ts` + `do/draftCollabCore.ts`: per-draft live room, op validation, locks, debounced D1/R2 flush.
  - `services/studioCollabDb.ts`: `studio_collaborators` grants and `studio_collab_sessions` enable/pause state.

## Feature Inventory

| #  | Feature                                    | Description                                                                                                                                                 | Milestone | Source         |
| -- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------- |
| 1  | Studio Eye-Friendly Design Tokens          | Add colors.studio and --studio-* tokens (#1e1e24 base, #25252b panels, #282830 ribbon, #363640 borders, #ededf2 soft text) while preserving existing tokens | M1        | Survey 2       |
| 2  | Mock Social Data Removal                   | Eradicate FRIENDS_ROSTER (10 dummy profiles) from FriendsBar.tsx; integrate real authenticated presence and clean empty state                               | M1        | Survey 1, 3    |
| 3  | Pre-Configured Starter Templates           | Create studioTemplates.ts defining Baseplate, Flat Terrain, and Obby starter scenes within the 64KB manifest limit                                          | M2        | Survey 3       |
| 4  | Studio Hub Landing View                    | Create StudioHub.tsx with template chooser, recent drafts list via studioDraftsApi.listMine, and project creation triggers                                  | M2        | Survey 1, 3    |
| 5  | Map ID URL Routing & State Isolation       | Implement /studio, /studio/:mapId, and /play/:mapId routing; key StudioPage and PlayerViewport by mapId; teardown WebGL/physics on map change               | M3        | Survey 1, 3    |
| 6  | Studio 3D Editor UX/UI Overhaul            | Update StudioPage, StudioToolbar, 3D Canvas, Hierarchy, Inspector, Object Palette, and Console to the eye-friendly dark theme                               | M4        | Survey 2       |
| 7  | Opaque-Box E2E Test Suite (Tiers 1-4)      | Comprehensive 4-tier E2E test suite covering Hub, routing, theming, templates, and social presence; publishes TEST_READY.md                                 | E2E Track | Survey 1, 2, 3 |
| 8  | Final Verification & Adversarial Hardening | Pass 100% of E2E tests (Tiers 1-4) and execute Tier 5 adversarial stress testing                                                                            | M5        | Strategy       |
| 9  | Starter Skybox & Environment System        | Bundle 7 CC0 HDR skyboxes from `access/Sky`, add environment manifest contract, EXR/PMREM `SceneEnvironment`, and Studio environment panel                  | M6        | access/ assets |
| 10 | Asset Access Control System                | D1 `asset_access_grants`, pure access policy (user/public/token grants + expiry), grant routes, and R2 read enforcement with private cache headers          | M6        | Request        |
| 11 | Asset Library UX/UI                        | Folder navigation, search, visibility cycling, delete, and share-access dialog over `/api/v1/files` and `/api/v1/access`                                    | M6        | Request        |
| 12 | Server Script & Remote Event System        | `serverScripts`/`remoteEvents` manifest contract, rate-limited `RemoteEventBus`, Studio authoring panel, and Worker-side authority validation               | M6        | Request        |
| 13 | Tier 5 Adversarial Suite                   | 83 new adversarial tests across environment coercion, asset SDK contracts, access policy matrix, and server manifest authority                              | M6        | M5             |
| 14 | Asset Upload & Move                        | Drag-and-drop multi-file upload through the multipart pipeline with progress, auto-filing into the open folder, and per-file folder moves                   | M6        | Follow-up      |
| 15 | Room Flood Control                         | Per-player, per-channel token buckets inside the Durable Object with escalation to a temporary block and cleanup on disconnect                              | M6        | Follow-up      |
| 16 | CC0 PBR Material Library                   | 10 Poly Haven material presets extracted from `access/Texture` and downscaled to 512px (2.3 MB total) with a Studio picker                                  | M6        | access/ assets |
| 17 | Material Texture Rendering                 | `materialTexture` on `StudioObject`, cached texture sets, and textured `MeshStandardMaterial` with colour/normal/roughness maps                             | M6        | M6             |
| 18 | Asset Access Keys (upload-before-use)      | `asset_access_keys` table with opaque `acc_` ids issued at upload time; resolution gate rejects unknown, pending, blocked, or unauthorised ids              | M8        | Request        |
| 19 | Access Asset Domain                        | `ACCESS_ASSETS_URL` binding (default `https://assets.tonnam.online`) plus `VITE_ACCESS_ASSETS_URL` so migrating domains is a config change               | M8        | Request        |
| 20 | Uploaded Texture Materials                 | Studio material picker lists uploaded images by access id; objects store `textureAccessId` plus resolved `textureUrl`, and draft save rejects missing uploads | M8        | Request        |
| 21 | Real Server Lua Interpreter                | Lexer, Pratt parser, tree-walking interpreter, and sandboxed globals (`network`, `state`, `math`, `string`, `table`) with step/depth limits; replaces the regex shim | M9        | Audit          |
| 22 | Room Script Loader & Event Registry        | `POST /api/v1/rooms/:id/script` (auth, 128KB cap) forwards `{code, events}` to the Durable Object, which enforces the declared event allowlist on every `script_rpc` | M9        | Audit          |
| 23 | Rust Kernel Build Pipeline                 | `npm run build:wasm` compiles `mochi-physics-wasm` for wasm32-unknown-unknown, copies the binary into `mochi/public/wasm`, and verifies the exported kernel surface | M10       | Audit          |
| 24 | Kernel-Wired Raycast & Sphere-Box          | New `ray_intersect_aabb_normal` export plus inside-box handling in `test_sphere_aabb`; `CollisionDetector.raycastBody` and `testSphereBox` now run through the Rust kernel with TS parity fallbacks | M10       | Audit          |
| 25 | Filtered Ray Queries                       | `raycast(origin, dir, max, { ignoreBodyId, includeTriggers })` so casters stop hitting their own body and trigger volumes are opt-in | M11       | Audit          |
| 26 | Multi-Probe Ground Detection               | Five-point probe with a slope limit, ground snapping, and jump buffering replaces the per-body raycast loop in the character controller | M11       | Audit          |
| 27 | Iterative Contact Solver                   | Four velocity passes plus three positional passes that re-derive depth, with a restitution threshold that removes resting jitter | M11       | Audit          |
| 28 | Adaptive Substepping                       | Bodies moving further than 0.25 m per step are split into up to six substeps so thin floors are not tunnelled; trigger events still fire once per step | M11       | Audit          |
| 29 | Oriented Box Colliders                     | Rotated boxes now use SAT box-box, sphere-OBB, and OBB raycasts, and authored scene rotations are passed into every collider | M11       | Audit          |
| 30 | Server Script Delivery                     | The room loads the published `serverScripts` from the game version manifest on first join, caches the bundle in DO storage, and invalidates it against `current_version_id` | M12       | Audit          |
| 31 | Persistent Player Data                     | `player_data` D1 table with a load-on-join cache, `player.data.get/set/increment` scoped to the calling player, debounced writes, and a durable DO alarm flush | M12       | Audit          |
| 32 | Lua Standard Library                       | `pcall`/`error`/`assert`/`lastError`, `string.format`, trigonometry, `table.remove`/`table.sort`, `time`/`clock`, and seeded `math.random` | M12       | Audit          |
| 33 | Room Sharding                              | Capacity-aware shard assignment per game with a hot-shard cache and a `/api/v1/rooms/:id/assign` discovery endpoint | M12       | Audit          |
| 34 | Player Lifecycle Hooks                     | `room.onPlayerAdded` / `room.onPlayerRemoving` run inside the script with `player.data` bound, and live outside the remote event registry so a client can never invoke them | M13       | Audit          |
| 35 | Shard Pinning for Parties                  | `?shard=N` pins a room instance, the room reports its shard in `room_state` and `/state`, and the client URL helper accepts a shard so friends can meet | M13       | Audit          |
| 36 | Lua Multi-Return                           | Functions return several values, only the tail expression of a list expands, and `pcall` returns `(ok, ...)` with the error message as the second value | M14       | Audit          |
| 37 | Room Invite Chip                           | The player HUD shows the current instance and copies a `?shard=N` invite link so a friend joins the same room | M14       | Audit          |
| 38 | Voxel Terrain Editor                       | RLE-compact heightfield Terrain object, exposed-face meshing with per-cell materials, six sculpt brushes, and merged static colliders | M15       | Request        |
| 39 | Physics Constraints / Joints                | Weld, hinge, spring, rope and rod joints solved per substep inside `PhysicsWorld`, with editor-authored attachment ids | M15       | Request        |
| 40 | Particle Emitters                          | Pooled `THREE.Points` emitters with rate/lifetime/spread/gravity, authored in Studio and mounted in playtest + published runtime | M15       | Request        |
| 41 | Graph-Aware Clipboard                     | Ctrl+C/Ctrl+X/Ctrl+V with descendant preservation, fresh ids, remapped parentId, constraint attachment remap, and paste offset stacking | M16       | Request        |
| 42 | Multi-Select Gizmo Transforms             | Gizmo drag applies the same delta to every selected object with snapshot-based anti-drift, supporting translate/rotate/scale with one merged undo step | M16       | Request        |
| 43 | Viewport Camera Controls                  | WASD flycam, right-drag pan, Focus (F) on selection, four view presets (iso/top/front/right), and configurable grid/rotation/scale snap increments | M16       | Request        |
| 44 | Joint Visualisation Lines                 | Overlay lines drawn between constraint attachment points so joints are visible in the editor viewport | M16       | Request        |
| 45 | CSS Design Token System                   | Single-source-of-truth `--studio-*-rgb` CSS variables with dark/light theme support, Tailwind `rgb(var() / <alpha>)` mapping, semantic state tokens, object-type identity classes, and reusable utility classes replacing all hardcoded palette colours | M16       | Request        |
| 46 | Team Create Collaborative Editing    | Owner/invite/role management, shared drafts, per-draft Durable Object room, live ops, presence, object locks, server-authoritative save, and token-only Studio UI | M17       | Request        |
| 47 | Studio Shell & Declarative Property Grid | Menu bar, ribbon tabs with group bodies, docked toolbox/explorer/properties/output, status bar command line, and a data-driven property schema (`PropertyGroupDef` + `PropertyControl`) shared by services and parts | M18       | Refactor       |
| 48 | CodeMirror 6 Studio Code Editor           | Modular CodeMirror 6 editor replacing textarea/overlay in ScriptConsole with --studio-* token theme and SSR fallback | M19       | Survey 1       |
| 49 | Mochi Engine Autocomplete & IntelliSense  | Context-aware code completion for Mochi globals (`Instance`, `Vector3`, `CFrame`, `task`, `ui`, `players`, `script.Parent`, `node.Touched:Connect`) | M19       | Survey 3       |
| 50 | Built-in Game Mechanic Snippets           | Snippet completions and insertion for Hazard block, Coin collectible, Dialogue NPC trigger, and Door tween | M19       | Survey 3       |
| 51 | Real-Time Lua Diagnostics & Jump-to-Line  | Real-time syntax validation via wasmoon compile check, @codemirror/lint markers, and jump-to-line error navigation | M19       | Survey 2       |
| 52 | Script Editor Automated Vitest Suite      | Comprehensive unit tests covering syntax checker, diagnostics navigation, engine completions, snippets, and SSR rendering | M19       | Survey 2       |
| 53 | Customizable Workspace Layout System      | Binary split tree layout engine, dockable & resizable panels, tabbed grouping, visual dock overlay, draggable splitters, and persistence | M20       | Survey 1, 2, 3 |
| 54 | Core Part Properties, Hierarchy & Spawn   | `transparency`, `canQuery`, `castShadow`, distinct `folder` vs `model`, multi-SpawnLocation (`neutral`/zone), Attributes, `CollectionService`, `ROADMAP_M21_M26.md` | M21 | Request R1, R2 |
| 55 | Lighting, Environment & Post-Processing   | `ambientColor`, `outdoorAmbientColor`, `brightness`, `diffuseScale`, `specularScale`, selective bloom + color grading, Playtest env sync, Lua `Lighting` | M22 | Request R3 |
| 56 | 3D World UI, Interaction & VFX            | `ProximityPrompt` (`.Triggered`), `BillboardGui`, `SurfaceGui`, and depth-aware `Highlight` | M23 | Request R4 |
| 57 | 2D GUI & React Engine Upgrade             | `TextBox`, `UIStroke`, `UIGradient`, `CanvasGroup`, GUI input events, React keys/`Fragment`/hooks/`[React.Event.*]`/`[React.Change.*]` | M24 | Request R5 |
| 58 | Luau Syntax, Stdlib, Raycast & Modules    | Line-preserving Luau preprocessor, `onNodeError` lineOffset fix, stdlib, `CFrame.fromMatrix`, `RaycastParams`, `ModuleScript`/`require`, `game:GetService` | M25 | Request R6 |
| 59 | Remote Comm, Coroutines, Camera & Input   | Multi-coroutine scheduler, `RemoteEvent`/`RemoteFunction`/`BindableEvent`, `Workspace.CurrentCamera`, and `UserInputService` | M26 | Request R7 |
| 60 | M21-M26 Integration, E2E & Parity         | Cross-milestone E2E tests, `docs/API_PARITY.md` update, full `typecheck`/`verify:standards`/`test`/builds verification | M27 | Request R1, R8 |
| 61 | Roblox-Style Named DataStores | `DataStoreService:GetDataStore(name, scope)` + `GetGlobalDataStore` on server and Studio playtest: Get/Set/Update/Increment/Remove, ListKeys, automatic 8-version history, preloaded per-room cache, `game:GetService`, and owner-only REST `/api/v1/stores/:gameId/data` | M42 | Request |
| 62 | Server Runtime Services & Better Tween | Server `TweenService`/`TweenInfo`/`Enum` (9 easing styles), `RunService.Heartbeat`, `task.spawn/delay/defer`, `Players` signals, `HttpService` JSON/GUID, client `Debris`; one `LuaRuntimeClock` driven by a DO heartbeat replaces per-tween timers | M43 | Request |

## Milestones

| #   | Name                                              | Scope                                                                                                        | Dependencies | Status      |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------ | ----------- |
| M1  | Design Tokens & Social Mock Removal               | Add studio color scale to tailwind and CSS; clean mock friends in FriendsBar.tsx                             | none         | DONE        |
| M2  | Templates & Studio Hub Landing View               | Implement studioTemplates.ts and modular StudioHub.tsx with drafts list                                      | M1           | DONE        |
| M3  | Map ID Routing & State Isolation                  | Extend studioRouting.ts and App.tsx for /studio/:mapId and /play/:mapId with clean map state isolation       | M2           | DONE        |
| M4  | Studio 3D Editor UX/UI Overhaul                   | Modernize all Studio 3D editor panels and canvas container to eye-friendly dark palette                      | M1, M3       | DONE        |
| M5  | Final Milestone: 100% E2E Pass & Tier 5 Hardening | Validate 100% pass across E2E test suite Tiers 1-4 and execute Tier 5 adversarial hardening                  | M1-M4, E2E   | DONE        |
| E2E | E2E Testing Track                                 | Author comprehensive opaque-box E2E test suite (Tiers 1-4) and publish TEST_READY.md                         | none         | DONE        |
| M6  | Asset Platform & Server Authoring                 | Starter skyboxes, asset access grants, asset library UI, server script/remote event system, and Tier 5 suite | M5           | DONE        |
| M7  | Upload, Flood Control & Materials                 | Drag-and-drop upload with folder filing, DO rate limiting, and the CC0 PBR material library                  | M6           | DONE        |
| M8  | Access Keys & Asset Domain                        | Opaque access ids, upload-before-use enforcement on draft save, and the rebindable access asset origin       | M7           | DONE        |
| M9  | Real Server Scripting                             | Replace the regex shim with a real interpreter, expose the room script loader, and enforce the remote event registry | M8           | DONE        |
| M10 | Physics Kernel Verification                       | Reproducible Rust build pipeline and kernel-backed raycast / sphere-box narrowphase with parity tests                  | M9           | DONE        |
| M11 | Physics Solver & Collider Fidelity                | Filtered rays, multi-probe grounding, iterative solver, substepping, and oriented box colliders                      | M10          | DONE        |
| M12 | Server Authoring Runtime                          | Automatic script delivery to rooms, persistent per-player data, a fuller Lua stdlib, and capacity-aware room shards  | M11          | DONE        |
| M13 | Room Lifecycle & Party Joining                    | Player join/leave hooks for scripts, a live player count, and shard pinning so a party can share an instance        | M12          | DONE        |
| M14 | Lua Fidelity & Party Invites                      | True multi-return (including `pcall(ok, err)`) and an in-game invite chip that copies a shard-pinned link            | M13          | DONE        |
| M15 | Terrain, Constraints & Particles                  | Voxel sculpting, joint solver, particle emitters across editor, playtest and published runtime                          | M14          | DONE        |
| M16 | Editor Parity & CSS Tokens                        | Clipboard, multi-select gizmo, flycam/view presets/snap config, joint overlay, and unified CSS design token system       | M15          | DONE        |
| M17 | Team Create Studio                    | Roles, shared drafts, WebSocket live editing, presence/locks/awareness, DO persistence, and CSS-token-only UI       | M16          | DONE        |
| M18 | Studio Shell & Property Grid          | Shell chrome extraction, declarative property schema, legacy panel removal, and shell test coverage                | M17          | DONE        |
| M19 | Modern Lua Scripting Experience       | CodeMirror 6 editor, Mochi engine autocomplete, game snippets, real-time syntax checking, and jump-to-line navigation | M18          | DONE        |
| M20 | Customizable Workspace Layout System  | Binary split tree layout engine, dockable & resizable panels, tabbed grouping, visual dock overlay, draggable splitters, and persistence | M18 | DONE        |
| M21 | Part Props, Hierarchy, Spawn & Tags   | `transparency`, `canQuery`, `castShadow`, `folder` vs `model`, multi-spawn, Attributes, `CollectionService`, `ROADMAP_M21_M26.md` | M20 | DONE |
| M22 | Lighting, Env & Post-Processing       | `ambientColor`/`outdoorAmbientColor`/`brightness`/`diffuseScale`/`specularScale`, selective bloom/grading, Lua `Lighting` | M21 | DONE |
| M23 | 3D World UI, Interaction & VFX        | `ProximityPrompt`, `BillboardGui`, `SurfaceGui`, `Highlight` | M21, M22, M24 | DONE |
| M24 | 2D GUI & React Engine Upgrade         | `TextBox`, `UIStroke`, `UIGradient`, `CanvasGroup`, GUI input events, React keys/`Fragment`/hooks/`Event`/`Change` | M20 | DONE |
| M25 | Luau Syntax, Stdlib, Raycast & Modules | Luau preprocessor + line map, stdlib, `CFrame.fromMatrix`, `RaycastParams`, `ModuleScript`/`require`, `game:GetService` | M21 | DONE |
| M26 | Remote Comm, Camera & Input           | Coroutine scheduler, `RemoteEvent`/`RemoteFunction`/`BindableEvent`, `CurrentCamera`, `UserInputService` | M24, M25 | DONE |
| M27 | M21-M26 Integration, E2E & Parity     | Cross-milestone E2E tests, `docs/API_PARITY.md`, full standards/typecheck/build verification | M21-M26 | DONE |
| M28 | Gameplay Loops, Vehicles & Voice        | `Tool` + `StarterPack`/`Backpack` hotbar (1-9), `Seat`/`VehicleSeat` + Shift-Lock, Tab `leaderstats`, 3D Spatial Voice | M27 | DONE |
| M29 | Discovery Hub, Server Browser & Social  | `/games/:id` details, server shards, Like/Dislike/Favorite, live `in_game` presence + Party Follow, D1 Groups/News/Plus | M28 | DONE |
| M30 | Creator Economy, Stores & Teleport      | `GamePass`/`DevProduct` (`BillingService`), `OrderedDataStore`, `MessagingService`, `TeleportService`, CalVer `26.x` + `0.1.0` | M28, M29 | DONE |
| M31 | Full 7-Slot 3D Avatar UGC & Emotes      | `hair`/`face`/`back`/`pants`/`emote` rig, creator `.glb` upload + `mochi-kernel` UGC audit, offscreen avatar snapshots | M28 | DONE |
| M32 | Studio Pro UX & Creator Analytics       | Visual 2D UI Editor, Public Creator Toolbox Marketplace, multi-client playtest simulator, Creator Analytics dashboard | M30 | DONE |
| M33 | Trust Queue, Profanity Filter & Release | `AdminPortal` Trust Queue (`player_reports`), Edge profanity filter, `/download` OS portal & CI SHA-256 native matrix | M29 | DONE (CODE) |
| M39 | Profiles, Multi-Session Accounts & Group Co-Creation | Uploaded profile photos (`users.avatar_url`), per-surface account sessions with owner-only revoke, community group roster with roles, and role-gated shared group worlds (`group_id` on drafts & games) | M29, M38 | DONE |
| M40 | Multi-Select Property Editing | Shared-field policy (`sharedPropertyFields.ts`), schema-driven property grid split out of `StudioObjectProperties`, mixed-value badges and `aria-checked` toggles, whole-selection writes through `applyBatchOrSingleObjectUpdate`, localized selection notice in 5 languages | M16, M21 | DONE |
| M41 | Real Catalog Only | Retired the shipped fallback games (`catalogDefaults.ts`) and added migration `0035` to remove the seeded demo games, so the catalog, home and landing pages list only games that real creators published | M40, M29 | DONE (CODE) |
| M42 | Named DataStores & Playtest Emulation | Named KV stores with scopes and automatic version history (`0036_datastores.sql`), room preload + ordered write-behind cache, server `game:GetService`, Studio playtest localStorage emulation, and creator REST API | M30 | DONE |
| M43 | Server Runtime Services & Better Tween | `mochi-cloud/src/services/lua/{luaRuntimeServices,luaTween,luaRuntimeClock,luaEasing,luaTweenValues,luaSignal,luaPlayersService}.ts`, `do/roomHeartbeat.ts`, and client `Debris` prelude; one authoritative clock drives Tween/RunService/task/Players with parity tests | M42 | DONE |
| M44 | Avatar Trust, Moderation & Mock Cleanup | Admin API for wearable assets (`GET/PATCH /api/v1/admin/avatar-assets`, audit-logged `active`/`delisted`/`blocked`), owner-aware delisted rendering, purchase refusal for non-active assets, edge text filter on every creator publish path, migration `0042` removing the 28 seeded mock accessories and the emptied in-code catalog; Admin Portal "Avatar Assets" tab (`AdminAvatarAssetsTab.tsx`, `api/adminAssets.ts`) with status/slot/search filters, paging and delist/block/restore; the `admin` i18n domain split out of the main locale files; player-facing asset report button on shop items (`AssetReportDialog.tsx` -> `POST /api/v1/avatar-assets/reports`, rows in `player_reports` as `target_type='asset'`, shown in the Admin Portal reports queue) plus migration `0043` creating `admin_audit_logs`; painted-clothing image content scan (`clothingImageScan.ts` + PNG decode) refusing bad metadata/empty art and holding skin-toned artwork for review, with blocked-hash re-upload refusal and 5-language scan copy; `docs/ROADMAP_AVATAR_R6.md` phase 1 | M31, M39 | DONE (CODE) |
| M45 | Avatar Creator Funnel & Featured Shelf | Outfit Studio entry points from empty shop and empty shirt slots, five procedural starter templates with editable colours in `clothingStarters.ts`, admin-curated featured shelf (`0044_shop_featured.sql`, `/api/v1/shop/items?featured=1`, `POST /api/v1/admin/shop-items/:id/feature`) that stays honest when empty, and `scripts/publish-starter-outfits.mjs` publishing a starter set through the real clothing API | M44 | DONE (CODE) |

| M46 | Full-Body Skin Layer | `skinTemplate.ts` (all six R6 faces on one 1024px canvas) and `skinRenderer.ts` (2% shells under the 6% garment shells); `skin` slot through the clothing publish route, registry, appearance manifest, avatar picker, shop category and `PUT /avatars/me` (`0045_avatar_skin.sql`); skin-tone scan heuristic disabled for this slot only; 5-language copy | M44, M45 | DONE (CODE) |

| M47 | Face & Head Decal Layer | `headDecalTemplate.ts` reuses the six head rectangles of the skin canvas on a 4% shell above the skin and below accessories; `headDecal` slot through the clothing publish route, registry, appearance manifest, avatar picker, shop category and `PUT /avatars/me` (`0046_head_decal.sql`); scan tone exemption shared with the skin slot; 5-language copy | M46 | DONE (CODE) |
| M48 | Extra Accessory Attach Points | `wrist` (one instance per arm) and `waist` (torso) as first-class registry slots with primitive styles, rig frames, avatar fields (`0047_attach_points.sql`), manifest layers, picker, workbench and shop categories; 5-language copy | M47 | DONE (CODE) |
| M49 | R6 Animation Library & Emote Packs | Six validated, retargetable clips shipped as JSON and mesh-free GLB with a Studio import row; `0048_emote_packs.sql` groups up to 8 creator-owned emotes behind one shop item, with ownership checked on equip and pack emotes merged into the appearance manifest; `EmotePackPublisher.tsx` and an `emotePackSlot` shop category, 5-language copy; player wheel resolves pack emotes from the appearance manifest and plays them on the live rig through `stepEmoteAnimation` | M48 | DONE (CODE) |

## Interface Contracts

### studioRouting.ts <-> App.tsx

- `parseStudioRoute(pathname: string, search: string)`: returns `{ isStudio: boolean, mapId: string | null }`.
- `parsePlayRoute(pathname: string)`: returns `{ isPlay: boolean, mapId: string | null }`.
- `resolveStudioPath(mapId?: string | null)`: returns `mapId ? '/studio/' + mapId : '/studio'`.
- `resolvePlayPath(mapId: string)`: returns `'/play/' + mapId`.

### studioTemplates.ts <-> StudioHub.tsx

- `STUDIO_TEMPLATES`: Array of `StudioTemplateDefinition` `{ id: string, name: string, description: string, previewType: string, objects: StudioSceneObject[], scriptCode: string }`.
- Templates:
  - `baseplate`: Dark slate 64x64 grid, spawn pad, standard starter Lua script.
  - `flat_terrain`: Expansive grass 80x80 platform, spawn pad, scenic platforms.
  - `obby`: Obstacle course with spawn island, neon jump steps, hazard lava floor, checkpoint, and victory podium.

### studioDraftsApi <-> StudioHub.tsx

- `studioDraftsApi.listMine(token?: string)`: returns `{ drafts: StudioDraftRecord[], total: number }`.
- `studioDraftsApi.save(payload: SaveDraftPayload, token?: string)`: returns `{ draft: StudioDraftRecord }`.

### Team Create Contracts

- D1: `studio_collaborators(map_id, user_id, role, invited_by, created_at)` and `studio_collab_sessions(map_id, owner_id, enabled, created_at, updated_at)` (migrations `0019` / `0020`). The draft creator (or an admin) is the implicit `owner`; collaborators are `editor` or `viewer`.
- REST: `GET /api/v1/games/drafts/shared`, `GET|POST /:id/team`, `GET|POST /:id/team/members`, `PATCH|DELETE /:id/team/members/:userId`. Only the owner manages the session and grants. Pausing keeps invites; role changes and removals call the DO `/revoke` control request (`userId: *` evicts everyone).
- WebSocket: `GET /:id/team/ws?token=<jwt>` (browsers cannot set Authorization headers). The route verifies the token, rejects paused rooms with 409 and forwards verified `x-mochi-user-*` headers to `STUDIO_DRAFT`.
- Protocol: `init`, `op`, `presence`, `locks`, `awareness`, `saved`, `error`, `resync`, `ping`/`pong`. Ops are `add`, `remove`, `update`, `bulk`, `manifest_patch`; bulk cannot nest and object ids are immutable.
- Server authority: editors patch only `scriptCode`, `language`, `environment`, `version`, `animations`, `animationStateMachine`; owners also patch `serverScripts`, `remoteEvents`, `title`. `objects` can never be replaced through `manifest_patch`, and `__proto__`/`constructor`/`prototype` keys are rejected. A selected object is locked, so another editor cannot update or remove it.
- The DO is the single writer during a live session and debounces `persistCollabDraft()` into D1/R2 via `alarm()`. Offline, editors may still save a shared draft through `POST /api/v1/games/drafts`, but ownership never transfers.
- Frontend: `src/components/studio/team/` owns `teamOps` (pure diffs), `TeamCreateClient` (reconnecting socket), `useTeamRoom` (REST), `useTeamSync` (convergence), `useTeamCreate`, `useStudioTeamBridge`, and the token-only panel/presence/controls UI localized through the dedicated 4-locale `team` i18n domain (`src/i18n/locales/*StudioTeam.ts`). Version gaps or rejected ops trigger `resync`.

### Theme Tokens <-> Studio Components

- Background canvas well: `bg-studio-bg` (`#1e1e24`)
- Docked panels & drawers: `bg-studio-panel` (`#25252b`)
- Top ribbon & header bars: `bg-studio-ribbon` (`#282830`)
- Subdued borders: `border-studio-border` (`#363640`)
- Soft primary text: `text-studio-text` (`#ededf2`)
- Soft muted text: `text-studio-muted` (`#a0a0ab`)
- Modal scrims: `bg-studio-overlay/60` (`--studio-overlay-rgb`, dark `6 8 14` / light `15 23 42`). All Studio UI must use `studio-*` tokens only.
- M37 Unified Theme System: `useThemeStore.ts` adds `'system' | 'dark' | 'light'` preference synced to `<meta name="color-scheme">`, `matchMedia('(prefers-color-scheme: light)')`, cross-tab `storage` events, and inline head FOUC scripts (`index.html` & `apps/studio/index.html`); `styles/studio-presets.css` bridges all 6 custom `[data-mochi-theme]` packs onto `--studio-*-rgb` with `prefers-contrast: more` and `forced-colors: active` fallbacks.

## Server Scripting Contracts

- The room id in the client is `room_<slug>`; `GET /api/v1/rooms/:id/ws` resolves the shard (`room_<slug>#N`) before forwarding to the Durable Object. `?shard=N` pins a specific instance, and the room echoes its shard in `room_state` and `/state`.
- On the first join, the DO reads `games.current_version_id` and loads the matching `game_versions.manifest_json` `serverScripts` (enabled only) plus `remoteEvents` with `direction: 'toServer'`. The bundle is cached in DO storage and rebuilt when the version pointer changes.
- Script globals: `print`, `network.{OnServerEvent,FireClient,Broadcast}`, `room.{onPlayerAdded,onPlayerRemoving,playerCount}`, `state.{get,set}`, `player.data.{get,set,increment}`, `game:GetService(...)`, `DataStoreService`, `MessagingService`, `TeleportService`, `math`, `string`, `table`, `pcall`/`error`/`assert`/`lastError`, `time`, `clock`. `os` is deliberately absent.
- `DataStoreService:GetDataStore(name, scope?)` (and `GetGlobalDataStore()`) returns a named store with `GetAsync`/`SetAsync`/`UpdateAsync`/`IncrementAsync`/`RemoveAsync`/`ListKeysAsync`/`GetVersionAsync`/`ListVersionsAsync`; rooms preload the game's entries + ordered scores before server scripts run, serve reads from memory and write through D1 in order. Keys, store names and scopes use `[A-Za-z0-9_.:-]{1,64}`, values are JSON up to 256 KB, and the last 8 versions per key stay in `datastore_versions`.
- `LuaRuntimeClock` (`services/lua/luaRuntimeClock.ts`) is advanced by `attachRoomHeartbeat()` on a 50 ms DO interval with dt clamped to 0.25 s; it drives `RunService.Heartbeat`, `task.spawn/delay/defer`, `Players.PlayerAdded`/`PlayerRemoving`, and every `TweenService` tween. `task.wait` raises a clear error on the server (no coroutines); `HttpService` is JSON/GUID only.
- Lua functions may return several values. Only the tail expression of an assignment, return, argument list, or table constructor expands; every other position takes the first value. `pcall` returns `(true, ...results)` or `(false, message)`, and `lastError()` still exposes the message.
- The player HUD shows the instance and copies `<origin><path>?shard=N`; opening that link pins the shard on the WebSocket route.
- Lifecycle hooks run with `player.data` bound and are stored outside the remote event registry, so a declared remote event can never reach them.
- `player.data` is bound to the dispatching player, so a script cannot read or write another player's data. Writes are debounced into D1 `player_data` and flushed on disconnect or by a DO alarm.

## Physics Contracts

- `PhysicsWorld.raycast(origin, direction, maxDistance, options?)`: `options.ignoreBodyId` skips the caster and `options.includeTriggers` opts trigger volumes into the query (default off).
- Solver tuning lives on the world: `solverIterations` (velocity passes), `positionIterations` (depth-converging passes), `restitutionThreshold`, `linearSlop`, `maxSubStepDistance`.
- `RigidBody.rotation` is Euler XYZ in radians. A non-zero rotation on a box switches narrowphase to `oriented.ts` (SAT box-box, sphere-OBB, OBB raycast); `setRotation()` refreshes the world AABB.
- `CharacterPhysicsController` probes five ground rays spread by `horizontalRadius * 0.6`, accepts surfaces with `normal.y >= minGroundNormalY` (0.7), checks the sphere against the finite top of level boxes, and snaps down ledges up to `groundSnapDistance` when supported. A stationary rider follows the platform’s Euler rotation and translation through the existing swept move.

## Advanced Authoring Contracts

- Three new `StudioObjectType` values: `terrain`, `constraint`, `particle`. Payloads live on `obj.terrain` / `obj.constraint` / `obj.particle` and are validated on manifest load.
- Shared `engine/terrain` stores up to 64 × 64 × 32 cells per layer. RLE heights and materials can carry optional void masks and local tides. See `data/codec.ts` for validation and serialization.
- Heightfields use exposed faces and merged collision boxes. Volumes use surface meshes and triangle queries. Only editor input and overlays live in `engine/studio/terrain`.
- Sculpt brushes: `raise`, `lower`, `smooth`, `flatten`, `paint`, `erase`, `cave`, `water`. Each is pure and merged into one undo step via `mergeKey: terrain:<id>`.
- Constraints: `weld`, `hinge`, `spring`, `rope`, `rod`. `PhysicsWorld.addConstraint()` registers with `ConstraintSolver`, which runs once per substep after integration and before contact solving. Body ids resolve raw or with `physics_`/`trigger_` loader prefixes.
- Particle emitters are pooled `THREE.Points`; `AdvancedFeatureRuntime` mounts them in playtest and published play, driven by `WorldAttachment.tick(dt)` on the fixed physics tick.
- `StudioScene.setTerrainBrush()` switches left-drag from camera orbit to sculpting; `setTerrainEditCallback()` reports each brush stroke to the document.

## M21-M26 Cross-Milestone Contracts

Full scope, deliverables, and contracts live in `docs/ROADMAP_M21_M26.md` (and `docs/API_PARITY.md`). Key shared boundaries:
- **M21 Part/Hierarchy/Spawn**: `StudioObject` adds `transparency` (0..1), `canQuery`, `castShadow`, `attributes`, `tags`, `neutral`/`spawnZone`, and distinct `folder` (`StudioObjectType`), all whitelisted in `sanitizeStudioObject` and `worldOpSerialize`. `PhysicsWorld.raycast` skips `body.canQuery === false`. `RuntimeWorld` owns `CollectionService` tag index and `selectSpawnPoint` resolver; `luaServiceRegistry` lets M22-M26 register Lua services cleanly.
- **M22 Lighting/Post-Processing**: `EnvironmentState` extends with `ambientColor`, `outdoorAmbientColor`, `brightness`, `diffuseScale`, `specularScale`, bloom & color grading fields; shared `PostProcessingPipeline` (`EffectComposer` + `UnrealBloomPass` + color grading `ShaderPass` + single `OutputPass` tone map) feeds `RuntimeEngine`, `StudioScene`, and `PlaytestRuntime`; Lua `Lighting` service binds to `SceneEnvironment`.
- **M23 World UI/VFX**: `ProximityPrompt` (`.Triggered`, LoS via `PhysicsWorld.raycast`), `BillboardGui`, `SurfaceGui` (`CanvasTexture` on `NormalId`), and `Highlight` (`DepthMode` `AlwaysOnTop`/`Occluded` inverted-hull/overlay) attach via `RuntimeWorld` / `AdvancedFeatureRuntime` and project via `LuaOverlays`.
- **M24 2D GUI & React**: `GuiTreeStore` adds `TextBox` (exporting focus state for M26 `gameProcessed`), `UIStroke`, `UIGradient`, `CanvasGroup`, generic input signals, and `reorderChildren`; `ReactRoot` adds `Fragment`, child array flattening, keyed reconciliation + keyed hook paths, `useRef`/`useMemo`/`useCallback`, and `[React.Event.*]`/`[React.Change.*]` tagged keys.
- **M25 Luau & Modules**: Line-preserving `preprocessLuau()` runs before `ScriptContext`, `luaSyntaxChecker`, and `mochi-cloud` Lua; `onNodeError` subtracts `lineOffset`; `RaycastParams.new()` passes `canQuery`/filter lists to `PhysicsWorld.raycast`; `ModuleScript`/`require()` caches per-VM; `game:GetService(name)` resolves via `luaServiceRegistry`.
- **M26 Remotes, Camera & Input**: `ScriptContext` supports multi-coroutine yield/resume for `RemoteFunction:InvokeServer` and `task.spawn`; `RemoteEvent`/`RemoteFunction`/`BindableEvent` bridge client `RemoteEventBus`/`playerSession` and `GameRoomDO`; `Workspace.CurrentCamera` (`Custom`/`Scriptable`) gates `FollowCamera`; `UserInputService` emits `InputBegan`/`InputChanged`/`InputEnded`/`MouseWheel`/`TouchPinch` with `gameProcessed`.

## Code Layout

- `mochi/src/routes/studioRouting.ts` - Studio & Play URL route parsing and link generation
- `mochi/src/App.tsx` - Root routing, tab state, and map view mounting
- `mochi/src/components/studio/templates/studioTemplates.ts` - Pre-configured starter templates
- `mochi/src/components/studio/StudioHub.tsx` - Experience Hub landing container
- `mochi/src/components/studio/StudioHubTemplates.tsx` - Template chooser cards
- `mochi/src/components/studio/StudioHubRecentList.tsx` - Recent experiences / drafts grid
- `mochi/src/components/FriendsBar.tsx` - Social bar with real authenticated user presence
- `mochi/src/pages/StudioPage.tsx` - Editor wiring: document, team, environment and publish state
- `mochi/src/pages/studio/StudioViewport.tsx` - Centre region: builder canvas, animation dock, script tab, publish tab
- `mochi/src/pages/studio/useStudioSavePublish.ts` - Draft save and publish submission round-trips
- `mochi/src/pages/studio/useStudioScriptRunner.ts` - Browser Lua run state for the script tab
- `mochi/src/components/studio/shell/StudioShell.tsx` - Binds the document to the chrome (ribbon, menus, docks, status bar)
- `mochi/src/components/studio/shell/StudioEditorShell.tsx` - Chrome layout with every dock as a slot
- `mochi/src/components/studio/shell/ribbonGroups.tsx` / `ribbonCatalog.tsx` - Per-tab ribbon bodies and the part/brush/gizmo catalogs
- `mochi/src/components/studio/shell/StudioExplorerPanel.tsx` - Service tree with parts nested under Workspace
- `mochi/src/components/studio/shell/StudioPropertiesPanel.tsx` - Properties dock that swaps between service and part schemas
- `mochi/src/components/studio/shell/propertyControls.tsx` / `servicePropertySchema.ts` / `StudioObjectProperties.tsx` - Declarative property grid and its schemas
- `mochi/src/components/studio/shell/StudioOutputPanel.tsx` / `StudioStatusBar.tsx` / `useStudioSystemLog.ts` - Output console, command line and bounded log buffer
- `mochi/src/engine/studio/hierarchy.ts` - Pure parent-chain helpers (`isDescendant`, `childMap`, `rootObjects`)
- `mochi/src/components/studio/Studio3DCanvas.tsx` - Three.js canvas viewport container
- `mochi/src/components/studio/StudioObjectPalette.tsx` - Object palette used by the toolbox Insert tab
- `mochi/src/components/studio/StudioMapDesignerPanel.tsx` / `StudioMapMinimap.tsx` & `engine/studio/{mapKitCatalog,mapBlueprints,mapPlacement,mapLayoutOps}.ts` - Interactive 3D Map Designer, 2D Blueprint minimap, grouped layout ops, and 1-click playable map blueprints
- `mochi/src/components/studio/ScriptConsole.tsx` - Lua script editor and console body
- `mochi/src/components/studio/editor/CodeMirrorEditor.tsx` - CodeMirror 6 editor wrapper with SSR fallback and line jump
- `mochi/src/components/studio/editor/cmStudioTheme.ts` - CodeMirror 6 styling with `--studio-*` CSS variables
- `mochi/src/components/studio/editor/luaSyntaxChecker.ts` - Lua 5.4 syntax error checking via wasmoon compilation
- `mochi/src/components/studio/editor/luaLinter.ts` - CodeMirror 6 linter extension, error diagnostics, and jump-to-line navigation
- `mochi/src/components/studio/editor/luaCompletions.ts` - Context-aware autocomplete for Mochi globals and members
- `mochi/src/components/studio/editor/luaSnippets.ts` - Built-in game mechanic snippets (hazard, coin, dialogue, door)
- `mochi/src/index.css` & `styles/{theme-presets,studio-presets,studio-theme}.css` - Unified `--mochi-*` / `--studio-*-rgb` theme tokens and 6 custom theme pack bridges
- `mochi/tailwind.config.js` - Tailwind theme tokens (colors.studio)
- `mochi/src/components/studio/team/` - Team Create hooks, transport, op helpers and token-only UI
- `mochi/src/api/studioTeam.ts` - Typed Team Create REST SDK and WebSocket URL builder
- `mochi-cloud/src/routes/studioTeam.ts` / `src/do/StudioDraftDO.ts` - REST gateway and live room
- `crates/mochi-kernel/` & `mochi-physics-wasm/` - Shared modular pure-Rust compute kernel (broadphase, solver, terrain, lightmap, navigation, ugc_audit) and WASM exports checked by `scripts/build-physics-wasm.mjs`
- `mochi-native/` - Tauri v2 desktop/Android native host (`cache.rs`, `compute.rs`, `deep_link.rs`, `studio_io.rs`, `platform.rs`)
- `mochi-cloud/src/routes/social.ts` & `reports.ts` - Real D1 friends, direct messages, trades, and player/map reports
- `mochi-cloud/src/routes/payments.ts` & `do/movementAudit.ts` - M34 Coin top-ups/DevEx payouts (`0029`) and M36 DO movement-envelope Trust Queue audit
- `mochi/src/components/common/NativeUpdateBanner.tsx` & `scripts/load-rooms.mjs` - M35 native HTTPS updater banner and M36 live multi-room WebSocket bench
- `mochi/src/config/version.ts` & `docs/ROADMAP_M28_M33.md` / `docs/ROADMAP_M34_M36.md` / `docs/ROADMAP_M37_THEME.md` - Dual release versioning (`26.1.0` / `26.0.0-creator` CalVer + `0.1.0` core SemVer) and M28-M37 specs
- `mochi/src/components/{MochiNavbar,NavbarAccountPopover,Sidebar}.tsx`, `home/{HomeFriendsCarousel,GameCard3D}.tsx`, `shop/CommerceTabsBar.tsx`, & `pages/AvatarPage.tsx` - M38 Player & Portal Redesign (slim single-row topbar, compact 7+More sidebar, Friends Online carousel, clean key-art covers, full-page `/avatar` customizer, unified commerce tabs)
- `mochi-cloud/src/routes/{accountProfiles,groupStudio}.ts` & `mochi/src/components/{groups/GroupCommunityView,studio/StudioHubCommunitySection}.tsx` - M39 Profile Photos, Multi-Session Accounts & Community Group Co-Creation (`0031` migration, `docs/ROADMAP_M39_PROFILES_SESSIONS_GROUPS.md`)

## Invariants & Compliance Rules

> Binding standard for every agent and contributor: **`AGENTS.md`**. This section
> is the summary; `AGENTS.md` is authoritative and adds the parallel-work
> protocol, i18n placement rules and the definition of done.
- Single Responsibility Principle (SRP): Every file must remain strictly <= 300 lines of code (<= 350 for Rust `.rs` files).
- Zero Unicode emojis across all files (Probe 4B compliance).
- Zero legacy platform brand strings (rebrand compliance).
- 5-locale i18n key parity across th, en, ja, zh, id (`th` default in `i18n/registry.ts`).
- Studio UI colours must come exclusively from CSS design tokens (`--studio-*-rgb` / `studio-*` utilities); raw palette utilities are forbidden.
