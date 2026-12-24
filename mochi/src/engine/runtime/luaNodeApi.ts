// Lua-facing proxies for live nodes, the local player and the world.
// Everything here is bound to real runtime objects — no logging stubs.

import { AudioBus } from './audioBus';
import { GameState } from './gameState';
import { LiveNode } from './liveNode';
import { defineAlias, lastFunction } from './luaProxyUtils';
import { attachNodeSignals, notifyChanged } from './nodeSignals';
import { rotationMatrix } from '../physics/oriented';
import { makeCFrameValue, readCFrameValue } from './cframeBridge';
import { attachMaterialProps } from './luaMaterialProps';
import { attachNodeAttributes } from './nodeAttributes';
import { findChild, isA, primaryClassName } from './nodeClasses';
import { attachNodePivot } from './nodePivot';
import { buildWorldApi } from './luaWorldApi';
import { attachWorldUiApi } from './luaWorldUiApi';
import { attachRemoteApi } from './luaRemoteApi';
import { attachGameplayNodeApi } from './luaGameplayNodeApi';
import { serviceIdFromLuaValue } from './luaServicesApi';

export { createPlayerApi } from './luaPlayerApi';
import { RuntimeWorld } from './objectRegistry';
import {
  parseColor,
  RuntimeLogSink,
  RuntimeNetworkAdapter,
  RuntimePlayerHandle,
  RuntimeVec3,
  toVec3
} from './types';

/** Drives the scene animation state graph from Lua. Absent on worlds without one. */
export interface AnimationBridge {
  setParameter: (name: string, value: boolean | number) => void;
  trigger: (name: string) => void;
  getState: () => string | null;
}

/** Scripted player movement through the pathfinder. Absent when not wired. */
export interface NavigationBridge {
  moveTo: (x: number, z: number, speed?: number) => boolean;
  stop: () => void;
  isMoving: () => boolean;
  reachedGoal?: () => boolean;
}

/** Scripted NPC movement. Keys are object ids or display names. */
export interface AgentBridge {
  moveTo: (key: string, x: number, z: number, speed?: number) => boolean;
  stop: (key: string) => void;
  isMoving: (key: string) => boolean;
  position: (key: string) => RuntimeVec3;
}

export interface RuntimeApiDeps {
  world: RuntimeWorld;
  player: RuntimePlayerHandle;
  audio: AudioBus;
  state: GameState;
  log: RuntimeLogSink;
  setSpawnPoint: (position: RuntimeVec3) => void;
  getSpawnPoint: () => RuntimeVec3;
  getTime: () => number;
  /** Shared player proxy so touch callbacks and `players.LocalPlayer` are identical. */
  playerApi?: Record<string, unknown>;
  /** Lets host APIs hand a Promise to the script's await (set by ScriptContext). */
  scheduleAwait?: (work: Promise<unknown>) => string;
  /** Present for networked sessions (published games); absent in offline playtest. */
  network?: RuntimeNetworkAdapter;
  /**
   * Animation state graph bridge. Looked up on every call rather than captured,
   * so the host can attach it after the world finishes loading.
   */
  animation?: AnimationBridge;
  navigation?: NavigationBridge;
  /** NPC steering. Looked up per call so the host can attach it late. */
  agents?: AgentBridge;
  /** Shared live Lighting service proxy across scripts in one session. */
  lightingApi?: Record<string, unknown>;
  /** Shared live camera controller powering `Workspace.CurrentCamera`. */
  camera?: import('../camera/cameraController').RuntimeCameraController;
  /** Shared live UserInputService powering `game:GetService("UserInputService")`. */
  inputService?: import('./userInputService').RuntimeUserInputService;
  /** Shared Backpack/Tool manager for StarterPack, hotbar and equip/activate events. */
  backpack?: import('./backpackRuntime').BackpackRuntime;
  /** Shared Seat/VehicleSeat runtime and active player CharacterPhysicsController. */
  seats?: import('./seatRuntime').SeatRuntime;
  controller?: import('../physics').CharacterPhysicsController;
  platformBridge?: import('./luaPlatformApi').PlatformBridgeCallbacks;
  onTerrainUpdated?: (obj: import('../studio/types').StudioObject) => void;
}

