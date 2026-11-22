// M31 tests: Rust WASM `audit_accessory_mesh` parity, 7-slot 3D HumanoidAvatar rig,
// Emote animations, and cached SVG Avatar Headshot snapshots.

import { describe, expect, it } from 'vitest';
import { initWasmPhysics } from '../src/engine/physics/wasmPhysics';
import { auditAccessoryMesh, auditAccessoryMeshReference, extractGlbBounds, MAX_UGC_TRIANGLES, SLOT_EXTENT_LIMITS } from '../src/engine/avatar/ugcMeshAudit';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { resolveAvatarAccessories } from '../src/api/avatars';
import { resolveEquippable, isEquipped } from '../src/lib/avatarEquip';
import { stepEmoteAnimation } from '../src/engine/avatar/avatarEmotes';
import { buildAvatarSnapshotSvg } from '../src/engine/avatar/avatarSnapshot';
import type { AvatarCatalogItem } from '../src/api/types';

describe('M31 7-Slot 3D Avatar Rig, Rust Kernel UGC Audit & Emotes', () => {
  it('matches Rust WASM audit_accessory_mesh bit-for-bit against TS reference', async () => {
    const ready = await initWasmPhysics();
    expect(ready).toBe(true);

    const hatPos = new Float32Array([-0.25, 0, -0.25, 0.25, 0, -0.25, 0, 0.35, 0.25]);
    const idx = new Uint32Array([0, 1, 2]);
    const kernelOk = auditAccessoryMesh(hatPos, idx, 'hat');
    const refOk = auditAccessoryMeshReference(hatPos, idx, MAX_UGC_TRIANGLES, SLOT_EXTENT_LIMITS.hat);
    expect(kernelOk.usedKernel).toBe(true);
    expect(kernelOk.valid).toBe(true);
    expect(kernelOk.code).toBe(refOk.code);
    expect(kernelOk.triangles).toBe(refOk.triangles);

    const oversized = new Float32Array([0, 0, 0, 3.5, 0, 0, 0, 0.5, 0.5]);
    expect(auditAccessoryMesh(oversized, idx, 'hat').code).toBe(-4);
    expect(auditAccessoryMesh(hatPos, idx, 'hat', 0).code).toBe(-3);
  });

  it('extracts bounds and triangle count from GLB header chunk', () => {
    const gltf = JSON.stringify({
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
      accessors: [{ count: 3, min: [0, 0, 0], max: [0.4, 0.3, 0.4] }, { count: 3 }]
    });
    const jsonBytes = new TextEncoder().encode(gltf);
    const paddedLen = Math.ceil(jsonBytes.length / 4) * 4;
    const glb = new Uint8Array(20 + paddedLen);
    glb.fill(0x20, 20);
    const dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, paddedLen, true); dv.setUint32(16, 0x4e4f534a, true);
    glb.set(jsonBytes, 20);
    const stats = extractGlbBounds(glb);
    expect(stats?.triangles).toBe(1);
    expect(stats?.extents[0]).toBeCloseTo(0.4, 4);
  });

  it('mounts all 6 wearable slots on HumanoidAvatar & runs emotes + snapshot cache', () => {
    const catalog: AvatarCatalogItem[] = [
      { id: 'hat_crown_royal', kind: 'hat', name: 'Crown', style: 'crown', color: '#fbbf24' },
      { id: 'shirt_hoodie_zip', kind: 'shirt', name: 'Hoodie', style: 'hoodie', color: '#334155' },
      { id: 'hair_spikes', kind: 'hair', name: 'Spikes', style: 'spikes', color: '#0ea5e9' },
      { id: 'face_shades', kind: 'face', name: 'Shades', style: 'shades', color: '#0f172a' },
      { id: 'back_wings', kind: 'back', name: 'Wings', style: 'wings', color: '#22d3ee' },
      { id: 'pants_cargo', kind: 'pants', name: 'Cargo', style: 'cargo', color: '#334155' },
      { id: 'emote_wave', kind: 'emote', name: 'Wave', style: 'wave', color: '#38bdf8' }
    ];

    const avatarCfg = {
      hatId: 'hat_crown_royal', shirtId: 'shirt_hoodie_zip', hairId: 'hair_spikes',
      faceId: 'face_shades', backId: 'back_wings', pantsId: 'pants_cargo', emoteIds: ['emote_wave']
    };
    const resolved = resolveAvatarAccessories(avatarCfg, catalog);
    const rig = buildHumanoidAvatar(undefined, resolved);
    expect(rig.parts.head.children.some((c) => c.name === 'avatar_hat')).toBe(true);
    expect(rig.parts.head.children.some((c) => c.name === 'avatar_hair')).toBe(true);
    expect(rig.parts.head.children.some((c) => c.name === 'avatar_face')).toBe(true);
    expect(rig.parts.torso.children.some((c) => c.name === 'avatar_shirt')).toBe(true);
    expect(rig.parts.torso.children.some((c) => c.name === 'avatar_back')).toBe(true);
    expect(rig.parts.leftLeg.children.some((c) => c.name === 'avatar_pants')).toBe(true);
    expect(rig.parts.rightLeg.children.some((c) => c.name === 'avatar_pants')).toBe(true);

    const emoteEq = resolveEquippable({ id: 'emote_wave', creatorId: 'sys', slot: 'emote', name: 'Wave', description: null, price: 0, status: 'approved', assetKey: 'emote_wave', sales: 0, createdAt: '', updatedAt: '' }, catalog);
    expect(isEquipped(avatarCfg, emoteEq)).toBe(true);

    stepEmoteAnimation(rig, 'emote_spin', 0.35);
    expect(rig.root.rotation.y).toBeGreaterThan(0);

    const svgA = buildAvatarSnapshotSvg('alice', avatarCfg);
    const svgB = buildAvatarSnapshotSvg('alice', avatarCfg);
    expect(svgA).toBe(svgB);
    expect(svgA).toContain('data:image/svg+xml');
    rig.dispose();
  });
});
