# Avatar asset system — design proposal

Status: **P0–P2 + editor/delisted UX implemented** (2026-12-17). Migrations
0038/0039, batch resolve and appearance endpoints, registry-backed validation,
the client resolver, the shared renderer, editor preview of GLB layers and a
removable chip for delisted selections now exist. The service-worker cache item
in P3 is deliberately **not** implemented: `public/sw.js` has a tested
invariant that API traffic is never cached, and changing it would weaken that
check. A future decision must either introduce a narrow, tested exception or
drop that item from the roadmap.

Scope: a character system that (a) renders the same appearance in every published
map, playtest and Studio preview, (b) resolves creator-uploaded wearable assets
by stable id, and (c) lets a player actually equip what they own. Both id
systems are in scope: the wearable **asset id** and the existing **access id**
(`acc_…`) gate that protects the bytes behind it.

## 1. Goals and non-goals

Goals:

- One resolver, zero per-map avatar code. A map never carries avatar assets.
- Appearance is server-authoritative: owned, licensed, readable content only.
- Any creator-published accessory renders, not just a hardcoded style list.
- Equipping works end to end: upload -> audit -> catalog -> purchase -> equip ->
  render for the owner and for every other player in the room.
- Visual appearance never changes the physics collider or movement code.

Non-goals for this phase: skeletal animation / R15-style joint rigs, paid
payouts, cross-platform avatar trading, remapping legacy `rbxassetid` values.

## 2. Current state audit (measured, 2026-12-17)

| Surface | File | Gap |
| --- | --- | --- |
| Catalog | `mochi-cloud/src/models/avatarCatalog.ts` | 28 hardcoded `AVATAR_CATALOG` items; `/api/v1/avatars/catalog` serves them as code, not data |
| Resolution | `mochi/src/api/avatars.ts` | `resolveAvatarAccessories()` only finds ids in that list; `ugc_*` ids resolve to nothing |
| Rendering | `mochi/src/engine/avatar/avatarAccessories.ts` | primitives from `style` + `color` only; `asset_key` / GLB never loaded |
| Rig | `mochi/src/engine/avatar/avatarBuilder.ts` | correct 6-part R6-like rig, shoulder/hip pivots, `stepAnimation` on group rotations. No attachment frames, no layers |
| Runtime | `mochi/src/engine/avatar/playerAvatar.ts`, `usePlayerViewportSession.ts` | `bindPlayerAvatar()` binds a Zustand store per viewport session; the store's `buildConfig()` is the only source of appearance |
| Playtest | `mochi/src/engine/runtime/playtestPlayer.ts` | calls `buildHumanoidAvatar()` with no config |
| Peers | `mochi/src/engine/peerAvatar.ts`, `multiplayerManager.ts` | hardcoded cylinder + sphere, ignores the remote player's appearance |
| Studio | `mochi/src/engine/studio/rigMeshBuilder.ts`, `rigTypes.ts` | pose presets and proportions exist, but no asset-backed cosmetics |
| Validation | `mochi-cloud/src/routes/avatars.ts` | `PUT /avatars/me` accepts curated catalog ids unconditionally, otherwise checks `shop_items` + `isItemOwned`; never checks file access |
| IDs | `mochi-cloud/migrations/0014…`, `0016…`, `0032…`, `0034…` | `asset_files` -> `asset_versions` (immutable, `hash`, `object_key`) -> `asset_access_keys` (`acc_`); `marketplace_listings` has status/license. This good foundation is **not connected to wearables** |

Already strong and should be reused, not reinvented: `assetResolver.ts`
(central `acc_` -> URL resolver with memoisation and negative TTL),
`resolveAccessKey()` / `evaluateFileAccess()` (owner | public | granted),
`resolveAccessAssetUrl()` (gated host), `ugcMeshAudit.ts` (WASM + TS fallback,
2500 triangles, per-slot bounds), `modelLoader.ts`, `asset_versions` hashes.

## 3. Why this beats Roblox R6

| Roblox R6 | Mochi design |
| --- | --- |
| Numeric global asset id, no versioning, deletion breaks places | Opaque id backed by immutable `asset_versions` rows with `hash`; a replacement publishes a new version under the same id |
| `rbxassetid://` resolves bytes, but access control is platform-wide | Every wearable points at an `acc_` access id, so read permission is evaluated per viewer via existing grants / marketplace purchases |
| 6 rigid parts + Motor6D, accessories are rigid attachments | 6 core parts kept for compatibility, plus named attachment frames and ordered render layers |
| Appearance is platform-global and per-place code re-loads it | One appearance manifest + one client resolver shared by every surface |
| Custom rigs diverge from `Humanoid` / `HumanoidRootPart` | Visual rig is fully decoupled from `RigidBody` / `CharacterPhysicsController`; cosmetic changes are transform-only |

