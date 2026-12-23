# Kernel Audit: What Rust Actually Buys

`AGENTS.md` says CPU-bound work belongs in the wasm kernel. This file checks that
claim against measurement instead of intent: every kernel path is timed against the
TypeScript implementation it replaced, on the same data, in the same process.

Reproduce with `npm run benchmark:kernel` (2026-11-13).

## Measured

| Path | Kernel | TypeScript | Ratio | Called |
| --- | --- | --- | --- | --- |
| `test_aabb_aabb`, 1 call | 14.2 ns | 8.0 ns | **1.77x slower** | per broadphase pair, per step |
| `resolve_overlaps`, 64 bodies | 0.04 ms | 0.09 ms | 2.1x faster | per tick |
| `simplify_mesh`, 12k triangles | 0.49 ms | 2.40 ms | 4.94x faster | once per model load (zero-HashBrown FlatTripleMap; -5.7 KB WASM) |
| `rasterize_occluders`, 256 boxes | 0.96 ms | 1.04 ms | 1.08x faster | on camera move |
| `test_occlusion`, 36 boxes | 0.008 ms | 0.008 ms | level | every frame |
| `scan_json_array`, 400 objects | 0.03 ms | 0.05 ms | 1.8x faster | per network chunk |
| `bake_nav_grid`, 64x64 | 0.15 ms | 0.10 ms | **1.6x slower** | per world change |
| `bake_nav_grid`, 128x128 | 0.15 ms | 0.03 ms | **5.3x slower** | per world change |
| `bake_nav_grid`, 256x256 | 0.50 ms | 0.11 ms | **4.7x slower** | per world change |
| `bake_nav_grid`, 512x512 | 2.38 ms | 0.28 ms | **8.4x slower** | per world change |
| `bake_nav_grid`, 512x512, no boxes | 1.72 ms | 0.06 ms | clear + fill only | isolates the region pass |
| `decompose_navmesh`, 256x256 | 0.53 ms | 1.36 ms | 2.6x faster | per bake, once per world change |
| `orca_solve`, 32 bodies | 0.01 ms | 0.03 ms | 2.3x faster | per tick with 32 NPCs |
| `build_terrain_mesh` exposed, 64x64 | 1.46 ms | 5.30 ms | 3.6x faster | per sculpt stroke |
| `build_terrain_mesh` greedy, 64x64 | 0.34 ms | 1.51 ms | 4.4x faster | greedy 2D merge, cuts tris 50-99.9% |
| `build_terrain_colliders`, 64x64 | 0.03 ms | 0.24 ms | 8.9x faster | zero-HashMap two-pointer scanline |
| `bp_pairs + step`, 1000s + 30d | 0.02 ms | 0.08 ms | 3.7x faster | persistent static/dynamic spatial grid |
| `bp_raycast_batch`, 30 rays / 1030b | 0.02 ms | 0.29 ms | 19x faster | single-call probes & LoS with 3D DDA |
| `step_particles`, 2000 active | 0.01 ms | 0.02 ms | 2.1x faster | zero-copy SoA per frame |
| `bake_lightmap`, 64x64, 12 AO rays | 4.83 ms | 62.42 ms | 12.9x faster | author-time AO + sun shadow bake |
| `solve_velocity_contacts`, 64m x 4p | 0.01 ms | 0.02 ms | 2.9x faster | 4 velocity passes per substep |
| `filter_transform_deltas`, 256 objs | 0.02 ms | 0.03 ms | 1.4x faster | 10 Hz delta quantize & filter |
| `reconcile_movement_batch`, 128 steps | 0.004 ms | 0.007 ms | 1.8x faster | movement authority envelope |
| `cull_and_lod_batch`, 2000 objs + 6 planes | 0.012 ms | 0.027 ms | 2.37x faster | SoA frustum + distance LOD pass |
| `astar_find_path`, 256x256 maze | 6.98 ms | 13.65 ms | 1.95x faster | generation-stamped zero-GC A* |
| `sample_animation_batch`, 512 tracks x 8 keys | 0.017 ms | 0.027 ms | 1.56x faster | SoA cubic-bezier/linear/step batch |
| `generate_terrain_chunk`, 64x64 fBM | 0.318 ms | 0.423 ms | 1.33x faster | 8-biome chunk gen (+Rayon batch native) |
| `apply_terrain_brush`, 64x64 smooth r=14 | 0.176 ms | 0.181 ms | 1.03x faster | 8 brush tools (end-to-end w/ RLE) |
| `smooth_nav_path`, 96x96 maze (168 pts) | 0.047 ms | 0.144 ms | 3.08x faster | fused 4-sample LoS string-pull + collinear cleanup |
| `sampleClipTracks`, 64 bones x 2 ch | 0.011 ms | 0.034 ms | 3.00x faster | WeakMap-cached SoA batch (emotes + Studio timeline) |
| `solve_constraints`, 64 joints x 6 iters | 0.034 ms | 0.056 ms | 1.65x faster | multi-pass joints (>= 4 iters; 1-pass stays inline TS) |
| `surface_drag_bp`, 2000 parts x 200 moves | 1.25 ms | 11.51 ms | **9.21x faster** | Studio surface-snap drag collisions (>= 64 parts; reuses `bp_*`, +0 B WASM) |
| `csg_boolean_safe`, wall minus sphere | 0.34 ms (native) | 8.58 ms | **~25x faster** | Native Tauri `spawn_blocking` CSG Union/Subtract (Web falls back to TS; +0 B WASM) |
| `bp_raycast_batch` (cylinders), 40 rays / 400 cyls | 0.060 ms | 0.227 ms | **3.78x faster** | Exact circular/elliptical/rotated `SHAPE_CYLINDER` DDA raycast in Rust WASM |
| `auto_weld_bp`, 2000 parts x 200 drops | 4.57 ms | 16.18 ms | **3.54x faster** | Studio Join Surfaces auto-weld (>= 64 parts; reuses `bp_*`, +0 B WASM) |
| `obb_separation` (single pair), 2000 calls | 3.14 ms | 2.40 ms | **1.31x slower** | Single-pair Float64 packing > 15 scalar dot products; kept zero-alloc inline TS |
| `glb_inspect`, 300k tris / 200 meshes | 0.12 ms | 0.14 ms | 1.2x faster | once per model upload (replaces JSON.parse in `validateModel`; +0 B WASM via manual token scan) |
| `terrain_stream_batch` + `model_lod_async` | native Rayon / WASM | sync main-thread | off-thread multi-core | Live-wired `TerrainChunkStreamer` & `buildModelLod` to Tauri Rust workers (+WASM web) |

