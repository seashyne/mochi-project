# Platform Roadmap: From Engine Demo to a Platform That Competes

`ROADMAP.md` tracks engine feature adoption (Phases 1-4, all shipped). This file
tracks the other question: what turns a working engine into something a creator
would choose over Roblox. What has actually shipped is logged separately in
`docs/PROGRESS.md`, so the plan stays a plan.

Every claim about the current state below is verifiable in code, and the numbers
are the ones the code enforces, not estimates.

## 1. The only battleground worth picking

| Battleground | Honest assessment |
| --- | --- |
| Win players away from Roblox | Lost already. Network effects, avatars, economy, their friends are there. |
| Out-feature Roblox for creators | Lost. Ten years of engine, tooling and moderation cannot be caught by adding features. |
| **Be the first place for people who never used Roblox** | Winnable. Game jams, classrooms, brands making interactive 3D, social hangouts shared by link. |

The winnable position rests on two things Roblox cannot copy by shipping a
feature, because they are architectural:

1. **Zero install.** A link opens a playable world. Nothing to download, nothing to
   patch, no store review.
2. **The editor is in the browser and collaborative by construction.** Team Create
   is a mode in Roblox Studio; here the Durable Object is the document.

Non-goal: matching Roblox feature for feature. If a work item only exists to
"catch up", it does not belong in this file.

## 2. Where the platform actually is

Shipped and covered by tests:

| Area | State |
| --- | --- |
| Authoring | 13 placeable types, voxel terrain, materials, GLB import, schema property grid, patch undo/redo, explorer |
| Animation | cubic-bezier easing, crossfade, state graph, Lua `animation.*` |
| Navigation | A* + smoothing, kernel bake with region labels, agent NPCs, reciprocal avoidance |
| Audio | procedural synthesis, `sfx`/`music` buses, distance rolloff, panning, Doppler |
| Multiplayer | `player_state` at 20 Hz, world ops, `transform_delta` for agents and runtime spawns |
| Delivery | manifest v2 + cloud validation, content-addressed assets, third-party notices |

Limits the code enforces today:

| Limit | Value | Where |
| --- | --- | --- |
| Objects per draft | 20,000 | `mochi-cloud/src/do/draftCollabCore.ts` |
| Publish manifest index | 256 KB, 4,096 chunks, 64 MB per chunk | `services/manifestValidation.ts` |
| Assets per game | 4,096 | same |
| Chunk stream radius | 128 m load, 192 m unload | `engine/scene/chunkStream.ts` |
| Frame budget | 1,500 draw calls, 1.5M triangles | `engine/scene/renderBudget.ts` |
| Mesh detail | **no per-mesh cap** - only the frame budget | `engine/assets/modelLoader.ts` |

For comparison, Roblox caps a mesh at 20,000 triangles and streams instances
inside a 1,024-stud (~287 m) target radius. We stream a smaller bubble and cap
nothing at import, which is the worst combination: no guardrail, no headroom.

## 3. The four gates

"Competitive" is not a feeling. These four are the bar. Each row states what the code
does today, not what the phase intended - a gate is only "passes" once its test has
actually been run.

| Gate | Test | Status |
| --- | --- | --- |
| G1 Port time | A Roblox developer rebuilds a simple obby in under an hour, in Lua, without reading a manual | **Unblocked, unmeasured.** 5.1 made `task.wait` yield, so the loop patterns they know now work. Nobody has sat a porting creator down with a stopwatch, so the hour is unproven. |
| G2 Density | 30 players in one room at 30+ fps on a mid-range laptop | **Measured on desktop GPU & SwiftShader.** Server tick: 0.052 ms median / 0.163 ms p95 for 30 peers (7.5). `npm run benchmark:client -- --gpu` (30 animated 7-slot avatars, Mesa Intel Arc B580) hit **142.4 fps** (`6.90 ms` frame / `2.000 ms` median CPU submit; headless SwiftShader hit **35.8 fps** / `2.600 ms` CPU submit). Mid-range iGPU laptop spot-check still welcome. |
| G3 Trust | A client that edits its own position is refused by the server | **Passes for blatant cheats.** 6.1 validates every reported position and corrects it; 6.2 makes the room the owner of replicated objects. There is no input replay or server-side collision, so a cheater inside the allowed envelope still gains a small edge. |
| G4 Audio | A creator uploads a sound and hears it positioned in 3D | **Passes.** 5.3 routes `world.playSound` through the same rollup, pan and Doppler path for uploaded files as for synthesis, with ids resolved through the asset gate. |