## 4. Id model

Three ids, one chain, no new namespace:

```
asset_id (shop_items.id, e.g. hat_ / ugc_hat_…)
  -> avatar_assets.access_id  = acc_[0-9a-f]{20}  (asset_access_keys)
  -> asset_access_keys.file_id = asset_files.id
  -> asset_files.current_version_id -> asset_versions (hash, object_key)
```

- `asset_id` is the **wearable asset id**: what the shop sells, the inventory
  owns and `user_avatars.*_id` stores. Stable forever, slot-typed by validation.
- `access_id` is the existing opaque handle to bytes. It is the only thing a
  runtime reference may contain; no URLs in scripts, scenes or avatar rows.
- `version hash` is the cache key. Resolutions cache on `assetId@hash`, so a
  new upload invalidates rendering without changing any id.
- Curated catalog items (the 28 `AVATAR_CATALOG` entries) become registry rows
  with `render.type = 'primitive'` and no `access_id`. UGC rows use
  `render.type = 'glb'` and must have one.
- No `as_<ULID>` namespace: the repo already has an access-id + version + hash
  system, and a second id system would split ownership and grants in two.

## 5. Schema and migration order

Migrations are numbered from the current head (`0037_remove_seeded_shop_catalog.sql`;
`0036_datastores.sql` belongs to another workstream). **Re-check the head before
implementing** — agents work in parallel.

1. `0038_avatar_asset_registry.sql` — `avatar_assets`:
   `asset_id TEXT PRIMARY KEY` (no FK to `shop_items`: curated primitives have
   no shop row), `access_id TEXT` nullable FK
   `asset_access_keys`, `slot TEXT NOT NULL`, `kind TEXT NOT NULL`,
   `display_name TEXT`, `render_type TEXT CHECK ('primitive','glb')`, `primitive_style TEXT`,
   `color TEXT`, `bounds_json TEXT`, `audit_json TEXT`, `status TEXT CHECK
   ('active','delisted','blocked') DEFAULT 'active'`, `created_at`, `updated_at`.
   Indexes on `(slot, status)` and `access_id`. Backfill the 28 curated items
   from `AVATAR_CATALOG` as immutable `primitive` rows (a data migration, not a
   code dependency).
2. `0039_avatar_appearance.sql` — `ALTER TABLE user_avatars ADD COLUMN rig_id
   TEXT NOT NULL DEFAULT 'r6'` and `appearance_version INTEGER NOT NULL DEFAULT
   1`; index on `user_avatars(user_id, appearance_version)` if not covered.
   No column removal: existing `hat_id`, `shirt_id` … remain the source of truth.
3. `0040_wearable_access_grants.sql` (only if needed) — a purchase-derived
   standing grant from the wearable seller to the buyer, reusing
   `asset_access_grants` semantics rather than a new grant table. Prefer adding
   a `ref_id` to the existing grant path.

Constraint: no copyleft dependency, no new runtime package. `npm run notices`
is unchanged because the dependency graph is unchanged.

## 6. API contracts

`GET /api/v1/avatars/assets/resolve?ids=a,b,c` (optional auth, max 32 ids)

```json
{
  "descriptors": [
    {
      "assetId": "ugc_hat_1a2b3c",
      "accessId": "acc_0123456789abcdef0123",
      "slot": "hat",
      "kind": "hat",
      "versionHash": "sha256:…",
      "status": "active",
      "render": { "type": "glb", "url": "https://access-assets.tonnam.online/api/v1/assets/file/…", "bounds": [1.6,1.6,1.6] },
      "reason": null
    }
  ]
}
```

- Calls `resolveAccessKey()` for each `glb` descriptor with the viewer context;
  refused ids return `status: "blocked"` and `reason: pending|blocked|forbidden|not_found|delisted` with `render: null`.
- `primitive` descriptors carry `{ "type": "primitive", "style": "crown", "color": "#fbbf24" }` and no URL.
- `Cache-Control: public, max-age=300` for active descriptors; no-store for any
  response containing a viewer-specific URL.
