// M21 verification: transparency opaque/transparent batching, canQuery, castShadow,
// distinct folder vs model types, multi-SpawnLocation + neutral/zone spawning,
// GetAttribute/SetAttribute, and CollectionService tags.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/engine/physics';
import { createInstancedBatches } from '../src/engine/scene/instancedBatch';
import { buildObjectMesh } from '../src/engine/scene/objectMeshes';
import { loadWorldFromManifest, parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { collectSpawnPoints, resolveSpawnPoint } from '../src/engine/scene/spawnResolver';
import { OBJECT_TYPE_DEFAULTS, StudioObject } from '../src/engine/studio/types';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { RuntimeApiDeps, createPlayerApi } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p1';
  readonly name = 'Tester';
  position: RuntimeVec3 = { x: 0, y: 2, z: 0 };
  getPosition(): RuntimeVec3 { return this.position; }
  setPosition(x: number, y: number, z: number): void { this.position = { x, y, z }; }
  setVelocity(): void {}
  applyImpulse(): void {}
  respawn(): void {}
  damage(): void {}
  heal(): void {}
  getHealth(): number { return 100; }
  setHealth(): void {}
  getMaxHealth(): number { return 100; }
}

function part(id: string, extra: Partial<StudioObject> = {}): StudioObject {
  const defaults = OBJECT_TYPE_DEFAULTS.block;
  return {
    id,
    name: id,
    type: 'block',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...defaults.defaultScale },
    color: '#6366f1',
    anchored: true,
    canCollide: true,
    ...extra
  };
}

