// World / Workspace Lua proxy backed by the runtime registry, physics gravity,
// raycast queries, audio bus, spawn resolution, and optional camera bridge.

import { routeSound } from './audioRouting';
import { createRaycast } from './luaRaycast';
import { createCameraApi } from './luaCameraApi';
import { createLuaTerrainApi } from './luaTerrainApi';
import { RuntimeCameraController } from '../camera/cameraController';
import { resolveLuaClass } from './nodeFactory';
import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias } from './luaProxyUtils';
import { parseColor, readProp, RuntimeVec3, toVec3 } from './types';

function firstString(args: unknown[]): string | undefined {
  for (const arg of args) {
    if (typeof arg === 'string') return arg;
  }
  return undefined;
}

function parseClockHours(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return ((value % 24) + 24) % 24;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = /^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?$/.exec(trimmed);
    if (match) {
      const h = Number(match[1]);
      const m = match[2] ? Number(match[2]) : 0;
      const s = match[3] ? Number(match[3]) : 0;
      if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
        return (((h + m / 60 + s / 3600) % 24) + 24) % 24;
      }
    }
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) return ((numeric % 24) + 24) % 24;
  }
  return null;
}

export interface WorldApiHelpers {
  resolveNode: (value: unknown) => LiveNode | undefined;
  wrapNode: (node: LiveNode) => Record<string, unknown>;
}

/** World proxy backed by the runtime registry, physics gravity and audio bus. */
export function buildWorldApi(
  deps: RuntimeApiDeps,
  helpers: WorldApiHelpers
): Record<string, unknown> {
  const api: Record<string, unknown> = {};
  const stripSelf = (raw: unknown[]): unknown[] => (raw[0] === api ? raw.slice(1) : raw);

  api.Name = 'Workspace';
  api.ClassName = 'Workspace';
  api.__mochiContainer = 'Workspace';
  const cameraController = deps.camera ?? new RuntimeCameraController();
  deps.camera = cameraController;
  const cameraApi = createCameraApi(cameraController);
  defineAlias(api, ['CurrentCamera', 'currentCamera'], () => cameraApi, () => undefined);
  const terrainApi = createLuaTerrainApi(deps);
  defineAlias(api, ['Terrain', 'terrain'], () => terrainApi, () => undefined);

  api.playSound = (...args: unknown[]) => {
    const clean = stripSelf(args);
    const name = firstString(clean) ?? 'click';
    const position = clean.find((arg) => arg && typeof arg === 'object') as RuntimeVec3 | undefined;
    routeSound(deps.audio, name, position ? toVec3(position) : undefined);
    deps.log('info', `[Audio] ${name}`, 'world');
  };

  /** Warms the sample cache, so a first play is not silent. */
  api.loadSound = (...raw: unknown[]) => {
    const [source] = stripSelf(raw);
    const name = String(source ?? '');
    if (name) void deps.audio.loadSample(name);
  };

  api.Raycast = createRaycast(deps, helpers);

  api.createPart = (...raw: unknown[]) => {
    const [options] = stripSelf(raw);
    const className =
      firstString([
        readProp(options, 'className'),
        readProp(options, 'ClassName'),
        readProp(options, 'type'),
        readProp(options, 'Type')
      ]) ?? 'Part';
    const name = readProp(options, 'name') ?? readProp(options, 'Name');
    const position = readProp(options, 'position') ?? readProp(options, 'Position');
    const size = readProp(options, 'size') ?? readProp(options, 'Size');
    const color = readProp(options, 'color') ?? readProp(options, 'Color');
    const anchored = readProp(options, 'anchored') ?? readProp(options, 'Anchored');

    const node = deps.world.create({
      type: resolveLuaClass(className),
      name: name === undefined ? undefined : String(name),
      position: position ? toVec3(position) : undefined,
      scale: size ? toVec3(size, { x: 2, y: 2, z: 2 }) : undefined,
      color: color === undefined ? undefined : parseColor(color, '#6366f1'),
      anchored: anchored === undefined ? true : Boolean(anchored)
    });
    deps.log('info', `[World] Created ${className} "${node.name}"`, 'world');
    return helpers.wrapNode(node);
  };

  api.findPart = (...raw: unknown[]) => {
    const [name] = stripSelf(raw);
    const key = String(name ?? '');
    const node = deps.world.findByName(key);
    if (node) return helpers.wrapNode(node);
    if (key.toLowerCase() === 'terrain') return terrainApi;
    return undefined;
  };
  api.findFirstChild = api.findPart;
  api.FindFirstChild = api.findPart;
  api.__mochi_waitable = true;
  api.WaitForChild = (name: unknown) => {
    const child = deps.world.findDirectChild('workspace', name);
    if (child) return helpers.wrapNode(child);
    return name === 'Terrain' ? terrainApi : undefined;
  };
  api.getParts = () => deps.world.getAll().map((node) => helpers.wrapNode(node));
  api.GetChildren = () =>
    deps.world
      .getAll()
      .filter((node) => !node.parent)
      .map((node) => helpers.wrapNode(node));
  api.GetDescendants = api.getParts;
  api.getPartCount = () => deps.world.count();

  api.setGravity = (...raw: unknown[]) => {
    const args = stripSelf(raw);
    const vec =
      args[0] && typeof args[0] === 'object'
        ? toVec3(args[0])
        : toVec3({ x: args[0], y: args[1], z: args[2] });
    deps.world.setGravity(vec.x, vec.y, vec.z);
    deps.log('info', `[Physics] Gravity = (${vec.x}, ${vec.y}, ${vec.z})`, 'world');
  };
  api.getGravity = () => deps.world.getGravity();

  defineAlias(
    api,
    ['Gravity'],
    () => Math.abs(deps.world.getGravity().y),
    (value) => {
      const n = Number(value);
      if (Number.isFinite(n)) deps.world.setGravity(0, -Math.abs(n), 0);
    }
  );

  api.setSpawnPoint = (...raw: unknown[]) => {
    const [position] = stripSelf(raw);
    deps.setSpawnPoint(toVec3(position, deps.getSpawnPoint()));
    deps.log('info', '[World] Spawn point updated', 'world');
  };
  api.getSpawnPoint = () => deps.getSpawnPoint();
  api.getSpawnPoints = () => deps.world.getSpawnPoints();
  api.resolveSpawnPoint = (...raw: unknown[]) => {
    const [zone] = stripSelf(raw);
    return deps.world.resolveSpawnPoint(zone === undefined || zone === null ? undefined : String(zone));
  };
  api.getTime = () => deps.getTime();
  api.setTime = (...raw: unknown[]) => {
    const [value] = stripSelf(raw);
    const hours = parseClockHours(value);
    if (hours === null) return;
    if (deps.lightingApi) {
      deps.lightingApi.ClockTime = hours;
    }
    deps.log('info', `[World] Time set to ${hours.toFixed(2)}h`, 'world');
  };

  return api;
}