What is left is measurement, not implementation: G1 needs a human port test and G2
needs a run on real hardware. Both are recorded in section 11.

## 4. Phase 5 - Creator floor

Goal: a Roblox developer can do their normal work here without relearning.

| # | Item | Engine | Why it blocks | Done when |
| --- | --- | --- | --- | --- |
| 5.1 | Coroutine scheduler so `task.wait` yields | TS | Every loop pattern from Roblox uses it; today it only schedules a callback | `while true do task.wait(1) ... end` runs and a test proves the script suspends and resumes |
| 5.2 | Import guardrails (triangles, texture size, audio length) | Rust (parse) + TS (messages) | A 500k-triangle GLB loads today and quietly eats the frame budget | An oversized asset is rejected with a message naming the limit and the actual value |
| 5.3 | Uploaded audio | TS (WebAudio) | No game ships without its own sound | Upload a file, `world.playSound` plays it with the same rolloff, pan and Doppler as synthesis |
| 5.4 | API parity checklist | docs | Creators discover gaps one at a time, then leave | A table in the docs maps every common call a beginner uses to its equivalent or to a documented "not supported" |

Shipped 5.1 on 2026-11-13 - details in `docs/PROGRESS.md`.

Shipped 5.2 on 2026-11-13 - details in `docs/PROGRESS.md`.

Shipped 5.3 on 2026-11-13 - details in `docs/PROGRESS.md`.
Shipped 5.4 on 2026-11-13 - `docs/API_PARITY.md`.

5.1 was the highest value per unit of work in this document: it unlocks the
largest population of creators and it was testable without any UI.

## 5. Phase 6 - Trust

Goal: a multiplayer session where the server is the source of truth.

| # | Item | Engine | Done when |
| --- | --- | --- | --- |
| 6.1 | Authoritative player movement with client prediction and correction | Rust (prediction + reconcile) | A client that teleports itself snaps back within one round trip |
| 6.2 | Server-side ownership for replicated objects (replaces first-writer-wins) | Rust codec + TS room | The room assigns owners; a delta from a non-owner is dropped server-side, not client-side |
| 6.3 | World-op validation (bounds, rate, object shape) | TS (edge) | A malformed or out-of-bounds spawn is rejected at the edge |
| 6.4 | Baseline anti-cheat (speed, teleport, score sanity) | Rust (checks) | Documented thresholds, enforced server-side, logged |

Shipped 6.1 on 2026-11-13 - details in `docs/PROGRESS.md`.

Shipped 6.2 on 2026-11-13 - details in `docs/PROGRESS.md`.

Shipped 6.3 and 6.4 on 2026-11-13 - details in `docs/PROGRESS.md`.

Without 6.1 and 6.2, anything competitive (racing, combat, score attack) is
trivially cheatable, so no amount of rendering work matters.

## 6. Phase 7 - Scale

Goal: worlds bigger than one screenful, at frame rate.

| # | Item | Engine | Why |
| --- | --- | --- | --- |
| 7.1 | Interest management for transforms | TS (DO spatial hash) | Every peer received every delta; `player_state` was already radius-filtered |
| 7.2 | LOD (distance swap or decimation) | Rust (decimation) + TS (swap) | 1.5M triangles per frame is the whole budget; one hero model can eat it |
| 7.3 | Occlusion culling | Rust (raster test) | Geometry behind walls is drawn |
| 7.4 | Instance-level streaming | Rust (index) + TS (loader) | Chunks are all-or-nothing at 64 MB |
| 7.5 | Benchmark harness (30 players, fixed scene) | TS (harness) | G2 needs a number before and after every change |