describe('M21: Core Part Properties, Hierarchy & Material Rendering', () => {
  it('separates opaque and transparent instanced batches and respects castShadow', () => {
    const objects = [
      part('opaque_shadow', { transparency: 0, castShadow: true }),
      part('opaque_noshadow', { transparency: 0, castShadow: false }),
      part('semi_a', { transparency: 0.35, castShadow: false }),
      part('semi_b', { transparency: 0.35, castShadow: false })
    ];

    const batches = createInstancedBatches(objects);
    expect(batches).toHaveLength(3);

    // Opaque batches always come before transparent batches
    expect(batches[0].userData.transparent).toBe(false);
    expect(batches[0].renderOrder).toBe(0);
    expect(batches[1].userData.transparent).toBe(false);

    const transBatch = batches[2];
    expect(transBatch.userData.transparent).toBe(true);
    expect(transBatch.renderOrder).toBe(1);
    expect(transBatch.count).toBe(2);
    expect(transBatch.castShadow).toBe(false);
    const mat = transBatch.material as THREE.MeshStandardMaterial;
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeCloseTo(0.65, 2);
  });

  it('applies castShadow and builds non-geometry Group for folder objects', () => {
    const shadowOff = buildObjectMesh(part('no_shadow', { castShadow: false })) as THREE.Mesh;
    expect(shadowOff.castShadow).toBe(false);

    const folderMesh = buildObjectMesh(part('f1', { type: 'folder' }));
    expect(folderMesh).toBeInstanceOf(THREE.Group);
    expect(folderMesh.children).toHaveLength(0);
  });

  it('sanitizes extended M21 fields and resolves multi-SpawnLocation with zone and neutral rules', () => {
    const raw = {
      objects: [
        part('s_cafe', { type: 'spawn', position: { x: 10, y: 2, z: 0 }, scale: { x: 4, y: 1, z: 4 }, neutral: false, spawnZone: 'cafe' }),
        part('s_town', { type: 'spawn', position: { x: -20, y: 4, z: 5 }, scale: { x: 4, y: 2, z: 4 }, neutral: true }),
        part('p_mat', { transparency: 0.25, canQuery: false, castShadow: false, attributes: { RoomId: 'R1', Level: 2 }, tags: ['Decor', 'Floor'] })
      ]
    };

    const parsed = parseManifestObjects(raw);
    const matObj = parsed.find((o) => o.id === 'p_mat')!;
    expect(matObj.transparency).toBeCloseTo(0.25);
    expect(matObj.canQuery).toBe(false);
    expect(matObj.castShadow).toBe(false);
    expect(matObj.attributes).toEqual({ RoomId: 'R1', Level: 2 });
    expect(matObj.tags).toEqual(['Decor', 'Floor']);

    const spawns = collectSpawnPoints(parsed);
    expect(spawns).toHaveLength(2);
    // Neutral spawn wins when no zone specified
    expect(resolveSpawnPoint(spawns, { rng: () => 0 })).toEqual({ x: -20, y: 6, z: 5 });
    // Specific zone wins when requested
    expect(resolveSpawnPoint(spawns, { zone: 'CAFE', rng: () => 0 })).toEqual({ x: 10, y: 3.5, z: 0 });

    const loaded = loadWorldFromManifest(new THREE.Scene(), raw, new PhysicsWorld());
    expect(loaded.spawnPoints).toHaveLength(2);
    expect(loaded.spawnPoint).toEqual({ x: -20, y: 6, z: 5 });
    loaded.dispose();
  });

  describe('Lua runtime integration', () => {
    let world: RuntimeWorld;
    let state: GameState;
    let deps: RuntimeApiDeps;
    let logs: Array<{ level: string; message: string }>;
    let contexts: ScriptContext[];

    beforeEach(() => {
      world = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld());
      state = new GameState();
      logs = [];
      contexts = [];
      deps = {
        world,
        player: new StubPlayer(),
        audio: { play: vi.fn(), setListener: () => {}, setMuted: () => {}, isMuted: () => false } as unknown as AudioBus,
        state,
        log: (level, message) => logs.push({ level, message }),
        setSpawnPoint: () => {},
        getSpawnPoint: () => ({ x: 0, y: 0, z: 0 }),
        getTime: () => 0
      };
      deps.playerApi = createPlayerApi(deps);
    });

    afterEach(() => {
      for (const ctx of contexts) ctx.dispose();
      world.clear();
      state.dispose();
    });

    it('supports Folder vs Model, canQuery raycast skip, attributes, and CollectionService tags', async () => {
      world.spawn(part('skip_me', { position: { x: 0, y: 5, z: 0 }, canQuery: false }));
      world.spawn(part('hit_me', { position: { x: 0, y: 0, z: 0 }, canQuery: true, tags: ['Target'] }));
      const host = world.spawn(part('host', { position: { x: 0, y: 20, z: 0 } }));

      const script = `
        local folder = Instance.new("Folder", { Name = "Rooms" })
        local model = Instance.new("Model", { Name = "House" })
        print("folder_is_folder:" .. tostring(folder:IsA("Folder")))
        print("folder_is_model:" .. tostring(folder:IsA("Model")))
        print("model_is_model:" .. tostring(model:IsA("Model")))

        local hit = world:Raycast(Vector3.new(0, 10, 0), Vector3.new(0, -20, 0))
        print("ray_hit:" .. (hit and hit.Instance.Name or "none"))

        local changed = 0
        host = script.Parent
        host:GetAttributeChangedSignal("RoomId"):Connect(function() changed = changed + 1 end)
        host:SetAttribute("RoomId", "Slot7")
        host:SetAttribute("Floor", 3)
        print("attr:" .. tostring(host:GetAttribute("RoomId")) .. ":" .. tostring(host:GetAttribute("Floor")) .. ":" .. tostring(changed))

        local addedName = ""
        CollectionService:GetInstanceAddedSignal("Interactive"):Connect(function(inst)
          addedName = inst.Name
        end)
        CollectionService:AddTag(host, "Interactive")
        local tagged = CollectionService:GetTagged("Interactive")
        print("tags:" .. tostring(#tagged) .. ":" .. addedName .. ":" .. tostring(CollectionService:HasTag(host, "Interactive")))

        host.Transparency = 0.4
        host.CastShadow = false
        print("props:" .. string.format("%.1f", host.Transparency) .. ":" .. tostring(host.CastShadow))
      `;

      const ctx = new ScriptContext({ node: host, code: script, deps });
      contexts.push(ctx);
      await ctx.start();

      const errors = logs.filter((l) => l.level === 'error');
      expect(errors).toEqual([]);
      const msgs = logs.map((l) => l.message);
      expect(msgs).toContain('folder_is_folder:true');
      expect(msgs).toContain('folder_is_model:false');
      expect(msgs).toContain('model_is_model:true');
      expect(msgs).toContain('ray_hit:hit_me');
      expect(msgs).toContain('attr:Slot7:3:1');
      expect(msgs).toContain('tags:1:host:true');
      expect(msgs).toContain('props:0.4:false');
    });
  });
});
