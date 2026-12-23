import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { collectSpawnPoints, resolveSpawnPoint } from '../src/engine/scene/spawnResolver';
import { buildPartRigidBody } from '../src/engine/scene/sceneBodies';
import { PhysicsWorld } from '../src/engine/physics';
import { buildTerrainBodies } from '../src/engine/studio/terrainBodies';
import { sampleTerrainWorld } from '../src/engine/studio/terrainWaterAndPhysics';

const file = readFileSync(new URL('../../examples/Lantern-Cove.mochi', import.meta.url), 'utf8');
const objects = parseManifestObjects(file);
const terrain = objects.find(o => o.type === 'terrain')!;

describe('Lantern Cove project', () => {
  it('has an unobstructed start and separates the pool from the ocean', () => {
    expect(terrain.terrain).toEqual(JSON.parse(file).objects[0].terrain);
    expect(objects.filter(o => o.type === 'coin')).toHaveLength(6);
    const start = resolveSpawnPoint(collectSpawnPoints(objects));
    const landing = sampleTerrainWorld(terrain, start.x, start.z);
    expect(landing.waterY).toBeNull();
    expect(landing.groundY).toBeCloseTo(0);
    expect(start.y).toBeGreaterThan(landing.groundY);
    expect(sampleTerrainWorld(terrain, -1, -21).waterY).toBeCloseTo(-.6);
    expect(sampleTerrainWorld(terrain, 4, 0).waterY).toBeCloseTo(-2.65);
  });

  it.each(['raw','prefixed'] as const)('checks the bridge, cave and token path with %s body IDs', strategy => {
    const world = new PhysicsWorld();
    for (const body of buildTerrainBodies(terrain)) world.addBody(body);
    for (const part of objects) {
      if (!part.canCollide || part === terrain) continue;
      const body = buildPartRigidBody(part, strategy);
      if (body) world.addBody(body);
    }
    for (const plank of objects.filter(o => o.name.startsWith('Bridge plank'))) {
      const {x,z} = plank.position;
      const hit = world.raycast({x,y:2,z}, {x:0,y:-1,z:0}, 4);
      expect(hit.hit).toBe(true);
      expect(hit.point.y).toBeCloseTo(.18,2);
    }
    for (const token of objects.filter(o => o.type === 'coin')) {
      const {x,y,z} = token.position;
      const support = world.raycast({x,y,z}, {x:0,y:-1,z:0}, 2.5);
      expect(support.hit).toBe(true);
      expect(Math.abs(support.point.y)).toBeLessThan(.3);
    }
    const centre = {x:-17,y:2,z:17};
    const roof = world.raycast(centre, {x:0,y:1,z:0}, 10);
    expect(roof.hit).toBe(true);
    expect(roof.point.y).toBeCloseTo(6,1);
    expect(world.raycast(centre,{x:1,y:0,z:0},10).hit).toBe(false);
  });
});
