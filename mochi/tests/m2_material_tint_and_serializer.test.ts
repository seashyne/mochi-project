// Milestone M2 tests for Features #6e, #7d, and #7e:
// Texture tinting parity (textureUrl tinted, materialTexture untinted), metal reflectance,
// neon albedo, jump_pad/hazard surface parity, nodeSurface clearing, and serializer round-trips.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';

import { buildObjectMesh as buildStudioMesh, applyMeshAppearance } from '../src/engine/studio/studioMeshBuilder';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { createInstancedBatches } from '../src/engine/scene/instancedBatch';
import { createRuntimeMaterial, setRuntimeTextureResolver } from '../src/engine/scene/runtimeMaterial';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { buildNodeDef } from '../src/engine/runtime/nodeFactory';
import { LiveNode } from '../src/engine/runtime/liveNode';
import { setNodeMaterialTexture } from '../src/engine/runtime/nodeSurface';
import { serializeNode } from '../src/engine/runtime/worldOpSerialize';
import { part } from './shellFixtures';

describe('M2 Features 6e & 7e: Material & Texture Tinting Parity', () => {
  afterEach(() => {
    setRuntimeTextureResolver(null);
  });

  it('preserves obj.color tinting on textureUrl across Studio, non-instanced Runtime, and instanced Runtime', () => {
    const tex = new THREE.Texture();
    setRuntimeTextureResolver(() => ({ map: tex, normalMap: null, roughnessMap: null }));

    const customPart = part({
      id: 'custom_tint',
      color: '#ff3366',
      textureUrl: 'https://access-assets.tonnam.online/custom.png'
    });

    const rtMesh = buildRuntimeMesh(customPart) as THREE.Mesh;
    const rtMat = rtMesh.material as THREE.MeshStandardMaterial;
    expect(rtMat.map).toBe(tex);
    expect(rtMat.color.getHexString()).toBe('ff3366');

    const batches = createInstancedBatches([customPart]);
    expect(batches).toHaveLength(1);
    const instColor = new THREE.Color();
    batches[0].getColorAt(0, instColor);
    expect(instColor.getHexString()).toBe('ff3366');
    const batchMat = batches[0].material as THREE.MeshStandardMaterial;
    expect(batchMat.color.getHexString()).toBe('ffffff');

    const studioMesh = buildStudioMesh(customPart) as THREE.Mesh;
    applyMeshAppearance(studioMesh, customPart);
    const studioMat = studioMesh.material as THREE.MeshStandardMaterial;
    expect(studioMat.color.getHexString()).toBe('ff3366');
  });

  it('keeps materialTexture without textureUrl untinted (#ffffff) in instanced Player Runtime too', () => {
    const tex = new THREE.Texture();
    setRuntimeTextureResolver(() => ({ map: tex, normalMap: null, roughnessMap: null }));

    const presetPart = part({
      id: 'preset_untinted',
      color: '#8899aa',
      materialTexture: 'brick_red'
    });

    const rtMat = (buildRuntimeMesh(presetPart) as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(rtMat.color.getHexString()).toBe('ffffff');

    const batches = createInstancedBatches([presetPart]);
    expect(batches).toHaveLength(1);
    const instColor = new THREE.Color();
    batches[0].getColorAt(0, instColor);
    expect(instColor.getHexString()).toBe('ffffff');

    const studioMesh = buildStudioMesh(presetPart) as THREE.Mesh;
    const studioMat = studioMesh.material as THREE.MeshStandardMaterial;
    // Simulate loaded albedo map in browser so applyMeshAppearance keeps preset untinted
    studioMat.map = tex;
    applyMeshAppearance(studioMesh, presetPart);
    expect(studioMat.color.getHexString()).toBe('ffffff');
    // When map fails to load (null), fallback tint preserves obj.color instead of blanking white
    studioMat.map = null;
    applyMeshAppearance(studioMesh, presetPart);
    expect(studioMat.color.getHexString()).toBe('8899aa');
  });

  it('aligns metal reflectance, neon 0.25 albedo, jump_pad baseMaterial, and hazard bounds/surface', () => {
    const metalMat = createRuntimeMaterial(
      { material: 'metal', reflectance: 0.5 },
      { color: new THREE.Color('#cbd5e1') },
      false
    ) as THREE.MeshStandardMaterial;
    expect(metalMat.envMapIntensity).toBeCloseTo(0.95, 2);
    expect(metalMat.roughness).toBeLessThan(0.2);

    const neonObj = part({ id: 'neon_1', material: 'neon', color: '#ff0000' });
    const neonNode = new LiveNode(neonObj, buildRuntimeMesh(neonObj), null);
    neonNode.setColor('#00ff00');
    const neonMat = (neonNode.mesh as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(neonMat.color.g).toBeCloseTo(0.25, 2);
    expect(neonMat.emissive.getHexString()).toBe('00ff00');

    const jumpPad = part({ id: 'jp', type: 'jump_pad', color: '#10b981', material: 'metal' });
    const jpMesh = buildStudioMesh(jumpPad) as THREE.Group;
    const jpBase = jpMesh.children[0] as THREE.Mesh;
    expect((jpBase.material as THREE.MeshStandardMaterial).metalness).toBeGreaterThan(0.8);

    const hazard = part({ id: 'hz', type: 'hazard', color: '#ef4444', materialTexture: 'concrete' });
    const hzMesh = buildStudioMesh(hazard) as THREE.Mesh;
    hzMesh.geometry.computeBoundingBox();
    expect(hzMesh.geometry.boundingBox?.min).toEqual(new THREE.Vector3(-0.5, -0.5, -0.5));
    expect(hzMesh.geometry.boundingBox?.max).toEqual(new THREE.Vector3(0.5, 0.5, 0.5));
    expect((hzMesh.material as THREE.MeshStandardMaterial).emissive.getHexString()).toBe('ef4444');
  });

  it('clears custom PBR map fields in setNodeMaterialTexture', () => {
    const obj = part({
      textureAccessId: 'acc_1',
      textureUrl: 'https://access-assets.tonnam.online/a.png',
      normalTextureUrl: 'https://access-assets.tonnam.online/n.png',
      roughnessTextureUrl: 'https://access-assets.tonnam.online/r.png',
      metalnessTextureUrl: 'https://access-assets.tonnam.online/m.png',
      aoTextureUrl: 'https://access-assets.tonnam.online/ao.png'
    });
    const mesh = buildRuntimeMesh(obj);
    setNodeMaterialTexture(obj, mesh, 'wood_planks');
    expect(obj.materialTexture).toBe('wood_planks');
    expect(obj.textureUrl).toBeNull();
    expect(obj.textureAccessId).toBeNull();
    expect(obj.normalTextureUrl).toBeNull();
    expect(obj.roughnessTextureUrl).toBeNull();
    expect(obj.metalnessTextureUrl).toBeNull();
    expect(obj.aoTextureUrl).toBeNull();
  });
});

describe('M2 Feature 7d: Serializer & buildNodeDef Round-Trip Parity', () => {
  beforeEach(() => {
    setRuntimeTextureResolver(null);
  });

  it('deep-clones tags, attributes, and gripOffset in serializeNode while stripping luaScript', () => {
    const source = part({
      id: 'ser_deep',
      visible: false,
      locked: true,
      canTouch: false,
      reflectance: 0.4,
      friction: 0.2,
      elasticity: 0.8,
      materialTexture: 'slate_rock',
      textureUrl: 'https://access-assets.tonnam.online/a.png',
      textureAccessId: 'acc_a',
      serviceId: 'workspace',
      tags: ['VIP', 'Hazard'],
      attributes: { score: 10, active: true },
      gripOffset: { x: 0.1, y: 0.2, z: 0.3 },
      luaScript: 'print("secret")'
    });

    const copy = serializeNode(source);
    expect(copy.luaScript).toBeUndefined();
    expect(copy).toMatchObject({
      visible: false,
      locked: true,
      canTouch: false,
      reflectance: 0.4,
      friction: 0.2,
      elasticity: 0.8,
      materialTexture: 'slate_rock',
      textureUrl: 'https://access-assets.tonnam.online/a.png',
      textureAccessId: 'acc_a',
      serviceId: 'workspace'
    });

    copy.tags!.push('Mutated');
    copy.attributes!.score = 999;
    copy.gripOffset!.x = 5;
    expect(source.tags).toEqual(['VIP', 'Hazard']);
    expect(source.attributes?.score).toBe(10);
    expect(source.gripOffset?.x).toBe(0.1);
  });

  it('forwards all Part properties in buildNodeDef and preserves serviceId/experienceSettings in manifest', () => {
    const def = buildNodeDef(
      {
        type: 'block',
        name: 'FullPart',
        visible: false,
        locked: true,
        canTouch: false,
        reflectance: 0.35,
        friction: 0.15,
        elasticity: 0.75,
        materialTexture: 'marble_white',
        textureUrl: 'https://access-assets.tonnam.online/c.png',
        textureAccessId: 'acc_c',
        normalTextureUrl: 'https://access-assets.tonnam.online/n.png',
        normalTextureAccessId: 'acc_n',
        serviceId: 'replicatedstorage',
        tags: ['TagA'],
        attributes: { tier: 2 }
      },
      'full_1'
    );

    expect(def).toMatchObject({
      id: 'full_1',
      visible: false,
      locked: true,
      canTouch: false,
      reflectance: 0.35,
      friction: 0.15,
      elasticity: 0.75,
      materialTexture: 'marble_white',
      textureUrl: 'https://access-assets.tonnam.online/c.png',
      textureAccessId: 'acc_c',
      normalTextureUrl: 'https://access-assets.tonnam.online/n.png',
      normalTextureAccessId: 'acc_n',
      serviceId: 'replicatedstorage',
      tags: ['TagA'],
      attributes: { tier: 2 }
    });

    const manifest = {
      title: 'Parity World',
      experienceSettings: { maxPlayers: 20, jumpPower: 55 },
      objects: [def]
    };
    const parsed = parseManifestObjects(manifest);
    expect(parsed[0]).toMatchObject({
      id: 'full_1',
      visible: false,
      locked: true,
      canTouch: false,
      reflectance: 0.35,
      friction: 0.15,
      elasticity: 0.75,
      serviceId: 'replicatedstorage'
    });
    expect(manifest.experienceSettings).toEqual({ maxPlayers: 20, jumpPower: 55 });
  });
});