## What earns its keep

`simplify_mesh`, `resolve_overlaps`, `scan_json_array`, `decompose_navmesh`,
`orca_solve`, and the R1-R6 persistent-arena additions (`build_terrain_mesh`,
`build_terrain_colliders`, `bp_pairs`, `bp_raycast_batch`, `step_particles`,
`bake_lightmap`, `solve_velocity_contacts`, `filter_transform_deltas`,
`reconcile_movement_batch`) are
all genuine wins of 1.4x to 19x, and every one shares the same architecture:
**one call does O(n) or worse bulk work over flat SoA/typed buffers, with static
scene state persisted inside WASM memory and a zero-churn 16-byte-aligned scratch
arena instead of per-call heap alloc/free**.

## What is level

`rasterize_occluders` and `test_occlusion` are within noise of the TypeScript
reference. They are not a speed argument and should not be sold as one. They exist
because the algorithm is testable in isolation and because the pass is throttled to
camera movement, so its cost is bounded either way. Moving them back to TypeScript
would be a defensible cleanup, not a regression fix.

## What is slower than the code it replaced

### `test_aabb_aabb` in the broadphase

14.2 ns through the kernel against 8.0 ns inline - the call boundary costs more than
the four comparisons it performs. It was called once per broadphase pair, per physics
step, in the innermost loop of the solver.

**Fixed**: `ColliderUtils.testAABBOverlap` now compares inline. The kernel export
stays, covered by its contract test, but nothing in the product calls it per pair.

