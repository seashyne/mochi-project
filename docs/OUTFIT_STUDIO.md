# Outfit Studio — creator-painted clothing

Extends [AVATAR_ASSET_SYSTEM.md](AVATAR_ASSET_SYSTEM.md). Status: implemented
2026-12-18. The template, canvas size and layout are Mochi's own design; no
third-party clothing template or mesh is copied.

## Template

- `mochi/src/engine/avatar/clothingTemplate.ts` defines a 1024 x 1024 square
  canvas per garment, about 3x the pixel count of a legacy 585 x 559 template.
  Every face is drawn at its true aspect ratio, so artwork is never stretched.
- Shirts cover the torso and both arms; pants cover both legs. Regions are
  numbered and the editor draws the guide as an overlay, so guide lines are
  never uploaded. Transparent pixels reveal the body colour underneath.
- `clothingGuide.ts` accepts any square PNG up to 16 MB, resamples it to the
  template size and generates a blank template for external editors.

## Registry and upload

- Migration `0040_clothing_textures.sql` adds the `texture` render type to
  `avatar_assets`. Resolvers return `{ type: 'texture', url }` through the same
  immutable `acc_` access-id and version chain as GLB wearables.
- `POST /api/v1/avatars/clothing?slot=shirt|pants&name=...&price=...` takes raw
  PNG bytes, validates the PNG signature, IHDR and exact 1024 x 1024 size,
  stores the bytes content-addressed, creates a file/version/access key,
  registers the wearable and grants the creator ownership. Priced garments get
  a standing read grant on purchase; free garments are public.
- **Content scan (before storage):** `clothingImageScan.ts` decodes the real
  pixels (`pngChunks.ts` + `pngPixels.ts`, 8-bit non-interlaced). Image metadata
  passes the same edge filter as chat; data after IEND, unsupported PNG formats
  and a fully transparent canvas are refused with a stable `code`. Artwork that
  is overwhelmingly skin-toned is *held*: the asset is registered `delisted`,
  the file is marked `flagged`, and an audit record plus a moderation-queue row
  are written for a human reviewer. Bytes that already back a blocked asset are
  refused by hash. Scan metrics are stored in `avatar_assets.audit_json`.
  Outfit Studio shows the refusal in the creator's language and a "held for
  review" notice; only the creator can wear a held garment.
- **Deployment:** migration 0040 still has to be applied to the hosted D1
  database before uploads work in production.

## Runtime and page

- `clothingRenderer.ts` paints one texture onto inflated shells of the covered
  body boxes, so garments follow the existing pivots and proportions and never
  touch the collider, camera, `rebuildRevision` or physics code.
- `/avatar/outfits` is a sub-view of the avatar tab: numbered template, blank
  template download, drag-and-drop, live 3D try-on, one-click publish/wear.
  Shirt slots with no published items and the empty shop link straight to it.
- Five procedural starter patterns (solid, stripes, checker, gradient, colour
  block) can be painted onto the garment faces with editable base/accent
  colours; they are starting points, not seeded catalog rows.
- The shop's featured shelf is admin-curated (`0044_shop_featured.sql`) and
  stays empty with an honest hint until an administrator picks items.
- Full-body skin is a third studio slot: one 1024px texture covers all six R6
  parts on 2%-inflated shells under the shirt/pants shells. `skinTemplate.ts`
  owns the layout, `skinRenderer.ts` the layer, and migration `0045` the
  `skin_id` equipping field. The skin-tone content-scan heuristic is disabled
  for this slot only.
- Face/head decals are a fourth studio slot: the same canvas with only its six
  head rectangles painted, on a 4% shell above the skin and below accessories
  (`0046_head_decal.sql`, `headDecalId`).
- Copy lives in the `clothing` i18n domain for all five languages.

## Original Blender body

`scripts/blender/build_r6_body.py` builds an original bevelled six-part body
with Mochi's palette, a six-bone armature and idle/walk actions, then exports
`mochi_r6_v1.glb` plus idle/walk preview renders. The numbered clothing template
is baked into the meshes before bevelling (`scripts/blender/r6_template.py`,
mirroring the TypeScript layout), so creator-painted garments line up with the
exported body. It is a headless template for a future first-party body, not a
replacement for the currently shipped procedural rig. Run it with:

```
blender --background --factory-startup --python scripts/blender/build_r6_body.py -- OUT_DIR
```
