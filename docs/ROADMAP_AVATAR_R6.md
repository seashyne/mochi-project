# Avatar Roadmap: R6 + Skin System

Status: Phase 1 complete (backend, Admin Portal, player reports, image scan). Written 2026-12-18.

The avatar is an R6 rig (six rigid parts) with colour per part, a registry-backed
wearable system (primitive, GLB and painted-texture renders), per-part body
assets and appearance manifests. The goal is not feature parity with Roblox; it
is a focused, creator-friendly R6 look where a painted skin is cheap to make and
reads well on every device.

## Phase 1 - Trust and moderation (this change)

Owners and admins must be able to take an asset down without a deploy, and
published text must pass the edge filter.

- Admin API: list every wearable asset with its status, and move it between
  `active`, `delisted` and `blocked`, with an audit-log record for each change.
  - `active`: in the catalog, purchasable, equippable.
  - `delisted`: off sale. Hidden from the catalog, purchases refused, owners
    keep wearing what they already own.
  - `blocked`: moderation takedown. Hidden everywhere, nobody can wear it.
    A reason is required.
- Blocking and delisting propagate without touching avatars: descriptors and
  appearance manifests stop returning a render for the asset, so peers stop
  drawing it on the next resolve.
- Purchases refuse assets that are not `active` in the registry.
- Item names and descriptions pass the same edge filter as chat on every
  creator publish path (UGC accessory, clothing, body part, shop item).
- Admin Portal screen: an "Avatar Assets" tab (`AdminAvatarAssetsTab.tsx`)
  lists every registry row with status/slot/search filters, paginates, and
  exposes delist / block (with a required reason) / restore actions. Its client
  lives in `mochi/src/api/adminAssets.ts` so `api/admin.ts` stays under the line
  cap. Tests: `mochi/tests/admin_avatar_assets.test.tsx`.
- Tests: `mochi-cloud/tests/avatar_asset_moderation.test.ts` runs every
  migration on real SQLite and drives the HTTP routes end to end.
- Player-facing report button (delivered): `AssetReportDialog.tsx`, opened from
  `ShopItemCard`'s flag button, posts `{assetId, why, description}` to
  `POST /api/v1/avatar-assets/reports` (`routes/avatarAssetReports.ts` +
  `services/assetReportDb.ts`). Reports land in `player_reports` with
  `target_type='asset'` (category = `why`, asset id in `target_user_id`) and
  appear in the Admin Portal reports queue; the reporter cannot report their
  own asset, duplicates are refused (409), and there is a 10-per-day cap (429).
  Migration 0043 creates the `admin_audit_logs` table the existing report
  resolve + payout review code already wrote to. Tests:
  `mochi-cloud/tests/avatar_asset_reports.test.ts`,
  `mochi/tests/shop_asset_report.test.tsx`.

- Image-content scanning for painted clothing (delivered): the publish route
  decodes the real PNG before anything is stored. `services/pngChunks.ts` walks
  the chunk list (text chunks, bytes after IEND), `services/pngPixels.ts`
  inflates and unfilters 8-bit non-interlaced pixels, and
  `services/clothingImageScan.ts` judges them: metadata goes through the same
  edge filter as chat, trailing data / unsupported formats / a fully transparent
  canvas are refused, and overwhelmingly skin-toned artwork is *held*, not
  published — the asset is registered `delisted`, the file is marked `flagged`,
  and both an audit record and a moderation-queue row are written
  (`services/clothingScanDb.ts`). Re-uploading bytes that already back a blocked
  asset is refused by hash. Scan metrics live in `avatar_assets.audit_json`.
  Outfit Studio maps the stable refusal codes to the `clothing` i18n domain in
  all five languages and shows a "held for review" notice. Tests:
  `mochi-cloud/tests/clothing_image_scan.test.ts`, `clothing_upload.test.ts`,
  `mochi/tests/clothing_scan_copy.test.ts`.
  This is a deterministic pre-filter, not an ML classifier: it never calls a
  third party and no pixels leave our infrastructure. It stays in TypeScript
  because it runs once per publish (not in a frame loop) and the Rust toolchain
  is unavailable on the current machine, so a kernel port could not be built or
  benchmarked here; `docs/KERNEL_AUDIT.md` routing still applies if it is ever
  moved into `crates/mochi-kernel`.

Phase 1 is complete.

## Phase 2 - First real content (creator funnel delivered)

