#!/usr/bin/env node
// Builds the Rust physics kernel and copies the wasm binary into the web client.
// Run after editing mochi-physics-wasm/src/lib.rs so the shipped artifact never
// drifts from source.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const crateDir = path.join(root, 'mochi-physics-wasm');
const workspaceArtifact = path.join(
  root,
  'target',
  'wasm32-unknown-unknown',
  'wasm-release',
  'mochi_physics_wasm.wasm'
);
const crateArtifact = path.join(
  crateDir,
  'target',
  'wasm32-unknown-unknown',
  'wasm-release',
  'mochi_physics_wasm.wasm'
);
const destination = path.join(root, 'mochi', 'public', 'wasm', 'mochi_physics_wasm.wasm');
/** WASM kernel budget, mirrored by tests/tier5_physics_kernel.test.ts and AGENTS.md. */
const MAX_WASM_BYTES = 200 * 1024;

if (!fs.existsSync(path.join(crateDir, 'Cargo.toml'))) {
  console.error(`Rust crate not found at ${crateDir}`);
  process.exit(1);
}

console.log('Building mochi-physics-wasm (wasm-release, wasm32-unknown-unknown)...');
const wasmRustFlags = [
  '-C',
  'target-feature=+bulk-memory,+nontrapping-fptoint,+sign-ext',
  '-C',
  'link-arg=--strip-all',
  '-C',
  'link-arg=--gc-sections',
  '--remap-path-prefix=crates/mochi-kernel/src=k',
  '--remap-path-prefix=mochi-physics-wasm/src=w'
];
execFileSync('cargo', ['build', '-p', 'mochi-physics-wasm', '--profile', 'wasm-release', '--target', 'wasm32-unknown-unknown'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    CARGO_ENCODED_RUSTFLAGS: wasmRustFlags.join('\x1f')
  }
});

const artifact = fs.existsSync(workspaceArtifact) ? workspaceArtifact : crateArtifact;
if (!fs.existsSync(artifact)) {
  console.error(`Build produced no artifact at ${workspaceArtifact} or ${crateArtifact}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.copyFileSync(artifact, destination);

const bytes = fs.statSync(destination).size;
console.log(`Copied ${bytes} bytes to ${path.relative(root, destination)}`);
if (bytes >= MAX_WASM_BYTES) {
  console.error(`WASM kernel is ${bytes} bytes, over the ${MAX_WASM_BYTES} byte cap`);
  process.exit(1);
}

// Fail fast if the kernel is missing an expected export.
const expected = [
  'vec3_length',
  'convex_cast',
  'test_aabb_aabb',
  'test_sphere_aabb',
  'ray_intersect_aabb',
  'ray_intersect_aabb_normal',
  'resolve_character_box_collision',
  'bake_nav_grid',
  'decompose_navmesh',
  'orca_solve',
  'resolve_overlaps',
  'image_dimensions',
  'glb_inspect',
  'audio_duration_ms',
  'simplify_mesh',
  'rasterize_occluders',
  'test_occlusion',
  'scan_json_array',
  'alloc_u8_buffer',
  'free_u8_buffer',
  'scratch_alloc',
  'scratch_reset',
  'build_terrain_mesh',
  'build_terrain_colliders',
  'bp_create',
  'bp_destroy',
  'bp_sync_all',
  'bp_update_dirty',
  'bp_pairs',
  'bp_raycast_batch',
  'step_particles',
  'pack_lightmap_atlas',
  'bake_lightmap',
  'test_obb_obb',
  'solve_velocity_contacts',
  'step_vehicle_suspension',
  'filter_transform_deltas',
  'reconcile_movement_batch',
  'audit_accessory_mesh',
  'generate_terrain_chunk',
  'apply_terrain_brush',
  'rasterize_terrain',
  'mix_biomes',
  'volume_mesh',
  'rotate_voxels',
  'astar_find_path',
  'sample_animation_batch',
  'cull_and_lod_batch',
  'solve_constraints',
  'smooth_nav_path'
];

const module = await WebAssembly.instantiate(fs.readFileSync(destination), {});
const exports = Object.keys(module.instance.exports);
const missing = expected.filter((name) => !exports.includes(name));
if (missing.length > 0) {
  console.error(`WASM is missing exports: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Verified ${expected.length} kernel exports.`);
