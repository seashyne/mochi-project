// Shared LOD distance thresholds.
//
// Kept in a tiny module so the per-frame culling pass can read them without
// pulling mesh simplification, the WASM bridge, or the native Tauri bridge into
// the render hot path. Both the THREE.LOD builder and the Rust batch classifier
// must agree on these numbers, otherwise `lodTier` describes a different world
// from the one the renderer draws.

/** Distance where the decimated level takes over, in metres. */
export const MODEL_LOD_DECIMATE_DISTANCE = 45;
/** Distance where the box proxy replaces geometry entirely, in metres. */
export const MODEL_LOD_PROXY_DISTANCE = 120;
/** Models below this triangle count are not worth a decimated level. */
export const MODEL_LOD_DECIMATE_MIN_TRIANGLES = 20_000;
/** Grid resolution across the longest axis for vertex clustering. */
export const MODEL_LOD_DECIMATE_DIVISIONS = 32;
/** A level that saves less than this share of triangles is not added. */
export const MODEL_LOD_MIN_SAVING = 0.2;