- Creator funnel: empty shirt slots in the avatar picker and the empty shop both
  link to the real Outfit Studio route (`openOutfitStudio` in
  `routes/outfitRouting.ts`); the picker only offers the CTA for shirts, since
  the studio paints shirts and pants, not hats.
- Starter templates (`engine/avatar/clothingStarters.ts`): five procedural
  patterns (solid, stripes, checker, gradient, colour block) painted inside the
  garment faces with editable base/accent colours. They are drawing starting
  points, never catalog rows.
- Featured shelf (`FeaturedShelf.tsx` + container): only items an administrator
  explicitly features via `POST /api/v1/admin/shop-items/:id/feature`
  (migration `0044_shop_featured.sql`, `GET /api/v1/shop/items?featured=1`).
  The shelf says plainly that nothing has been chosen and stays empty until
  then; curation controls are admin-only and audit-logged.
- Starter set: `scripts/publish-starter-outfits.mjs` paints three garments and
  POSTs them to the real `POST /api/v1/avatars/clothing` endpoint with a
  creator bearer token (`--dry-run` previews hashes). It never writes rows.
  Publishing it needs a real creator token, so that is an operational step,
  not something this change fakes.

Still to do in phase 2: run the starter-set script with a real creator token and
confirm the flagged/clean verdicts on the live catalog; add templates for more
slots as those slots gain editors.

## Phase 3 - Skin system depth

- Full-body skin (delivered): `skinTemplate.ts` lays every face of all six R6
  parts onto one 1024px canvas; `skinRenderer.ts` paints one texture on 2%
  inflated shells beneath the 6% shirt/pants shells, so transparent pixels keep
  the part colours and garments paint on top. The `skin` slot runs through the
  real clothing publish route, registry, appearance manifest, avatar picker,
  shop category and `PUT /api/v1/avatars/me` (`skin_id` in migration 0045).
  The garment nudity heuristic is deliberately disabled for this slot: a skin
  texture is *supposed* to be flesh-toned; metadata, trailing-data and empty
  artwork checks still apply. Tests: `avatar_skin.test.ts`, `skin_template.test.ts`.

- Face and head decals (delivered): `headDecalTemplate.ts` reuses the six head
  rectangles of the skin canvas on a 4% shell, between the 2% skin and
  accessories; `headDecalId` is migration `0046`, a real publish slot, a
  shop category, a studio tab and a manifest layer. The flesh-tone scan
  exemption covers this slot as well. Tests: `avatar_head_decal.test.ts`,
  `skin_template.test.ts`.

- Accessory attach points beyond the original six (delivered): `wrist` mounts
  one accessory instance on each arm and `waist` on the torso, using the
  existing primitive/GLB registry path and rig pivots. Migration `0047` adds
  the avatar fields; both are first-class slots in the manifest, picker,
  workbench and shop. Tests: `avatar_attach_points.test.ts`,
  `skin_template.test.ts`.

- Animation packs with pack-level ownership (delivered): `0048_emote_packs.sql`
  adds `emote_packs` and `user_avatars.emote_pack_id`. A creator groups up to 8
  of their own registered emotes through the Studio animation editor's
  publisher (`EmotePackPublisher.tsx` -> `POST /api/v1/avatars/emote-packs`);
  publishing also creates one `emote_pack` shop item. Owning that single item
  unlocks every emote in the group: `PUT /avatars/me` checks ownership, and the
  appearance manifest merges pack emotes with individually equipped ones.
  The six-clip R6 library ships as JSON + mesh-free GLB and can be imported
  onto an `agent` rig from the same panel. The player wheel reads the same
  manifest, resolves descriptors and plays the emote on the live avatar rig
  (procedural styles or retargeted R6 clips). Tests: `emote_packs.test.ts`,
  `emote_pack_publisher.test.tsx`, `animation_library.test.ts`,
  `player_emote_runtime.test.tsx`.

Phase 3 is complete; the remaining roadmap items are editor experience,
economy/discovery and scale.

## Phase 4 - Editor experience

- Pickers for every wearable slot and every body part, not only hat and shirt.
- Live try-on from the shop and the inventory, with unsaved-change guarding.

## Phase 5 - Economy and discovery

- Rarity, limited runs, and trading built on the existing `trade_offers` table.
- Creator analytics for wearables, and search that ranks real inventory.

## Phase 6 - Scale

- Draw-call and texture-memory budgets for crowds of custom avatars, LOD for
  GLB wearables, and a measured frame-time report in `docs/KERNEL_AUDIT.md`
  where kernel work is involved.