- Existing `GET /api/v1/access/assets/:accessId` stays the single URL-issuing
  gate; the batch endpoint composes it, never bypasses it.

`GET /api/v1/avatars/:userId/appearance` (public, cached by version)

```json
{
  "userId": "usr_…",
  "rigId": "r6",
  "appearanceVersion": 7,
  "colors": { "headColor": "#fcd34d", "torsoColor": "#0284c7", "leftArmColor": "…", "rightArmColor": "…", "leftLegColor": "…", "rightLegColor": "…" },
  "layers": { "hat": "ugc_hat_1a2b3c", "shirt": null, "hair": null, "face": null, "back": null, "pants": null },
  "emoteIds": ["emote_wave"]
}
```

The server drops any layer whose asset is delisted, the owner no longer owns a
paid item, or the requester fails `canRead` on the backing file. It never
returns a URL.

`PUT /api/v1/avatars/me` — same shape as today, but validation becomes:
`avatar_assets` row exists with matching `slot` and `status='active'` -> if
`price > 0`, `inventory` must contain it -> if `access_id` is set,
`resolveAccessKey()` must succeed for the authenticated user. Replaces the
`isValidAccessoryId()` shortcut. On success increments `appearance_version`.

`GET /api/v1/avatars/catalog` stays for compatibility but is a view over
`avatar_assets` (`status='active'`), so the editor, shop and runtime read the
same data. A pre-migration database falls back to `AVATAR_CATALOG`; creator
assets never take that fallback and must be registered before they can be
equipped. `POST /api/v1/shop/items` and `POST /api/v1/avatars/ugc` insert the
registry row alongside `shop_items`.

## 7. End-to-end flows

Equip: upload (`.glb`) -> `asset_files` + `asset_versions` + `asset_access_keys`
-> `auditAccessoryMesh` (WASM kernel, TS fallback) -> `POST /avatars/ugc`
registers `avatar_assets` + `shop_items` -> purchase adds `inventory` and a
standing read grant -> `PUT /avatars/me` validates and bumps
`appearance_version` -> appearance manifest -> resolver -> attachment frame.

Render: `appearanceResolver.resolveAppearance(userId)` returns the manifest,
extracts the distinct asset ids, batch-resolves descriptors (deduped, cached),
then `applyAppearance(avatar, descriptors)` attaches each layer. Every surface
calls the same two functions; no map-specific branch.

## 8. Client architecture and per-surface wiring

New modules under `mochi/src/engine/avatar/`:

- `appearanceResolver.ts` — batch dedupe, cache keyed `assetId@versionHash`,
  negative TTL matching `assetResolver.ts`, `clearAppearanceCache()` on sign-out.
- `attachmentFrames.ts` — slot -> `THREE.Group` frame, defined once from the
  6-part rig (hat/hair/face -> head, shirt/back -> torso, pants -> both legs).
- `assetRenderer.ts` — `primitive` via existing `createAccessoryGroup`, `glb`
  via `modelLoader.ts` + `ugcMeshAudit.ts` bounds check before attach.

| Surface | Change |
| --- | --- |
| `playerAvatar.ts` | `bindPlayerAvatar()` resolves the local appearance manifest, subscribes to `appearance_version` changes, calls `applyAppearance` |
| `AvatarPreviewCanvas.tsx` | preview uses the same resolver for live try-on |
| `playtestPlayer.ts` | accepts an appearance config instead of `buildHumanoidAvatar()` defaults |
| `peerAvatar.ts` / `multiplayerManager.ts` | `createPeerAvatar(userId, appearance)` builds the 6-part rig, resolves by user id |
| `studio/rigMeshBuilder.ts` | dummy rigs take descriptors through the same renderer |
| `GameRuntime` / teleport | nothing: resolver cache survives map switches, cleared only on sign-out |

`resolveGameThumbnail`, physics and camera code are untouched.

## 9. Rig design

Keep the existing 6 groups, dimensions and shoulder/hip pivots in
`avatarBuilder.ts` (they are covered by `avatar_engine.test.ts` and
`character_controls_parity.test.ts`). Add one `THREE.Group` attachment frame per
slot with a normalised CFrame, so an accessory is positioned relative to its
body part and survives `headScale` / `armLength` proportions from `rigTypes.ts`.
Layers render in a fixed order (base body -> pants -> shirt -> back -> face ->
hair -> hat). `setAccessories` becomes `applyAppearance` accepting descriptors,
keyed by `assetId@versionHash` so unchanged layers are not rebuilt.

