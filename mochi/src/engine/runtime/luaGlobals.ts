// Assembles the Lua globals a script sees: ui, Instance, Vector3/Color3, script.
// `task` and `wait` are defined by the Lua prelude (luaPrelude.ts), not here.
// ui.* writes go to the real HUD store; Instance.new really spawns nodes in the world.

import { defaultReactLuaStore } from '../lua/reactLuaBridge';
import { pickHudFont, pickHudSize } from '../lua/hudStyle';
import { LuaDialogueOptions } from '../lua/types';
import { createLuaNode, createPlayerApi, createWorldApi, nodeFromLuaValue, RuntimeApiDeps } from './luaNodeApi';
import { createCollectionServiceApi } from './nodeAttributes';
import { createLightingApi } from './luaLightingApi';
import { applyWorldUiInitProps } from './luaWorldUiApi';
import { buildServiceHostGlobals, serviceIdFromLuaValue } from './luaServicesApi';
import { createLuaValueConstructors } from './luaValueTypes';
import { RuntimeUserInputService } from './userInputService';
import { isGuiClass } from '../gui/guiTypes';
import { createGuiInstance } from './luaGuiApi';
import { createReactApi } from './luaReactApi';
import { createClientPlatformServices } from './luaPlatformApi';
import { resolveLuaClass } from './nodeFactory';
import { primaryClassName } from './nodeClasses';
import { LiveNode } from './liveNode';
import { parseColor, readProp, toVec3 } from './types';

function firstString(args: unknown[]): string | undefined {
  for (const arg of args) {
    if (typeof arg === 'string') return arg;
  }
  return undefined;
}

function toChoiceList(value: unknown): string[] | undefined {
  if (!value || typeof value !== 'object') return undefined;
  try {
    const list = Array.isArray(value) ? value : Object.values(value as Record<string, unknown>);
    const choices = list.filter((item) => typeof item === 'string').map(String);
    return choices.length > 0 ? choices : undefined;
  } catch {
    return undefined;
  }
}

/** UI proxy: notifications, leaderboard and the existing React dialogue/HUD store. */
export function createUiApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const api: Record<string, unknown> = {};
  api.showNotification = (message: unknown, duration: unknown) => {
    const text = String(message ?? '');
    deps.state.notify(text, Number(duration) || 2.4);
    deps.log('info', `[UI] ${text}`, 'ui');
  };
  api.setLeaderboard = (category: unknown, score: unknown) => {
    const label = String(category ?? 'Score');
    const value = Number(score) || 0;
    deps.state.setLeaderboard(label, value);
    deps.log('info', `[Leaderboard] ${label}: ${value}`, 'ui');
  };
  api.showDialogue = (options: unknown) => {
    const choiceHandler = readProp(options, 'onChoice');
    defaultReactLuaStore.showDialogue({
      speaker: readProp(options, 'speaker') ? String(readProp(options, 'speaker')) : undefined,
      text: String(readProp(options, 'text') ?? ''),
      avatar: readProp(options, 'avatar') ? String(readProp(options, 'avatar')) : undefined,
      choices: toChoiceList(readProp(options, 'choices')),
      onChoice: typeof choiceHandler === 'function' ? (choiceHandler as LuaDialogueOptions['onChoice']) : undefined
    });
  };
  api.hideDialogue = () => defaultReactLuaStore.hideDialogue();
  api.setHud = (id: unknown, element: unknown) => {
    defaultReactLuaStore.setHud(String(id), {
      title: readProp(element, 'title') ? String(readProp(element, 'title')) : String(id),
      value: readProp(element, 'value') as string | number | undefined,
      progress: typeof readProp(element, 'progress') === 'number' ? (readProp(element, 'progress') as number) : undefined,
      color: readProp(element, 'color') ? String(readProp(element, 'color')) : undefined,
      // Unknown values are ignored rather than thrown: a script should never crash
      // over a typo in a style hint.
      font: pickHudFont(readProp(element, 'font')),
      size: pickHudSize(readProp(element, 'size'))
    });
  };
  api.removeHud = (id: unknown) => defaultReactLuaStore.removeHud(String(id));
  return api;
}