Shipped 7.5 on 2026-11-13 - details in `docs/PROGRESS.md`.
Shipped 7.1 on 2026-11-13 - details in `docs/PROGRESS.md`.
Shipped 7.2 on 2026-11-13 - details in `docs/PROGRESS.md`.
Shipped 7.3 on 2026-11-13 - details in `docs/PROGRESS.md`.
Shipped 7.4 on 2026-11-13 - details in `docs/PROGRESS.md`.

Phase 7 is complete. 7.2-7.4 are client-side passes whose own cost is measured
but whose frame-rate win is not: that needs the headless-browser half of G2.

## 7. Phase 8 - Platform

Goal: the parts that need people, money and lawyers, not commits.

- Economy and monetisation (payments, payouts, tax, refunds).
- Moderation pipeline (asset scanning, report queues, age gates).
- Marketplace and UGC licensing.
- Mobile and console builds that have actually been run on devices.

Nothing here starts before Phases 5 and 6 are done: a marketplace on a cheatable
platform is a liability.

## 8. Cross-cutting rule: compute belongs in the kernel

The kernel is `mochi-physics-wasm` (Rust, 48 KB, 14 exports today). It is not a
physics module with a few extras; it is where every CPU-bound loop in this project
is supposed to live. The rule is already in `AGENTS.md`; this section records what
it means for the phases above, so nothing gets written twice in TypeScript by
accident.

**Goes to Rust, always:**

- Broad-phase and spatial queries over **scene data**: neighbour lookups, the nav
  bake, avoidance, BVH, geometry decimation. Anything O(n) or worse per frame on
  the client. The room's interest index (7.1) is the documented exception: a
  Durable Object runs JS, and for tens of players a spatial hash is cheaper than
  crossing a wasm boundary.
- Geometry work: LOD decimation, occlusion rasterisation, mesh validation on import
  (triangle counting, bounds), collider generation.
- Movement authority: client prediction and server reconciliation for 6.1, plus the
  anti-cheat thresholds that read the same numbers.
- Wire codecs: delta encode/decode, quantisation, bit packing. Small inputs, hot
  path, and the place where a JS object allocation per entry hurts most.

**Stays in TypeScript, on purpose:**

- Anything touching the DOM, WebAudio, or the React tree. A kernel boundary there
  buys latency and a copy, not speed.
- Scheduling and orchestration: the coroutine scheduler (5.1), the replication
  bridge tick, the frame loop. These are bookkeeping, not computation.
- Cloud edge handlers. A Durable Object runs JS; pulling a wasm module into the
  room only pays off for the codec, and only after it is measured.

**The boundary has a price.** `docs/KERNEL_AUDIT.md` times every kernel path against
the TypeScript it replaced. Three went the wrong way: the broadphase AABB test (1.8x
slower per call, now inlined) and the nav bake (3-10x slower at every grid size,
which buys region labels rather than speed). The rule that survives measurement is
bulk passes, not scalar maths - the JS to wasm hop costs about 6 ns, so anything
cheaper than that per call loses by moving.

**How a Rust item ships:**

1. Kernel function in `mochi-physics-wasm/src/lib.rs`, flat C ABI, buffers passed
   by pointer.
2. `npm run build:wasm` rebuilds and verifies the export list, so a stale artifact
   fails the build instead of silently missing the function.
3. A TypeScript reference implementation next to the call site, kept as the
   fallback for a kernel that never loaded.
4. A parity test comparing the two, because a kernel that quietly disagrees with
   the reference is worse than a slow one. `navigation_wasm_bake.test.ts` and
   `agent_avoidance.test.ts` are the pattern.

## 9. Deliberately out of scope

- Native console clients and store certification.
- Renderer replacement (Forward+/GI/SDFGI): impossible on WebGL2.
- A full Luau type system. Lua compatibility is enough for G1.
- Matching Roblox's avatar economy or its asset library size.

