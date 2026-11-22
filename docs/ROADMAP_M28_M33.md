# Mochi Platform Expansion Roadmap (M28 - M33)

Tracks the post-M27 evolution from an independent Web-first 3D engine into a full UGC game platform across gameplay, discovery, creator monetization, avatars, studio tooling, safety, and native distribution.

## Milestones

| Milestone | Scope | Key Contracts | Status |
| --- | --- | --- | --- |
| M28 (P1) | Core Gameplay, Tools, Vehicles & Voice | `Tool` + `StarterPack`/`Backpack` hotbar (1-9), `Seat`/`VehicleSeat` + Shift-Lock, live `leaderstats` on Tab overlay, WebRTC 3D Spatial Voice via `GameRoomDO` | DONE |
| M29 (P2) | Discovery Hub, Server Browser & Live Social | `/games/:id` Game Detail + Server Shards list + Like/Dislike/Favorite, live friend `in_game` presence + Party Follow, D1 Groups/Announcements/MochiPlus | DONE |
| M30 (P3) | Creator Economy, Global Stores & Teleport | `GamePass` & `DevProduct` (`BillingService` + Mochi Coins revenue split), `OrderedDataStore` global leaderboards, `MessagingService`, `TeleportService` + Private Servers | DONE |
| M31 (P4) | Full 7-Slot 3D Avatar UGC & Emotes | `hair`/`face`/`back`/`pants`/`emote` rig + shop support, creator `.glb` accessory upload + `mochi-kernel` bounds/triangle audit, offscreen 3D avatar snapshots | DONE |
| M32 (P5) | Studio Pro UX & Creator Analytics | Visual WYSIWYG 2D UI Editor, Public Creator Toolbox Marketplace, multi-client local playtest simulator, Creator Analytics dashboard | DONE |
| M33 (P6) | Trust Queue, Safety Filter & Native N5-N6 | `AdminPortal` Reports Queue (`player_reports`), Edge profanity filter, `/download` OS portal + CI SHA256 release pipeline (physical G1/G2 & signing secrets pending) | DONE (CODE) |

## Shared Engineering Guardrails

- Maintain <= 300 lines per file across all workspaces (<= 350 for Rust `.rs` files via `npm run verify:standards`).
- Keep 5-locale parity (`th`, `en`, `ja`, `zh`, `id`) for all user-facing strings.
- Offload CPU-heavy mesh, physics, and spatial logic to `crates/mochi-kernel` + `mochi-physics-wasm`.
- Keep Player (`game.lenout.com`) and Studio (`studio.lenout.com`) decoupled at import and build boundaries.