### The navigation bake

2.6x to 10.5x slower than TypeScript at every grid size, and the gap widens with the
grid. Two causes, and only one of them is a fair comparison:

1. The kernel path also labels connected regions (a flood fill). The TypeScript path
   never does this, so it is not the same amount of work.
2. The kernel is a **dense** pass - clear every cell, mark blocked cells, flood fill,
   copy out - while the TypeScript rasteriser is **sparse**: it only touches the cells
   a box actually covers. At 512x512 the kernel touches 262,144 cells where TypeScript
   touches roughly the blocked area.

So the honest statement is: the bake buys region labels, and pays 2-8x for them. It
is not the speed win the roadmap recorded when 3.3 shipped.

Two things were done about it. The fill was rewritten as a scanline fill - the
previous version pushed every cell and recovered its coordinates with `%` and `/`,
two integer divisions per cell, and the clears were an indexed loop where a slice
`fill` compiles to a memset. That took 512x512 from 3.21 ms to 2.38 ms, and the
zero-box case shows the rest is the region pass itself: 1.72 ms of the 2.38 ms is
clear plus flood fill. A new test compares the whole partition against a reference
flood fill, not just the number of regions.

Compounding it, `GameRuntime.sync()` calls `navigation.setObjects()` on a 250 ms
timer with a freshly built array, and `setObjects` unconditionally threw the baked
grid away. The world was being rebaked several times a second whether or not anything
had moved.

**Fixed**: `setObjects` now compares the resident objects themselves and keeps the
grid when they are unchanged, and `createRuntimeNavigation` now opts out of dense
per-cell region labels (`includeRegions: false`), using the sparse TypeScript
rasteriser (~0.22 ms at 512x512) alongside WASM `decompose_navmesh` (~0.57 ms at
256x256). Because `findWaypoints` returns `null` directly when `findNavMeshPath`
finds no portal route between islands, disconnected targets are rejected without
per-cell flood-fill labels. `buildNavGrid` still keeps `includeRegions: true` by
default (with an O(1)-logic single-region shortcut for 0-box scenes) so explicit
region queries and kernel parity tests continue to exercise `bake_nav_grid`.

## Test-only exports

`vec3_length`, `vec3_distance` and `resolve_character_box_collision` have no product
call site; they are exercised only by `tests/wasm_physics.test.ts`, which is a
legitimate check that the kernel export loads and computes. `vec3_dot`,
`test_sphere_sphere`, `integrate_body` and `ray_intersect_aabb` are not even wrapped
in the bridge. None of them should be counted as performance work.

## The rule, corrected

"CPU-bound work belongs in the kernel" is true for bulk passes and false for scalar
maths. The boundary costs roughly 6 ns per call; a function whose own body is cheaper
than that loses by moving. The working test:

- **Move it** if one call does O(n) work over a buffer, or the work is per-pixel,
  per-cell, per-triangle or per-object.
- **Leave it** if the caller is a tight loop over single values - broadphase overlap,
  vector length, a dot product.
- **Measure it** either way. Three of the ten paths above went the wrong direction,
  and none of them were obvious before timing.

## Convex CCD

Run `cd mochi && npx vitest run tests/physics_ccd.test.ts --reporter=verbose`.
On this Linux host, 10,000 sphere casts into a rotated thin box after 500
warmups took 38.80 ms in TypeScript and 12.96 ms through WASM including
packing. This measures one contact query, not whole-frame throughput.
PhysicsWorld uses convex_cast for swept candidates whenever the kernel is
loaded. Its 36-double scratch record holds two shapes and one impact result.
The real-time loop stays in process on desktop and web. The fallback mirrors
support mapping, simplex reduction and conservative advancement. Auto mode
activates at one quarter of the moving collider's inner radius per substep,
including a bound on angular travel. Use world.ccdMode = 'always' for slow
grazing contacts or 'off' for the discrete path.
Each mover pauses independently after 32 impact groups per substep.
Rotating contacts use local surface speeds and scalar inverse inertia.
A stationary pivot hitting fixed scenery without bounce loses only its
blocked rotation. The event response stays inline in TypeScript, with
convex casts in WASM. Platform carry uses PhysicsWorld.moveSwept against
a snapshot and queues touch events for the next step.