## 10. Risks and unknowns

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| wasmoon may not expose coroutines to the host | 5.1 is the keystone item | Spike it first, with a throwaway test, before planning around it |
| WebGL2 ceiling on low-end mobile | The "opens on any link" promise dies on cheap phones | Measure on a mid-range Android before promising mobile |
| Authoritative simulation cost per room | A Durable Object per room simulating physics may not pay for itself | Model cost per concurrent room before Phase 6 |
| Moderation cost | Platform-scale UGC needs human review | Stay invite-only until Phase 8 is funded |

## 11. Next actions

Everything that could be written is written; what is left is either blocked on an
account, needs hardware, or is a product decision. Ordered by what unblocks the most.

1. **Bind the asset hosts** (section 12). A launch blocker: every public asset URL
   resolves to a hostname that answers nothing. Needs `wrangler login` and a deploy,
   not code.
2. **Run G2's frame-rate half on real hardware.** `npm run benchmark:client` measures
   draw calls exactly, but a headless browser rasterises in software, so the 30 fps
   question needs a mid-range laptop. One command, one number.
3. **Nav region labels (decided 2026-11-16).** `createRuntimeNavigation` uses the
   sparse TypeScript rasteriser (`includeRegions: false`) + WASM `decompose_navmesh`;
   `findWaypoints` rejects disconnected islands via the navmesh without flood fill.
4. **Close the parity gaps in order.** `docs/API_PARITY.md` ranks them by how quickly
   a porting creator hits them: Humanoid/Character first, then the GUI tree, then
   `CFrame`. Each is a feature, not a fix.
5. **Run a real port test (G1).** Watch someone rebuild an obby with the docs and a
   stopwatch. It is the only gate that cannot be automated.

Not on this list, deliberately: more rendering work. 7.2-7.4 shipped, and their
frame-rate value is unmeasured - adding to them before G2 has a number would be
guessing.

## 12. Launch blocker: binding the asset hosts

**Status: DONE (bound and verified live on 2026-11-19).** Both custom domains are
attached to `mochi-cloud-api`, and `npm run verify:assets -- --live` passes against
production.

Measured on 2026-11-19:

```
api-game.lenout.com        -> 200
assets-game.lenout.com     -> 404   (worker attached & answering)
access-game.lenout.com     -> 404   (worker attached & answering)
```

Every public asset URL currently resolves to a hostname that answers nothing. The
worker route exists on paper; DNS and the custom-domain binding do not exist in the
account. That cannot be created from this repository.

### What the person with account access must run

```bash
# 1. Authenticate and inspect the zone
npx wrangler login
npx wrangler domains list                       # or check the Cloudflare dashboard

# 2. Deploy so the two custom domains bind to the API worker
cd mochi-cloud && npx wrangler deploy

# 3. Verify the exact path the server hands out
curl -i https://assets-game.lenout.com/api/v1/assets/file/assets/sha256/<key>
curl -i https://access-game.lenout.com/api/v1/assets/file/assets/sha256/<key>
npm run verify:assets -- --live
```

`--live` probes both hosts and fails while they answer nothing; a `404` from an
unused key counts as a pass because it proves the worker is attached.

A `404` from the asset route is a **success** for an unused key: the worker is
answering, which is the thing being tested. Expect `X-Content-Type-Options`,
`Content-Security-Policy` and `Cache-Control` on that response. DNS-only records
(CNAME/AAAA) are not enough; the custom domain must be attached to the Worker.

### Interim option while the domains are unbound

The API worker already serves `/api/v1/assets/file/<key>`. Pointing both vars at
`https://api-game.lenout.com` makes assets load **today**, but it puts user content
on the same origin as cookies. The hardening headers from `assetFiles.ts` still
apply (nosniff, `default-src 'none'; sandbox`, attachment for non-media), so it is
mitigated - not equivalent to isolation. `verify-asset-hosts.mjs` deliberately
rejects that configuration; relaxing it should be a conscious, temporary decision,
not a silent default.

### Done when

- Both hosts answer an HTTPS request (200 or 404, never 000).
- `npm run verify:assets -- --live` passes with the isolation invariant intact.
- A published game loads a texture and a model from `assets-game.lenout.com`, and
  `world.playSound` resolves a gated id through `access-game.lenout.com`.
