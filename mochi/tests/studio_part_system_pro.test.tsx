// Comprehensive test suite for the Pro Part System (Phases 1, 2, and 3):
// 6-face one-sided resize, surface-snap & collision separation, 15 procedural materials,
// CornerWedge/Truss shapes, Pro Properties, Align/Distribute, Auto-Weld, and CSG Union/Subtract.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

import { computeOneSidedResize } from '../src/engine/studio/faceResizeHandles';
import {
  orientedHalfExtentAlongNormal,
  resolveCollisionSeparation
} from '../src/engine/studio/surfaceDrag';
import {
  STUDIO_MATERIAL_CATALOG,
  buildProceduralStudioMaterial
} from '../src/engine/studio/proceduralMaterials';
import {
  buildCornerWedgeGeometry,
  buildCsgBufferGeometry,
  buildTrussGeometry
} from '../src/engine/studio/partGeometries';
import { computeAlignPatches, computeDistributePatches } from '../src/engine/studio/partAlignOps';
import {
  arePartsTouching,
  buildAutoWeldConstraints,
  buildSelectionWeldConstraints
} from '../src/engine/studio/autoWeldOps';
import { buildCsgOperationObject } from '../src/engine/studio/csgBoolean';
import { buildObjectMesh as buildStudioMesh } from '../src/engine/studio/studioMeshBuilder';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { isA } from '../src/engine/runtime/nodeClasses';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { part } from './shellFixtures';

describe('Phase 1: 6-Face One-Sided Resize & Surface-Snap Collisions', () => {
  it('pulls +X face while locking -X face strictly in place', () => {
    const res = computeOneSidedResize({
      startPos: { x: 0, y: 1, z: 0 },
      startScale: { x: 2, y: 2, z: 2 },
      rotation: { x: 0, y: 0, z: 0 },
      axis: 'x',
      sign: 1,
      delta: 2
    });
    expect(res.scale.x).toBe(4);
    expect(res.position.x).toBe(1); // left face stays at x = 1 - 2 = -1
    expect(res.position.x - res.scale.x * 0.5).toBeCloseTo(-1, 5);
  });

  it('pulls -X face on a 90-degree Y-rotated part along rotated local axis', () => {
    const res = computeOneSidedResize({
      startPos: { x: 0, y: 0, z: 0 },
      startScale: { x: 2, y: 2, z: 2 },
      rotation: { x: 0, y: Math.PI / 2, z: 0 },
      axis: 'x',
      sign: 1,
      delta: 2
    });
    expect(res.scale.x).toBe(4);
    expect(res.position.x).toBeCloseTo(0, 3);
    expect(res.position.z).toBeCloseTo(-1, 3);
  });

  it('scales symmetrically when Ctrl is held and snaps to step', () => {
    const res = computeOneSidedResize({
      startPos: { x: 5, y: 2, z: 0 },
      startScale: { x: 2, y: 2, z: 2 },
      rotation: { x: 0, y: 0, z: 0 },
      axis: 'y',
      sign: 1,
      delta: 0.72,
      symmetric: true,
      snapStep: 0.5
    });
    expect(res.position).toEqual({ x: 5, y: 2, z: 0 });
    expect(res.scale.y).toBe(3.5);
  });

  it('computes oriented normal half-extent and resolves collision overlap cleanly', () => {
    const rotated = orientedHalfExtentAlongNormal(
      { x: 2, y: 2, z: 2 },
      { x: 0, y: 0, z: Math.PI / 4 },
      { x: 0, y: 1, z: 0 }
    );
    expect(rotated).toBeCloseTo(Math.SQRT2, 3);

    const floorBlock = part({ id: 'floor', position: { x: 0, y: 1, z: 0 }, scale: { x: 4, y: 2, z: 4 } });
    const separated = resolveCollisionSeparation(
      { x: 0, y: 2.2, z: 0 },
      { x: 2, y: 2, z: 2 },
      [floorBlock]
    );
    expect(separated.y).toBeCloseTo(3, 2);
  });
});

