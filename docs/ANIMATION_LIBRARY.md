# Mochi R6 animation library

Six basic clips authored for the shared R6 bone contract: **idle, walk, run,
jump, sit, crawl**. Each clip is exported twice, as a mesh-free GLB and as a
`MochiAnimationClip` JSON, so the same motion works in Blender, glTF consumers
and the Mochi runtime.

## Bone contract

`root`, `torso`, `head`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`.

Any model with those node/bone names can play the clips. Rotations are radians
in engine axes `(x right, y up, z front)`; positions are metres on the same
axes. The Blender generator converts them to bone-local quaternions and to
Blender's Z-up space (`animation_specs.py` is the single source of truth).

## Files

- `scripts/blender/animation_specs.py` — pose/frame data for all six clips.
- `scripts/blender/build_animations.py` — headless generator.
- `mochi/public/animations/anim_<id>.glb` — armature + one action, no meshes.
- `mochi/public/animations/anim_<id>.json` — one clip each.
- `mochi/public/animations/mochi-animations.json` — all clips in one map.

Generate with:

```
blender --background --factory-startup --python scripts/blender/build_animations.py -- OUT_DIR
```

The JSON assets are minified to one line each to satisfy the repository's
300-line ceiling. `mochi/tests/animation_library.test.ts` validates every clip
with `validateClip` and checks that the GLBs contain one action and no meshes.

## Studio usage

The Studio animation editor has an **Import R6 library** row: pick a character
rig (an `agent` object) and import. `engine/animation/r6Library.ts` fetches the
JSON library, validates every clip and re-targets them to the rig's real group
names (`<objectId>/avatar_left_arm`, `avatar_torso`, ...), then loads all six
clips through `replaceClips`. Press Play in the animation editor to preview.
The GLB body itself is not yet the Studio rig — the clips drive the existing
procedural six-part rig.

`toAvatarEmoteClip()` remaps the same clips to `avatar/<part>` targets for the
player emote system (`sampleCustomEmotePose`).

Import a clip GLB, then assign its action to your armature. Blender 5.x uses
slotted actions: set both `animation_data.action` and
`animation_data.action_slot = action.slots[0]` or the pose will stay neutral.
The six clips were also appended to the open `MochiR6Rig` as muted NLA tracks;
unmute a track (or set the active action) to switch motion.

## Runtime usage

The JSON clips target bone names. Play them through
`AnimationStateMachineRuntime` / `AnimationPlayer` with a resolver that maps
those names to the model's bones (`createMeshResolver` supports
`objectId/boneName`). The shipped procedural avatar still uses
`stepWalkCycle`. Equipped emote styles from the registry now choose the motion:
`wave`, `dance`, `cheer`, `spin` use the procedural emote player, while `idle`,
`walk`, `run`, `jump`, `sit`, `crawl` load this library through
`loadR6Library()` and retarget it with `toAvatarEmoteClip()` onto
`avatar/<part>` bones. `buildPlayerEmotes()` produces the wheel entries and
`stepPlayerFrame()` calls `stepEmoteAnimation()` with the active clip until its
duration elapses, then returns to the walk cycle.

Still outstanding: serialized Studio clips (`mochi-emote-v1`) have no publish
route or registry storage yet, and GLB-backed emote assets do not drive clips.
Both need a real storage path before they can appear in the wheel.

## Emote packs

Creators group up to eight of their own published emotes in the Studio
animation editor. `EmotePackPublisher.tsx` loads the real registry-backed list
from `GET /api/v1/avatars/emote-packs/available-emotes` and publishes through
`POST /api/v1/avatars/emote-packs` (migration `0048`). Publishing creates one
`emote_pack` shop item; the shop shows it under the Emote packs category. One
purchase grants the whole group: `PUT /api/v1/avatars/me` refuses an unowned
pack, and the appearance manifest returns the union of pack and individually
equipped emote ids. The publisher shows an honest empty state when the creator
has not published any emotes yet.

The wheel reads the server-authoritative appearance manifest
(`resolveAppearance`), whose `emoteIds` already contain the union of pack and
individually equipped emotes. `avatarAssetsApi.resolveAssets()` supplies the
real descriptors (including `displayName` as `name`), so owned pack emotes show
in the wheel with their real names and play on the live avatar. No sample emotes
are invented; without owned emotes the wheel falls back to the four starters.