Transform-only rule (AGENTS.md §6): cosmetic updates never touch
`rebuildRevision`, gizmos, `RigidBody`, `CharacterPhysicsController` or
`FollowCamera`.

## 10. Failure matrix

| Condition | Behaviour |
| --- | --- |
| `delisted` / `blocked` asset | neutral empty slot, layer omitted from manifest, inventory and coin ledger kept |
| `pending` / `blocked` / `forbidden` access id | descriptor `render: null` with reason; no URL leaks |
| version hash changed | cache miss, reload at the same id, no avatar row rewrite |
| network failure / 404 | neutral slot, negative TTL, map keeps running |
| mesh exceeds bounds/triangle budget | rejected at upload, never reaches runtime |
| unknown legacy id | ignored via `resolveAvatarAccessories` fallback during migration |

## 11. Security and abuse

Server-side ownership + `canRead` on every equip and every manifest; URLs only
on the gated `access-assets` host, never stored in scripts or avatar rows;
upload-time audit from `ugcMeshAudit.ts` plus a client-side bounds check before
attach; delisting revokes rendering but preserves ledgers; `inventory` and
`coin_ledger` remain immutable audit records.

## 12. Test plan and definition of done

- Migration harness `mochi-cloud/tests/sqliteD1Harness.ts` runs every new
  migration; tests for backfilled curated rows, delisted fallbacks, rejected
  equips without ownership or grant.
- Unit tests for `appearanceResolver` (batch dedupe, cache key, negative TTL),
  `attachmentFrames` (pivots under scaled proportions), `assetRenderer`
  (primitive and glb paths, oversized mesh rejection).
- Parity test: same manifest renders identical group hierarchy in
  `AvatarPreviewCanvas`, `playtestPlayer`, peer avatar and Studio dummy.
- Existing suites that must stay green: `avatar_engine.test.ts`,
  `avatar_editor.test.tsx`, `m31_ugc_avatar_rig.test.ts`,
  `character_controls_parity.test.ts`.
- `npm run verify:standards`, `tsc -b --noEmit` in both workspaces,
  `npm test` before hand-off. New files obey the 300-line ceiling; new copy goes
  into an i18n domain file in all five locales.

## 13. Phased implementation

- P0 (this document): spec, schema, API contracts, migration order.
- P1: migrations 0038/0039, batch resolve + appearance endpoints, equip
  validation, `appearanceResolver.ts`, registry-backed catalog.
- P2: attachment frames, `assetRenderer` with GLB path, wire all six surfaces
  including peer avatars and playtest.
- P3 (partly done): the editor reads the registry-backed catalog through
  `useAvatarStore.load()`, `AvatarPreviewCanvas` now applies GLB descriptors for
  the signed-in user, and `AvatarCatalogPicker` shows a removable chip for an
  equipped id that is no longer in the catalog. Still open: cached manifests if
  the "API traffic is never cached" invariant is revisited, benchmarks logged
  in `docs/KERNEL_AUDIT.md` if the kernel is used.

## 14. Open decisions

1. **Decided:** a purchase creates an explicit `asset_access_grants` row
   (`label = wearable:<assetId>`, permission `read`, grantee = buyer) via
   `grantWearableReadAfterPurchase()`. Ownership alone does not imply read
   access; the standing grant is auditable and revocable.
2. **Decided:** `appearance_version` lives on `user_avatars` and is bumped by
   `updateAvatar()`. Client-side `invalidateAppearance(userId)` /
   `invalidateAsset(assetId)` provide push-style freshness on save and publish;
   the 30 s manifest TTL is the fallback for other viewers.
3. Still open: layered clothing on an R6 silhouette — allow multiple
   descriptors per slot, or keep exactly one layer per slot?

Deployment note: migrations 0038/0039 are written and tested on the real SQLite
harness but have **not** been applied to the hosted D1 database. After
migrations 0035–0039 were applied remotely to `mochi-db` on the alphaBot
account and the Worker plus both front-end Workers were deployed. The
`mochi/src/api/shopSeeds.ts` filter is retained as defense in depth against a
stale cache or older deployment showing the legacy seeded shop rows (seed
creator + seed timestamps, non-theme slots).

## 15. Painted clothing (2026-12-18)

Creator-painted shirts and pants, the `/avatar/outfits` upload page and the
headless Blender body are documented in [docs/OUTFIT_STUDIO.md](OUTFIT_STUDIO.md).
