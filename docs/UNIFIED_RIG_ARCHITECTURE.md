# Unified rig and animation architecture

Decision (2026-12-18): **one canonical skeleton, one clip format, one adapter**.
The product should not keep separate rig/animation languages for Studio, the
player avatar and imported assets.

## The decision

| Question | Choice | Why |
| --- | --- | --- |
| Skeleton | 7 canonical bones: `root/torso/head/leftArm/rightArm/leftLeg/rightLeg` | Already the shape of our procedural rig, the GLB body and the animation library; R6-compatible enough to import familiar motion, original in geometry and proportions |
| Authored mesh | GLB is the first-party source; procedural boxes stay as fallback | Real bones, skinned meshes and baked clothing UVs; works offline with no model download when needed |
| Clip format | `MochiAnimationClip` JSON is canonical; mesh-free GLB is the interchange copy | JSON is validated, WASM-sampled and understood by the state machine; GLB is the format Blender and other DCC tools speak |
| Targets | Library clips always use canonical bone names; `rigContract.ts` translates per surface | Removes the three naming dialects (`leftArm`, `avatar_left_arm`, `<objectId>/avatar_left_arm`) |
| Authoring | Studio: import/bind GLB → capture keyframes → graph/state machine → publish clip asset | This is the part that beats Roblox Studio's separate rig/animation asset flow |

The old options were rejected because:
- **Procedural-only** cannot express new body shapes or skinned clothing and
  forces animation logic into TypeScript.
- **GLB-only** makes every avatar depend on a network asset and loses the
  tested, zero-download fallback used by low-end clients.
- **Emote-only targets** (`avatar/<part>`) only work for the player avatar, not
  for Studio scene objects or glTF consumers.

## Contract and adapter

`mochi/src/engine/avatar/rigContract.ts` owns:
- `RIG_BONES`, the only bone names a library clip may use.
- `canonicalBone(target)`, which accepts all current target spellings.
- `targetForBone(surface, bone, objectId?)` for `glb`, `player` and `studio`.
- `remapClipToSurface(clip, surface, objectId?)` with no keyframe rewriting.

`engine/animation/r6Library.ts` loads and validates the shipped JSON library,
then delegates mapping to the contract. `mochi/tests/rig_contract.test.ts` and
`mochi/tests/animation_library.test.ts` guard the round-trip.

## Current state

- Six clips (idle/walk/run/jump/sit/crawl) exist as GLB + JSON in
  `mochi/public/animations/`; validated by `animation_library.test.ts`.
- Studio's animation editor can import the library onto an agent rig
  (see `docs/ANIMATION_LIBRARY.md`).
- `mochi_r6_v1.glb` has the canonical bones, idle/walk actions and baked
  clothing UVs, but is not yet the mesh used by Studio or the player.

## Body parts (implemented 2026-12-18)

- Migration `0041_body_part_assets.sql` adds a `part_ids` JSON map to
  `user_avatars`, so the six parts (`head/torso/leftArm/rightArm/leftLeg/rightLeg`)
  can be equipped independently.
- `POST /api/v1/avatars/body-part?part=...&name=...&price=...` takes a single-mesh
  GLB (≤4 MB, ≤2500 triangles), validates the header, stores it through the
  immutable `asset_files → asset_versions → acc_` chain, registers a `bodyPart`
  asset in `avatar_assets` and grants the creator ownership.
- `PUT /avatars/me` accepts `partIds` and validates each id against the registry
  slot plus shop ownership.
- `engine/avatar/bodyPartRenderer.ts` hides only the replaced procedural mesh
  and mounts the GLB inside the same part group, so clothing shells, animation
  pivots and the other five parts are untouched.
- Avatar editor has six per-part selectors; Outfit Studio has a GLB upload form.

## Remaining slices (in order)

1. **GLB body in Studio** — add a rig object that loads `mochi_r6_v1.glb`,
   auto-detects canonical bones, and shows a binding report (missing/extra
   bones). Clips already target its bone names through `targetForBone('glb')`.
2. **Publish animation assets** — cloud endpoint + registry for creator clips
   (same `assetId → acc_ → version` chain as wearables), so a Studio clip can
   be shared, versioned and equipped as an emote or state-machine state.
3. **Runtime adoption** — make the player avatar load the canonical GLB with a
   procedural fallback, and replace `stepWalkCycle` with the shipped walk clip
   through `AnimationStateMachineRuntime`.
4. **Retire duplicate path logic** — move `avatarEmotes` target handling and
   Studio's ad-hoc remaps onto the contract; keep thin compatibility shims.

## Non-goals for this phase

No full weight-painting UI, no IK/FK switching, no retargeting between
different bone counts. Those can build on the contract later without changing
the clip format.
