# Model & asset upload limits

Authoritative limits for everything a creator can upload into Mochi. All
numbers below come from the server validators, not from design estimates.

## Avatar assets

| Asset | Format | Size limit | Geometry budget | Extra gates | Endpoint |
| --- | --- | --- | --- | --- | --- |
| Body part (head/torso/arms/legs) | raw GLB (`model/gltf-binary`) | **4 MiB** | **1–2,500 triangles** | per-part AABB limits (below); POSITION accessor `min`/`max` required | `POST /api/v1/avatars/body-part?part=...&name=...` |
| Clothing (shirt/pants) | raw PNG (`image/png`) | **2 MiB** | **1024 × 1024 px** | PNG signature + IHDR checked; one template per garment | `POST /api/v1/avatars/clothing?slot=...&name=...` |
| Accessory (hat/hair/face/back) | GLB | general upload limit below | **≤2,500 triangles** | slot extents (below), WASM audit client-side | `POST /api/v1/avatars/ugc` (metadata) + file upload |
| Animation clip | mesh-free GLB + JSON | GLB ~6–10 KB in practice | no mesh | one action per GLB; JSON validated by `validateClip` | shipped library + planned publish endpoint |
| Studio world asset | any | **32 MiB** direct; multipart 64 MiB chunks up to **900 GiB** | — | manifest 64 KB draft / 256 KB published | `/api/v1/files` |

### Body part AABB ceilings (metres)

| Part | x (width) | y (height) | z (depth) |
| --- | --- | --- | --- |
| head | 0.9 | 0.9 | 0.9 |
| torso | 1.4 | 0.9 | 1.6 |
| leftArm / rightArm | 0.7 | 0.7 | 1.4 |
| leftLeg / rightLeg | 0.75 | 0.75 | 1.5 |

These are the canonical R6 box sizes with roughly 1.6× tolerance. A part that
is bigger than its slot can clip through clothing shells or break the avatar
collider, so the server rejects it instead of silently scaling it.

### Accessory extents (metres)

| Slot | x | y | z |
| --- | --- | --- | --- |
| hat / hair | 1.6 | 1.6 | 1.6 |
| face | 1.2 | 1.0 | 1.0 |
| shirt | 2.2 | 2.2 | 1.8 |
| back | 2.4 | 2.4 | 2.2 |
| pants | 2.0 | 2.2 | 1.6 |

## What the upload pipeline guarantees

1. **Real bytes, not labels** — PNG signature/IHDR and GLB header/JSON chunk are
   parsed before storage; mislabelled or corrupt files are rejected.
2. **Geometry budget** — triangle counts come from accessor metadata, so an
   oversized mesh never reaches the asset host.
3. **Anatomical bounds** — part and accessory extents are checked per slot.
4. **Content-addressed storage** — bytes are stored under `assets/sha256/<hash>`
   and registered as `asset_files → asset_versions → acc_ access key`.
5. **Ownership and pricing** — the creator gets an inventory row; free assets
   are public, priced assets grant a standing read key on purchase.
6. **Reuse** — the same validator shape is used for body parts, clothing and
   accessories, so a creator learns one workflow.

## Compared with Roblox

Where Mochi is deliberately stronger:

- **Open interchange**: GLB and PNG, not a proprietary mesh format. Files can
  be authored in Blender or any glTF tool and re-used outside Mochi.
- **Independent parts**: head, torso, both arms and both legs are six separate
  versioned assets; Roblox's R6/R15 rigs expose fixed part shapes.
- **Real skinned bodies**: the canonical GLB rig carries bones and a baked
  1024² clothing template; Roblox's avatar layering is decal/accessory based.
- **Transparent verification**: triangle and AABB limits are checked on the
  server from the file itself, with the same audit logic in the client WASM.
- **Versioned, access-controlled assets**: every upload is immutable and keyed,
  so an equipped part cannot silently change under a player.
- **Authoring inside Studio**: create a clip, bind it to a rig, preview it,
  then publish through the same asset chain.

Where Roblox is still ahead (honest answer to "สู้ roblox ได้ไหม"):

- ecosystem size, creator economy and content library;
- installed client base and social graph;
- breadth of platform features (cross-platform client, moderation at scale).

So: **better on the avatar/asset pipeline and authoring model, not yet on
scale**. This document describes the pipeline advantage, not a claim of overall
platform parity.

## Creator checklist

- GLB 2.0, one mesh, ≤2,500 triangles, POSITION `min`/`max` present.
- Body part inside the AABB row above; accessory inside its slot row.
- Clothing: 1024 × 1024 RGBA PNG, ≤2 MiB, guide lines on the overlay only.
- Name ≤64 characters; price 0 for a free asset.
- Migrations 0040 (texture render type) and 0041 (part ids) must be applied to
  the deployed D1 database before uploads work in production.
