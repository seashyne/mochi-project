import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildMapKitObjects, getMapKitItem, MAP_KIT_CATALOG } from '../src/engine/studio/mapKitCatalog';
import { generateMapBlueprint, MAP_BLUEPRINTS } from '../src/engine/studio/mapBlueprints';
import {
  computeGroundDropY,
  evaluateMapReadiness,
  updateMapPlacementGhost
} from '../src/engine/studio/mapPlacement';
import {
  computeDropGroundUpdates,
  computeRotateSelection90Updates,
  computeSnapSelectionGridUpdates
} from '../src/engine/studio/mapLayoutOps';
import { createTerrainData } from '../src/engine/studio/terrainCodec';
import { StudioMapDesignerPanel } from '../src/components/studio/StudioMapDesignerPanel';
import { StudioMapMinimap } from '../src/components/studio/StudioMapMinimap';
import type { StudioObject } from '../src/engine/studio/types';

describe('Real 3D Map Designer & Level Builder', () => {
  it('stamps multi-part modular kit items as grouped models with exact yaw rotation', () => {
    expect(MAP_KIT_CATALOG.length).toBeGreaterThanOrEqual(16);
    const house = getMapKitItem('timber_house')!;
    expect(house).toBeDefined();

    const stamped = buildMapKitObjects(house, { x: 10, y: 2, z: -4 }, Math.PI / 2, 'test_house');
    expect(stamped[0].type).toBe('model');
    expect(stamped[0].position).toEqual({ x: 10, y: 2, z: -4 });
    expect(stamped.length).toBe(house.parts.length + 1);
    const children = stamped.slice(1);
    expect(children.every((c) => c.parentId === stamped[0].id)).toBe(true);
    expect(children.some((c) => c.type === 'light')).toBe(true);

    const campfire = buildMapKitObjects(getMapKitItem('campfire_fx')!, { x: 0, y: 0, z: 0 }, 0, 'test_camp');
    expect(campfire.some((c) => c.type === 'particle')).toBe(true);
    expect(campfire.some((c) => c.type === 'light')).toBe(true);
  });

  it('generates all 5 complete playable map blueprints with unique IDs and valid spawns', () => {
    expect(MAP_BLUEPRINTS.length).toBe(5);
    for (const meta of MAP_BLUEPRINTS) {
      const bp = generateMapBlueprint(meta.id);
      expect(bp.objects.length).toBeGreaterThan(8);
      const ids = new Set(bp.objects.map((o) => o.id));
      expect(ids.size).toBe(bp.objects.length);

      const readiness = evaluateMapReadiness(bp.objects);
      expect(readiness.playable).toBe(true);
      expect(readiness.hasSpawn).toBe(true);
      expect(readiness.hasGround).toBe(true);
      expect(Object.keys(bp.environmentPatch).length).toBeGreaterThan(0);
    }
  });

  it('computes accurate ground-drop Y over both sculpted terrain and platforms', () => {
    const terrainObj: StudioObject = {
      id: 't1', name: 'Terrain', type: 'terrain',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: '#4f9a4a', terrain: createTerrainData(16, 16)
    };
    const elevatedPlatform: StudioObject = {
      id: 'p1', name: 'Deck', type: 'platform',
      position: { x: 20, y: 5, z: 20 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 10, y: 1, z: 10 },
      color: '#334155'
    };
    const crateOnTerrain: StudioObject = {
      id: 'c1', name: 'Crate', type: 'block',
      position: { x: 0, y: 12, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 },
      color: '#92400e'
    };
    const crateOnDeck: StudioObject = {
      id: 'c2', name: 'DeckCrate', type: 'block',
      position: { x: 20, y: 12, z: 20 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 },
      color: '#92400e'
    };

    const yTerrain = computeGroundDropY(crateOnTerrain, [terrainObj, crateOnTerrain]);
    expect(yTerrain).toBeGreaterThan(1);

    const yDeck = computeGroundDropY(crateOnDeck, [elevatedPlatform, crateOnDeck]);
    expect(yDeck).toBeCloseTo(6.5, 2); // Deck top is 5 + 0.5 = 5.5; crate halfHeight is 1 => 6.5
  });

  it('mounts, updates, and disposes the 3D click-to-place ghost mesh cleanly', () => {
    const scene = new THREE.Scene();
    updateMapPlacementGhost(scene, { x: 4, y: 1, z: 8 }, { kitId: 'timber_house', gridSnap: 2, rotationDeg: 90 });
    const ghost = scene.getObjectByName('__mochi_map_placement_ghost');
    expect(ghost).toBeTruthy();
    expect(ghost!.position.x).toBe(4);
    expect(ghost!.position.z).toBe(8);
    expect(ghost!.rotation.y).toBeCloseTo(Math.PI / 2, 3);

    updateMapPlacementGhost(scene, null, null);
    expect(scene.getObjectByName('__mochi_map_placement_ghost')).toBeUndefined();
  });

  it('renders StudioMapDesignerPanel and 2D Blueprint Minimap via SSR', () => {
    const village = generateMapBlueprint('village_river');
    const noop = () => {};
    const htmlMini = renderToStaticMarkup(
      <StudioMapMinimap objects={village.objects} selectedIds={[village.objects[0].id]} onFocusWorldPoint={noop} />
    );
    expect(htmlMini).toContain('2D Blueprint');
    expect(htmlMini).toContain('Map Playable');
    expect(htmlMini).toContain('var(--studio-border-rgb)');
    expect(htmlMini).not.toContain('stroke="#ffffff"');

    const htmlPanel = renderToStaticMarkup(
      <StudioMapDesignerPanel
        objects={village.objects}
        selectedIds={[village.objects[0].id]}
        placement={{ kitId: 'timber_house', gridSnap: 4, rotationDeg: 270 }}
        onPlacementChange={noop}
        onGenerateBlueprint={noop}
        onDropSelectedToGround={noop}
        onRotateSelected90={noop}
        onSnapSelectedToGrid={noop}
        onFocusWorldPoint={noop}
      />
    );
    expect(htmlPanel).toContain('Map Designer');
    expect(htmlPanel).toContain('Click-to-Place Kit');
    expect(htmlPanel).toContain('Drop Ground');
    expect(htmlPanel).toContain('Snap 4m');
    expect(htmlPanel).toContain('<span>270</span>');
    expect(htmlPanel).toContain('Riverside Village');
    expect(htmlPanel).toContain('Neon Cyber City');
    expect(htmlPanel).toContain('Fortress Courtyard');
  });

  it('rotates, snaps, and drops grouped Model kits cohesively and prevents duplicate stamp IDs', () => {
    const house = getMapKitItem('timber_house')!;
    const a = buildMapKitObjects(house, { x: 1.3, y: 4, z: 2.7 }, 0);
    const b = buildMapKitObjects(house, { x: 1.3, y: 4, z: 2.7 }, 0);
    const idsA = new Set(a.map((o) => o.id));
    expect(b.every((o) => !idsA.has(o.id))).toBe(true);

    // Passing both parent Model and a child must not double-transform the child
    const backWall = a.find((o) => o.name === 'BackWall')!;
    const rotUpdates = computeRotateSelection90Updates(a, [a[0].id, backWall.id]);
    expect(rotUpdates).toHaveLength(a.length);
    const backWallPatch = rotUpdates.find((u) => u.id === backWall.id)!;
    // BackWall starts at offset (0, 2.25, -3.1) -> +90deg yaw maps dx=0,dz=-3.1 to x'=1.3-3.1=-1.8, z'=2.7
    expect(backWallPatch.updates.position!.x).toBeCloseTo(1.3 - 3.1, 2);
    expect(backWallPatch.updates.position!.z).toBeCloseTo(2.7, 2);

    const snapUpdates = computeSnapSelectionGridUpdates(a, [a[0].id], 2);
    const rootSnap = snapUpdates.find((u) => u.id === a[0].id)!;
    const childSnap = snapUpdates.find((u) => u.id === backWall.id)!;
    expect(rootSnap.updates.position!.x).toBe(2);
    expect(rootSnap.updates.position!.z).toBe(2);
    expect(childSnap.updates.position!.x).toBeCloseTo(backWall.position.x + 0.7, 2);
    expect(childSnap.updates.position!.z).toBeCloseTo(backWall.position.z - 0.7, 2);

    const dropUpdates = computeDropGroundUpdates(a, [a[0].id]);
    expect(dropUpdates).toHaveLength(a.length);
    expect(dropUpdates.find((u) => u.id === a[0].id)!.updates.position!.y).toBe(0);
  });
});