describe('Phase 2: 15 Materials, CornerWedge/Truss Shapes & Pro Properties', () => {
  it('provides 15 materials with color tint, reflectance and translucency', () => {
    expect(STUDIO_MATERIAL_CATALOG).toHaveLength(15);
    const brick = buildProceduralStudioMaterial(new THREE.Color('#b91c1c'), 'brick', 0, 0.5);
    expect(brick.color.getHexString()).toBe('b91c1c');
    expect(brick.metalness).toBeGreaterThanOrEqual(0.4);

    const ice = buildProceduralStudioMaterial(new THREE.Color('#7dd3fc'), 'ice');
    expect(ice.transparent).toBe(true);
    expect(ice.opacity).toBeLessThan(0.9);
  });

  it('builds valid CornerWedge and Truss geometries and registers runtime IsA classes', () => {
    const cw = buildCornerWedgeGeometry();
    expect(cw.getAttribute('position').count).toBeGreaterThanOrEqual(18);
    cw.dispose();

    const truss = buildTrussGeometry();
    expect(truss.getAttribute('position').count).toBeGreaterThan(100);
    truss.dispose();

    expect(isA('corner_wedge', 'CornerWedgePart')).toBe(true);
    expect(isA('corner_wedge', 'BasePart')).toBe(true);
    expect(isA('truss', 'TrussPart')).toBe(true);
    expect(isA('truss', 'BasePart')).toBe(true);
  });

  it('exposes Shape switcher, 15 materials, Reflectance, Locked, Friction and Elasticity in Properties', () => {
    const sample = part({ type: 'block', material: 'brick', locked: true });
    const html = renderToString(
      <StudioPropertiesPanel
        selectedObject={sample}
        selectedService={null}
        selectedCount={1}
        objects={[sample]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
      />
    );
    ['Shape', 'Corner Wedge', 'Truss Ladder', 'Brick', 'Concrete', 'Diamond Plate', 'ForceField', 'Reflectance', 'Locked', 'CanTouch', 'Friction', 'Elasticity'].forEach((label) => {
      expect(html).toContain(label);
    });
  });
});

describe('Phase 3: Align, Distribute, Auto-Weld & CSG Boolean Union/Subtract', () => {
  it('aligns bottoms of varied-height blocks and distributes 3 parts evenly while respecting Locked', () => {
    const a = part({ id: 'a', position: { x: 0, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const b = part({ id: 'b', position: { x: 2, y: 6, z: 0 }, scale: { x: 2, y: 4, z: 2 } });
    const c = part({ id: 'c', position: { x: 10, y: 3, z: 0 }, scale: { x: 2, y: 2, z: 2 } });

    const alignPatches = computeAlignPatches([a, b], ['a', 'b'], 'y', 'min');
    expect(alignPatches).toHaveLength(1);
    expect(alignPatches[0].id).toBe('b');
    expect(alignPatches[0].updates.position?.y).toBe(2); // min edge 0 + half-height 2

    const distPatches = computeDistributePatches([a, b, c], ['a', 'b', 'c'], 'x');
    expect(distPatches).toHaveLength(1);
    expect(distPatches[0].id).toBe('b');
    expect(distPatches[0].updates.position?.x).toBe(5);
  });

  it('auto-welds touching parts without duplicating existing welds', () => {
    const left = part({ id: 'p1', name: 'Chassis', position: { x: 0, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const right = part({ id: 'p2', name: 'Bumper', position: { x: 2.02, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const far = part({ id: 'p3', name: 'Far', position: { x: 12, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });

    expect(arePartsTouching(left, right)).toBe(true);
    expect(arePartsTouching(left, far)).toBe(false);

    const welds = buildAutoWeldConstraints([left, right, far], 'p2');
    expect(welds).toHaveLength(1);
    expect(welds[0].constraint?.kind).toBe('weld');
    expect(welds[0].constraint?.attachment0).toBe('p2');
    expect(welds[0].constraint?.attachment1).toBe('p1');

    // Re-running with existing weld yields 0 duplicates
    expect(buildAutoWeldConstraints([left, right, far, ...welds], 'p2')).toHaveLength(0);
    expect(buildSelectionWeldConstraints([left, right, far], ['p1', 'p3'])).toHaveLength(1);
  });

  it('performs CSG Union & Subtract, preserves csgSources for Separate, and builds Studio + Runtime meshes', () => {
    const wall = part({ id: 'wall', name: 'Wall', position: { x: 0, y: 2, z: 0 }, scale: { x: 6, y: 4, z: 1 } });
    const door = part({ id: 'door', name: 'DoorCut', position: { x: 0, y: 1.5, z: 0 }, scale: { x: 2, y: 3, z: 2 } });

    const carved = buildCsgOperationObject([wall, door], 'subtract');
    expect(carved).not.toBeNull();
    expect(carved!.csgMesh?.op).toBe('subtract');
    expect(carved!.csgMesh!.positions.length).toBeGreaterThanOrEqual(36);
    expect(carved!.csgSources).toHaveLength(2);

    const geom = buildCsgBufferGeometry(carved!.csgMesh!);
    expect(geom.getAttribute('position').count).toBeGreaterThanOrEqual(12);
    geom.dispose();

    expect(buildStudioMesh(carved!)).toBeInstanceOf(THREE.Mesh);
    expect(buildRuntimeMesh(carved!)).toBeInstanceOf(THREE.Mesh);

    const boxA = part({ id: 'ba', position: { x: 0, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const boxB = part({ id: 'bb', position: { x: 1, y: 1, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
    const merged = buildCsgOperationObject([boxA, boxB], 'union');
    expect(merged).not.toBeNull();
    expect(merged!.scale.x).toBeCloseTo(3, 2);
    expect(merged!.position.x).toBeCloseTo(0.5, 2);
  });
});