## Joint corrections and flush starts

After each joint solve, CCD checks the net change from the integrated pose
to the solver's target. The TypeScript coordinator reuses the existing
continuous solver on temporary poses with zero friction and restitution.
It copies back positions only, preserving joint damping, tick interpolation
and actual momentum. Trigger crossings join the current tick. Auto mode
skips the extra sweep if every correction stays below the normal threshold.
Direct teleports and intermediate solver iterations do not trace a path.

The convex cast rechecks face normals at a near-zero starting gap so a
second pull against the same plate still detects contact. Reproduce with
`cd mochi && npx vitest run tests/physics_face_contact.test.ts --reporter=verbose`.
For 10,000 off-centre sphere casts starting flush against a thin box, the
median of five samples after 500 warmups was 15.48 ms in TypeScript and
6.31 ms through WASM including packing. These figures cover the cast only.

## Terrain Editor 26.1.30

Run `cd mochi && npx vitest run tests/studio_terrain_editor.test.ts --reporter=verbose`.
On the Linux x64 development machine, Node 26.13.1, 15 warm-ups and 100 timed calls
on a 64 × 64 grid produced these mean times in milliseconds.

| Operation | WASM | TypeScript |
| --- | ---: | ---: |
| Convert RGBA height and material maps, including buffer copies | 0.067 | 0.128 |
| Mix two packed biomes, including buffer copies | 0.028 | 0.082 |
| Box smooth, radius 32, 80% strength, including RLE | 0.201 | 0.257 |

The raw box brush took 0.188 ms through the scratch arena. Real-time editing
uses the existing in-process brush ABI in web and desktop. Import and blend
use safe Tokio workers and Rayon on desktop, with WASM and TS fallback.
The figures exclude image decoding, IPC, WebGL rendering and mesh rebuilds.
A user-triggered 90 degree region rotation with merge and RLE took 0.338 ms.
This bounded clipboard operation stays in TypeScript and runs only on Apply.
Local palette previews use Canvas. Surface grain uses the GPU. No CPU mesh
pass is added. The kernel build verified 48 required exports at 113,478 bytes.

## Terrain Editor 26.1.31

Run the following commands from the repository root for the comparison.

```sh
cargo build --release -p mochi-kernel --example terrain_bench --features parallel
node scripts/benchmark-terrain-pc.mjs
(cd mochi && npx vitest run tests/terrain_volume.test.ts --reporter=verbose)
```

On a Linux x64 Core i5-13400F with Chrome 159.0.8154.112, the native Rust
and browser WASM builds produced 14,736 quads on the same 64 x 64 ramp.
Both use preallocated input and output arrays. Each number below is the
median of five means, each with 5 warm-ups and 100 timed calls. The rotation
samples all 32 vertical cells in each column at 33 degrees about Y.

| CPU operation | Rust with Rayon, ms | WASM in Chrome, ms | Ratio |
| --- | ---: | ---: | ---: |
| Surface nets and face emission | 0.4114 | 2.675 | 6.50 |
| Inverse voxel transform | 0.3310 | 1.302 | 3.93 |

These figures exclude Tauri IPC, object packing, WebGL uploads, drawing and input
latency. The desktop build uses blocking workers for async mesh and transform
commands. Interactive edits retain the in-process path. Each bounded brush
updates 32-bit column masks locally. The nearby-triangle queries, clipboard,
water overrides and serialized grid assembly remain in TypeScript.

A separate Node 26.13.1 test used a 64 x 64 mountain map and included copies.
Across 20 calls after 4 warm-ups, meshing took 4.947 ms in WASM and 20.776 ms
in TS. The full transform took 2.854 ms in WASM and 2.438 ms in TS. The latter
includes decoding, rotation, merging and re-encoding. Recheck total latency
with larger editable regions before attributing a UI speedup to the kernel.
The packaged physics WASM has 50 verified exports and occupies 118,368 bytes.