/** `Instance.new("Part", parent, { ... })` — spawns a real node in the running world. */
export function createInstanceApi(deps: RuntimeApiDeps): Record<string, unknown> {
  return {
    new: (...args: unknown[]) => {
      const className = firstString(args) ?? 'Part';
      // A GUI class is not a world node: it belongs to the interface tree, and
      // spawning a part for it would put a box in the scene nobody asked for.
      if (isGuiClass(className)) return createGuiInstance(className, args);
      let parentNode: LiveNode | undefined;
      let parentServiceId: import('../studio/services').StudioServiceId | undefined;
      let props: unknown;
      for (const arg of args) {
        if (!arg || typeof arg !== 'object') continue;
        const candidate = nodeFromLuaValue(arg);
        if (candidate) { parentNode = candidate; continue; }
        const svcId = serviceIdFromLuaValue(arg);
        if (svcId) { parentServiceId = svcId; continue; }
        if (props === undefined) props = arg;
      }

      const nameRaw = readProp(props, 'Name') ?? readProp(props, 'name');
      const posRaw = readProp(props, 'Position') ?? readProp(props, 'position');
      const sizeRaw = readProp(props, 'Size') ?? readProp(props, 'size');
      const colorRaw = readProp(props, 'Color') ?? readProp(props, 'color');
      const anchoredRaw = readProp(props, 'Anchored') ?? readProp(props, 'anchored');
      const collideRaw = readProp(props, 'CanCollide') ?? readProp(props, 'canCollide');
      const queryRaw = readProp(props, 'CanQuery') ?? readProp(props, 'canQuery');
      const shadowRaw = readProp(props, 'CastShadow') ?? readProp(props, 'castShadow');
      const transRaw = readProp(props, 'Transparency') ?? readProp(props, 'transparency');

      const node = deps.world.create({
        type: resolveLuaClass(className),
        name: nameRaw === undefined ? undefined : String(nameRaw),
        position: posRaw === undefined ? undefined : toVec3(posRaw),
        scale: sizeRaw === undefined ? undefined : toVec3(sizeRaw, { x: 2, y: 2, z: 2 }),
        color: colorRaw === undefined ? undefined : parseColor(colorRaw),
        anchored: anchoredRaw === undefined ? undefined : Boolean(anchoredRaw),
        canCollide: collideRaw === undefined ? undefined : Boolean(collideRaw),
        canQuery: queryRaw === undefined ? undefined : Boolean(queryRaw),
        castShadow: shadowRaw === undefined ? undefined : Boolean(shadowRaw),
        transparency: transRaw === undefined ? undefined : Number(transRaw)
      });

      if (parentNode) deps.world.setParent(node.id, parentNode.id);
      else if (parentServiceId) node.def.serviceId = parentServiceId;
      deps.log('info', `[Instance] ${className} "${node.name}" created`, 'instance');
      const proxy = createLuaNode(node, deps);
      applyWorldUiInitProps(proxy, props, node.type);
      const sourceRaw = readProp(props, 'Source') ?? readProp(props, 'source');
      if (node.type === 'module_script' && sourceRaw !== undefined) {
        node.def.luaScript = String(sourceRaw);
      }
      return proxy;
    }
  };
}

/** `network` proxy: real RPC when a session is connected, inert otherwise. */
function createNetworkApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const adapter = deps.network;
  if (!adapter) {
    return {
      FireServer: () => undefined,
      fireServer: () => undefined,
      OnClientEvent: () => undefined,
      GetState: () => undefined,
      getState: () => undefined
    };
  }
  return {
    FireServer: (event: unknown, data?: unknown) => adapter.fireServer(String(event ?? ''), data),
    fireServer: (event: unknown, data?: unknown) => adapter.fireServer(String(event ?? ''), data),
    OnClientEvent: (...args: unknown[]) => {
      const event = firstString(args);
      const handler = [...args].reverse().find((arg) => typeof arg === 'function');
      if (!event || typeof handler !== 'function') return;
      adapter.onClientEvent(event, handler as (data: unknown) => void);
    },
    GetState: (key: unknown) => adapter.getState?.(String(key ?? '')),
    getState: (key: unknown) => adapter.getState?.(String(key ?? ''))
  };
}

/** Builds the full global table injected into one script context. */
/** `animation.*` drives the scene state graph. No-ops when the world ships none. */
export function createAnimationApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const bridge = () => deps.animation;

  return {
    setParameter: (name: unknown, value: unknown) => {
      const target = bridge();
      if (!target) return;
      if (typeof value === 'number') target.setParameter(String(name), value);
      else target.setParameter(String(name), Boolean(value));
    },
    setBool: (name: unknown, value: unknown) => {
      bridge()?.setParameter(String(name), Boolean(value));
    },
    setNumber: (name: unknown, value: unknown) => {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return;
      bridge()?.setParameter(String(name), numeric);
    },
    trigger: (name: unknown) => {
      bridge()?.trigger(String(name));
    },
    // wasmoon cannot return JS null (it probes .then) and a JS undefined yields
    // zero Lua values, which breaks `tostring(x)`. Empty string is the safe miss.
    getState: () => bridge()?.getState() ?? ''
  };
}