/** Maps a Lua userdata proxy back to the node it represents. */
const proxyOwner = new WeakMap<object, LiveNode>();

export function nodeFromLuaValue(value: unknown): LiveNode | undefined {
  if (!value || typeof value !== 'object') return undefined;
  // Folder and service wrappers retain the original host proxy for Parent writes.
  return proxyOwner.get(value) ?? proxyOwner.get((value as { __mochi_raw?: object }).__mochi_raw ?? value);
}

/** Re-exported so existing importers keep working; it lives in luaProxyUtils now. */
export { lastFunction };

function applyPosition(node: LiveNode, args: unknown[]): void {
  const first = args[0];
  if (first && typeof first === 'object') {
    const vec = toVec3(first);
    node.setPosition(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Position');
    return;
  }
  node.setPosition(Number(args[0]) || 0, Number(args[1]) || 0, Number(args[2]) || 0);
}

/** Builds (and caches) the Lua table representing one live node. */
export function createLuaNode(node: LiveNode, deps: RuntimeApiDeps): Record<string, unknown> {
  if (node.luaProxy) return node.luaProxy;

  const proxy: Record<string, unknown> = {};
  proxyOwner.set(proxy, node);
  // Stable object id. `agent.moveTo(script.parent.id, ...)` needs it because
  // display names are not guaranteed unique.
  proxy.id = node.id;

  defineAlias(proxy, ['name', 'Name'], () => node.name, (value) => {
    node.name = String(value ?? '');
    notifyChanged(node, 'Name');
  });
  defineAlias(proxy, ['type'], () => node.type, () => undefined);
  defineAlias(proxy, ['ClassName'], () => primaryClassName(node.type), () => undefined);
  defineAlias(proxy, ['position', 'Position'], () => node.position, (value) => {
    const vec = toVec3(value);
    node.setPosition(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Position');
  });
  defineAlias(proxy, ['rotation', 'Rotation'], () => node.rotation, (value) => {
    const vec = toVec3(value);
    node.setRotation(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Rotation');
  });
  defineAlias(proxy, ['size', 'Size', 'scale', 'Scale'], () => node.scale, (value) => {
    const vec = toVec3(value, { x: 1, y: 1, z: 1 });
    node.setScale(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Size');
  });
  defineAlias(proxy, ['visible', 'Visible'], () => node.visible, (value) => {
    node.setVisible(Boolean(value));
    notifyChanged(node, 'Visible');
  });
  defineAlias(proxy, ['anchored', 'Anchored'], () => node.anchored, (value) => {
    node.anchored = Boolean(value);
    notifyChanged(node, 'Anchored');
  });
  defineAlias(proxy, ['color', 'Color'], () => node.def.color, (value) => {
    node.setColor(parseColor(value, node.def.color));
    notifyChanged(node, 'Color');
  });
  defineAlias(
    proxy,
    ['parent', 'Parent'],
    () => (node.parent ? createLuaNode(node.parent, deps) : undefined),
    (value) => {
      const parent = nodeFromLuaValue(value);
      if (parent) {
        deps.world.setParent(node.id, parent.id);
        return;
      }
      const svcId = serviceIdFromLuaValue(value);
      if (svcId) {
        deps.world.setParent(node.id, null);
        node.def.serviceId = svcId;
        return;
      }
      deps.world.setParent(node.id, null);
    }
  );

  attachNodeSignals(proxy, node);

  proxy.setVisible = (value: unknown) => {
    node.setVisible(Boolean(value));
    notifyChanged(node, 'Visible');
  };
  proxy.setPosition = (...args: unknown[]) => {
    applyPosition(node, args);
    notifyChanged(node, 'Position');
  };
  proxy.setRotation = (...args: unknown[]) => {
    const vec = toVec3(args[0] && typeof args[0] === 'object' ? args[0] : { x: args[0], y: args[1], z: args[2] });
    node.setRotation(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Rotation');
  };
  proxy.setScale = (...args: unknown[]) => {
    const vec = toVec3(args[0] && typeof args[0] === 'object' ? args[0] : { x: args[0], y: args[1], z: args[2] }, { x: 1, y: 1, z: 1 });
    node.setScale(vec.x, vec.y, vec.z);
    notifyChanged(node, 'Size');
  };
  proxy.setColor = (value: unknown) => {
    node.setColor(parseColor(value, node.def.color));
    notifyChanged(node, 'Color');
  };
  defineAlias(
    proxy,
    ['CFrame'],
    () => makeCFrameValue(node.position, rotationMatrix(node.rotation)),
    (value) => {
      const parsed = readCFrameValue(value);
      if (!parsed) return;
      node.setPosition(parsed.position.x, parsed.position.y, parsed.position.z);
      node.setRotation(parsed.rotation.x, parsed.rotation.y, parsed.rotation.z);
    }
  );
  attachMaterialProps(proxy, node, deps);
  attachNodeAttributes(proxy, node, deps);
  attachNodePivot(proxy, node, {
    world: deps.world,
    wrapNode: (n) => createLuaNode(n, deps),
    resolveNode: nodeFromLuaValue
  });

  proxy.rotateY = (degrees: unknown) => {
    const radians = ((Number(degrees) || 0) * Math.PI) / 180;
    node.setRotation(node.rotation.x, node.rotation.y + radians, node.rotation.z);
  };
  proxy.setVelocity = (x: unknown, y: unknown, z: unknown) => node.setVelocity(Number(x) || 0, Number(y) || 0, Number(z) || 0);
  proxy.applyImpulse = (x: unknown, y: unknown, z: unknown) => node.applyImpulse(Number(x) || 0, Number(y) || 0, Number(z) || 0);
  proxy.Destroy = () => deps.world.destroy(node.id);
  proxy.destroy = () => deps.world.destroy(node.id);
  proxy.GetChildren = () => node.children.map((child) => createLuaNode(child, deps));
  proxy.FindFirstChild = (name: unknown, recursive?: unknown) => {
    const match = findChild(node.children, String(name ?? '').toLowerCase(), Boolean(recursive));
    return match ? createLuaNode(match, deps) : undefined;
  };
  proxy.FindFirstChildOfClass = (className: unknown) => {
    const match = node.children.find((child) => isA(child.def.type, String(className ?? '')));
    return match ? createLuaNode(match, deps) : undefined;
  };
  proxy.findFirstChild = proxy.FindFirstChild;
  // The Lua scheduler retries this exact, direct-child lookup on later ticks.
  proxy.__mochi_waitable = true;
  proxy.WaitForChild = (name: unknown) => {
    const child = node.children.find(item => item.name === name);
    return child ? createLuaNode(child, deps) : undefined;
  };
  proxy.IsA = (className: unknown) => isA(node.def.type, String(className ?? ''));

  if (node.type === 'module_script') {
    defineAlias(proxy, ['Source', 'source'], () => node.def.luaScript ?? '', (v) => {
      node.def.luaScript = String(v ?? '');
    });
  }

  node.luaProxy = proxy;
  attachWorldUiApi(proxy, node, deps, {
    resolveNode: nodeFromLuaValue,
    wrapNode: (n) => createLuaNode(n, deps)
  });
  attachRemoteApi(proxy, node, deps);
  attachGameplayNodeApi(proxy, node, deps, (n) => createLuaNode(n, deps));
  return proxy;
}

/** World proxy backed by the runtime registry, physics gravity and audio bus. */
export function createWorldApi(deps: RuntimeApiDeps): Record<string, unknown> {
  return buildWorldApi(deps, {
    resolveNode: nodeFromLuaValue,
    wrapNode: (node) => createLuaNode(node, deps)
  });
}
