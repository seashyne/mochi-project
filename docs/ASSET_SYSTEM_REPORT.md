# Asset System Report: M-A to M-F, Shipped 2026-12-17

What shipped, where it lives, what was verified, and what was deployed.

## Summary

The asset system now has one stable `acc_…` id per asset across Studio properties,
Lua, publish manifests and the Player runtime, plus versions, quotas, upload-time
scan status, a creator marketplace with coins, and a kernel-first GLB inspector.

Six milestones landed in two days on top of the existing registry:

| Id | Delivered | Primary files |
| --- | --- | --- |
| M-A | Shared access-id resolver, model `assetAccessId`, manifest pre-resolve, Lua `asset.*`, insert-from-library | `engine/assets/assetResolver.ts`, `engine/scene/manifestAssetIds.ts`, `engine/runtime/luaAssetApi.ts`, `engine/studio/modelObject.ts` |
| M-B | Immutable asset versions under a stable file id, auto-append on upload, `scan_status` | `crates/../migrations/0032_asset_versions.sql`, `src/services/assetVersionDb.ts` |
| M-C | Creator storage + daily upload quotas, gate on both upload entry points, `/assets/quota`, scan status at upload | `migrations/0033_creator_quotas.sql`, `src/services/creatorQuotaDb.ts` |
| M-D | Creator marketplace: listings, licenses, coin price, buy = debit + read grant, use counter, delist; Studio `Market` tab | `migrations/0034_marketplace.sql`, `src/routes/marketplace.ts`, `src/services/marketplaceDb.ts`, `StudioMarketplacePanel.tsx` |
| M-E | Replace bytes under the same file id (`POST /files/:id/version`) | `src/routes/files.ts`, `src/services/fileDbScan.ts` |
| M-F | Rust/WASM `glb_inspect` (`crates/mochi-kernel/src/glb_inspect.rs`), TS parity + benchmark, wired into `validateModel` | `mochi-physics-wasm/src/lib.rs`, `engine/assets/assetInspectors.ts`, `engine/assets/assetGuardrails.ts` |

## Architecture decisions

- **One id for life.** `acc_…` is the only creator-facing reference. URLs are
  outputs of resolution (`resolveAssetUrl`), never inputs. Studio, Lua, the
  model loader, texture builder and audio bus share one cache and one refusal
  policy.
- **Registry over storage.** R2 keeps content-addressed immutable bytes under
  `assets/sha256/<hash>`; D1 owns meaning (name, owner, version, license,
  thumbnail, quota, scan verdict). A replacement never rewrites old bytes.
- **Validate at the gate.** Publish already validates every access id; upload
  now enforces quota and records `scan_status`; free marketplace listings go
  live only when the file scanned clean, paid ones wait for moderation.
- **Sync loader, async pre-resolve.** `loadWorldFromManifest` stays synchronous;
  `resolveManifestAssetIds` resolves ids into a shared table first
  (`manifestAssetIds.ts`), so chunked and inline paths both work.
- **No new WASM bloat.** `glb_inspect` is a manual token scan with fixed-size
  locals, no `serde`/`HashMap`/`format!`. Binary is 101,758 bytes (budget
  102,400) with 45 verified exports.

## Test and gate results (2026-12-17)

| Check | Result |
| --- | --- |
| `npx tsc -b --noEmit` (mochi) | pass |
| `npx tsc --noEmit` (mochi-cloud) | pass |
| `npm test` mochi (no `--maxWorkers`) | 268 files, 2401 tests pass, 12.88 s |
| `npm test` mochi-cloud (no `--maxWorkers`) | 82 files, 751 tests pass, 3.20 s |
| `cargo test -p mochi-kernel --features parallel` | 8 pass, 0 fail |
| `npm run build:wasm` | 101,758 bytes, 45 exports |
| `npm run lint:lines` | pass (1491 files) |
| `npm run verify:standards` | pass (lines, notices, decoupling, asset hosts) |
| `npm run verify:rust-licenses` | pass (zero GPL/LGPL/AGPL) |
| `npm run benchmark:kernel` (`glb_inspect`) | 0.11 ms vs 0.14 ms TS, 1.2x faster |

New tests added: `m_a_asset_id` (8), `m_b_asset_version_quota` (6, cloud),
`m_d_marketplace` (5, cloud), `m_d_marketplace_panel` (5), `m_e_file_version`
(4, cloud), `m_f_glb_inspect` (7).

## Parallelism note (`--maxWorkers=4` removed)

`--maxWorkers=4` had no documented reason: it was added in commit `0be4693`
(Studio shell refactor) with no mention in the commit message, no vitest
config, no CI workflow and no doc. Tests are per-file forked and isolated;
fixed ports appear only as fixture strings.

Measured on this 16-core machine (9 GB free RAM), full suite:

| Suite | With `--maxWorkers=4` | Default | Speed-up |
| --- | --- | --- | --- |
| mochi | 22.56 s | 12.88 s | 1.75x |
| mochi-cloud | 6.89 s | 3.20 s | 2.15x |

Both scripts are now plain `vitest run`; peak RSS measured ~584 MB / ~364 MB.

## Deployed to production (tonnam.online, account alphaBot)

- D1 `mochi-db` (`7b3b6177-…`): migrations 0032, 0033, 0034 applied remotely.
- `mochi-cloud-api` deployed; smoke checks: `/api/v1/health` 200,
  `/api/v1/marketplace` 200 (`{"success":true,"items":[]}`), `/assets/quota`
  401 without auth (expected).
- `mochi-web` deployed to `tonnam.online` + `www.tonnam.online`.
- `mochi-studio` deployed to `studio.tonnam.online`.
- R2 catalog still served: `assets.tonnam.online/catalog/v1/materials/index.json` 200.

## Known limits / follow-ups

- **Thumbnails**: `asset_thumbnails` table exists but no generator is wired yet
  (thumbnail generation was M-F's `image_thumb`, deferred; preview shows via the
  existing image bytes for images).
- **`gltf` (JSON) + KTX2**: guardrail holes listed in `docs/ASSET_LIMITS.md`
  remain; `glb_inspect` only parses the binary GLB container.
- **Moderation**: upload sets `scan_status` from the known-safe content-type
  list; no ML scanner. Paid listings stay `pending` until an admin moves them.
- **Payout**: paid purchases debit the buyer and grant read; seller payout
  ledger is schema-ready (`marketplace_purchases.seller_id`) but no credit
  path is wired (non-goal for this round).
- **Native binaries**: the released desktop/mobile binaries still point at the
  old lenout hosts; rebuild before the next release.
- Working tree was not committed (other agents' Studio multi-select files are
  present in the same tree).