/** `agent.*` walks NPC objects. No-ops when the runtime has no agent support. */
export function createAgentApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const bridge = () => deps.agents;
  const key = (value: unknown) => String(value ?? '');

  return {
    moveTo: (id: unknown, x: unknown, z: unknown, speed?: unknown) => {
      const targetX = Number(x);
      const targetZ = Number(z);
      if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return false;
      const started = bridge()?.moveTo(key(id), targetX, targetZ, Number(speed)) ?? false;
      deps.log(
        'info',
        `[Nav] agent "${key(id)}" moveTo(${targetX}, ${targetZ}) ${started ? 'started' : 'unreachable'}`,
        'agent'
      );
      return started;
    },
    stop: (id: unknown) => bridge()?.stop(key(id)),
    isMoving: (id: unknown) => bridge()?.isMoving(key(id)) ?? false,
    // wasmoon cannot return null and undefined yields zero Lua values, so the
    // origin is the documented miss value; `agent.isMoving` is the real check.
    position: (id: unknown) => bridge()?.position(key(id)) ?? { x: 0, y: 0, z: 0 }
  };
}

export function buildRuntimeGlobals(node: LiveNode, deps: RuntimeApiDeps): Record<string, unknown> {
  const luaNode = createLuaNode(node, deps);
  const playerApi = deps.playerApi ?? createPlayerApi(deps);
  deps.playerApi = playerApi;
  const lightingApi = deps.lightingApi ?? createLightingApi();
  deps.lightingApi = lightingApi;
  const worldApi = createWorldApi(deps);
  const collectionApi = createCollectionServiceApi(deps, nodeFromLuaValue, (n) => createLuaNode(n, deps));
  const inputService = deps.inputService ?? new RuntimeUserInputService();
  deps.inputService = inputService;
  const inputApi = inputService.createLuaProxy();
  const playersApi = {
    Name: 'Players',
    ClassName: 'Players',
    getLocalPlayer: () => playerApi,
    GetPlayer: () => playerApi,
    GetPlayers: () => [playerApi],
    LocalPlayer: playerApi
  };
  const m30 = createClientPlatformServices(() => deps.platformBridge);
  const isDedicatedScriptNode = node.type === 'script' || node.type === 'local_script';
  const resolvedParentNode =
    isDedicatedScriptNode && node.def.parentId
      ? deps.world.get(node.def.parentId) ?? node
      : node;
  const scriptParentLua =
    resolvedParentNode === node ? luaNode : createLuaNode(resolvedParentNode, deps);

  return {
    script: {
      Name: node.name || 'Script',
      ClassName: primaryClassName(node.type),
      parent: scriptParentLua,
      Parent: scriptParentLua,
      onUpdate: scriptParentLua.onUpdate,
      Destroy: () => deps.world.destroy(node.id)
    },
    world: worldApi,
    Lighting: lightingApi,
    CollectionService: collectionApi,
    UserInputService: inputApi,
    BillingService: m30.billingService,
    MarketplaceService: m30.billingService,
    DataStoreService: m30.dataStoreService,
    MessagingService: m30.messagingService,
    TeleportService: m30.teleportService,
    ...buildServiceHostGlobals(
      deps,
      { resolveNode: nodeFromLuaValue, wrapNode: (n) => createLuaNode(n, deps) },
      {
        Workspace: worldApi,
        Players: playersApi,
        Lighting: lightingApi,
        CollectionService: collectionApi,
        UserInputService: inputApi,
        BillingService: m30.billingService,
        MarketplaceService: m30.billingService,
        DataStoreService: m30.dataStoreService,
        MessagingService: m30.messagingService,
        TeleportService: m30.teleportService
      }
    ),
    /** Epoch seconds for os.time(); the session clock is world.getTime(). */
    __mochi_wall_clock: () => Math.floor(Date.now() / 1000),
    ui: createUiApi(deps),
    Instance: createInstanceApi(deps),
    ...createReactApi(),
    network: createNetworkApi(deps),
    animation: createAnimationApi(deps),
    agent: createAgentApi(deps),
    player: playerApi,
    players: playersApi,
    ...createLuaValueConstructors(),
    toVector: (value: unknown) => toVec3(value)
  };
}
