# Asset System: One Stable Id, From Studio To Runtime

Status: design approved 2026-12-16. Milestones M-A to M-F; each one lands
behind the same rule: a creator references an asset by **access id** and never
by URL, in every surface (Studio property, Lua, manifest, runtime).

## What already existed

| Layer | Where | Note |
| --- | --- | --- |
| Content-addressed bytes | R2 `assets/sha256/<hash>` | Identical files share bytes |
| Upload | `/api/v1/assets/upload-url`, `/assets/upload`, `/assets/multipart/*` | Signed token + multipart |
| Creator registry | `asset_folders`, `asset_files`, `/api/v1/files` | Folders, search, visibility |
| Access layer | `asset_access_keys` (`acc_` + 20 hex), `asset_access_grants`, `/api/v1/access/assets/:id` | Publish validates every id |
| Guardrails | `engine/assets/assetGuardrails.ts`, WASM `image_dimensions`, `audio_duration_ms` | Refuse at import |
| CDN catalog | `catalog/v1/materials`, `catalog/v1/skyboxes` | CC0, streamed |
| Studio library | `components/studio/assets/*` | Folders, upload, visibility |
| Toolbox | `toolbox_items` | Prefab JSON, not real assets |

The gaps against Roblox were: model objects had no access id, textures were
resolved by ad-hoc code, Lua could not name an asset, the library was split
across panels, nothing was versioned, and there was no quota, marketplace or
upload-time scan.

## Principles

1. **One id per asset for life.** `acc_…` is the only reference. URLs are an
   output of resolution, never an input a creator types.
2. **Registry over storage.** R2 keeps immutable bytes; D1 owns meaning (name,
   owner, version, license, thumbnail). A new version never rewrites bytes.
3. **Validate at the gate, not at the player.** Publish and marketplace check
   every id; upload enforces quota and records a scan status.

## Status

| Milestone | State | Where |
| --- | --- | --- |
| M-A | Shipped 2026-12-16 | `engine/assets/assetResolver.ts`, `engine/scene/manifestAssetIds.ts`, `engine/runtime/luaAssetApi.ts`, `createModelObjectFromLibrary`, Insert button in `StudioAssetLibraryPanel` |
| M-B | Shipped 2026-12-17 | migration 0032 `asset_versions` + `asset_thumbnails`, `assetVersionDb.ts`, `appendAssetVersion` wired into both upload paths |
| M-C | Shipped 2026-12-17 | migration 0033 `creator_quotas`, `creatorQuotaDb.ts`, upload gate + `GET /api/v1/assets/quota`, `scan_status` at upload |
| M-D | Shipped 2026-12-17 | migration 0034 `marketplace_listings` + `marketplace_purchases`, `marketplaceDb.ts`, `/api/v1/marketplace` routes (list / create / buy / use / delist), `StudioMarketplacePanel` (tab `Market`) |
| M-E | Shipped 2026-12-17 | `POST /api/v1/files/:id/version` (same file id, new bytes + new version row) |
| M-F | Shipped 2026-12-17 | `crates/mochi-kernel/src/glb_inspect.rs` + WASM export `glb_inspect`, `inspectGlb` / `inspectGlbTypeScript` parity + benchmark |

## Resolution path

```
StudioObject.assetAccessId / textureAccessId / sound.soundId (acc_…)
            |
            v
  resolveAssetUrl(accId)  (engine/assets/assetResolver.ts, shared by Studio + Player)
            |
            v
  GET /api/v1/access/assets/:id  -> { url }   (owner | public | granted)
            |
            v
  https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/<hash>?token=...
```

The same resolver is used by the model loader, the texture set builder and the
audio bus, so a texture named in Lua and the same texture dropped from the
library produce identical bytes.

## Lua surface

```lua
local url = asset.url("acc_0123456789abcdef0123")   -- string | nil
local tex = asset.loadTexture("acc_...")             -- Texture-ish for parts
local mdl = asset.loadModel("acc_...")               -- spawns under a part
world.playSound(asset.url("acc_..."))                -- uploaded audio
```

`asset.*` resolves asynchronously; `asset.url` returns nil until the id has
resolved and logs a warning through the normal script log.

## Schema additions (migrations 0032-0034, applied to D1)

- `0032_asset_versions.sql`: `asset_versions(id, file_id, version, object_key, hash, size_bytes, created_at)`
  and `asset_files.current_version_id`. `asset_access_keys` keeps pointing at
  the file row, so the id stays stable while the file moves forward.
- `0033_asset_thumbnails.sql`: `asset_thumbnails(file_id, object_key, width, height, kind)`.
- `0034_creator_quotas.sql`: `creator_quotas(user_id, storage_bytes_limit, uploads_per_day, storage_bytes_used, uploads_today, day)`.

Later milestones add `marketplace_listings` and `marketplace_purchases`
(M-D) and `asset_pins` (M-E).

## Milestones

| Id | Delivers | Gate |
| --- | --- | --- |
| M-A | Resolver, model `assetAccessId`, Lua `asset.*`, import by id | Parity test: same id resolves identically in Studio and Player |
| M-B | Unified Asset Manager, auto preview, registry dedupe, versions table | Dedupe test: same hash reuses the row |
| M-C | Quota, scan status at upload | Upload refused when over quota, with the number |
| M-D | Marketplace with license, price in coins, wallet ledger, review | Purchase grants read; publish still validates |
| M-E | Update file to a new version under the same id; pin per object | Old object keeps working after an update |
| M-F | WASM `glb_inspect`, `image_thumb`; KTX2 dimensions | Parity + benchmark in `KERNEL_AUDIT.md` |

## Non-goals for this round

Real-money payout, video assets, ML moderation. The schema leaves room; the
code does not promise them.
