// Service container proxies (`ReplicatedStorage`, `ServerStorage`, `StarterGui`, etc.)
// and ModuleScript resolution for `game:GetService(...)` and `require(...)`.

import type { StudioServiceId } from '../studio/services';
import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { preprocessLuau } from './luauPreprocessor';
import { findChild, isA } from './nodeClasses';

const SERVICE_NAME_TO_ID: Record<string, StudioServiceId> = {
  replicatedstorage: 'replicatedstorage',
  replicatedfirst: 'replicatedfirst',
  serverstorage: 'serverstorage',
  serverscriptservice: 'serverscriptservice',
  startergui: 'startergui',
  starterpack: 'starterpack',
  starterplayer: 'starterplayer',
  soundservice: 'soundservice',
  materialservice: 'materialservice',
  testservice: 'testservice'
};

const SERVICE_DISPLAY_NAME: Record<StudioServiceId, string> = {
  workspace: 'Workspace',
  players: 'Players',
  lighting: 'Lighting',
  sky: 'Sky',
  atmosphere: 'Atmosphere',
  materialservice: 'MaterialService',
  replicatedfirst: 'ReplicatedFirst',
  replicatedstorage: 'ReplicatedStorage',
  serverscriptservice: 'ServerScriptService',
  serverstorage: 'ServerStorage',
  startergui: 'StarterGui',
  starterpack: 'StarterPack',
  starterplayer: 'StarterPlayer',
  soundservice: 'SoundService',
  testservice: 'TestService'
};

const serviceOwner = new WeakMap<object, StudioServiceId>();

export function serviceIdFromLuaValue(value: unknown): StudioServiceId | undefined {
  if (!value || typeof value !== 'object') return undefined;
  // Folder and service wrappers retain the original host proxy for Parent writes.
  return serviceOwner.get(value) ?? serviceOwner.get((value as { __mochi_raw?: object }).__mochi_raw ?? value);
}

export interface ServiceHostHelpers {
  resolveNode: (value: unknown) => LiveNode | undefined;
  wrapNode: (node: LiveNode) => Record<string, unknown>;
}

function directServiceChildren(deps: RuntimeApiDeps, serviceId: StudioServiceId): LiveNode[] {
  return deps.world
    .getAll()
    .filter((node) => !node.parent && (node.def.serviceId ?? 'workspace') === serviceId);
}

function allServiceDescendants(deps: RuntimeApiDeps, serviceId: StudioServiceId): LiveNode[] {
  const out: LiveNode[] = [];
  const visit = (node: LiveNode) => {
    out.push(node);
    for (const child of node.children) visit(child);
  };
  for (const root of directServiceChildren(deps, serviceId)) visit(root);
  return out;
}

function createContainerServiceProxy(
  serviceId: StudioServiceId,
  deps: RuntimeApiDeps,
  helpers: ServiceHostHelpers
): Record<string, unknown> {
  const displayName = SERVICE_DISPLAY_NAME[serviceId] ?? serviceId;
  const proxy: Record<string, unknown> = {
    Name: displayName,
    ClassName: displayName,
    IsA: (className: unknown) => {
      const wanted = String(className ?? '').toLowerCase();
      return wanted === displayName.toLowerCase() || wanted === 'instance';
    },
    GetChildren: () => directServiceChildren(deps, serviceId).map((n) => helpers.wrapNode(n)),
    GetDescendants: () => allServiceDescendants(deps, serviceId).map((n) => helpers.wrapNode(n)),
    FindFirstChild: (name: unknown, recursive?: unknown) => {
      const needle = String(name ?? '').toLowerCase();
      const match = findChild(directServiceChildren(deps, serviceId), needle, Boolean(recursive));
      return match ? helpers.wrapNode(match) : undefined;
    },
    FindFirstChildOfClass: (className: unknown) => {
      const wanted = String(className ?? '');
      const match = directServiceChildren(deps, serviceId).find((n) => isA(n.def.type, wanted));
      return match ? helpers.wrapNode(match) : undefined;
    }
  };
  proxy.__mochi_waitable = true;
  proxy.WaitForChild = (name: unknown) => {
    const child = deps.world.findDirectChild(serviceId, name);
    return child ? helpers.wrapNode(child) : undefined;
  };
  proxy.findFirstChild = proxy.FindFirstChild;
  serviceOwner.set(proxy, serviceId);
  return proxy;
}

/** Builds `__mochi_get_service` and `__mochi_resolve_module` host hooks for one Lua VM. */
export function buildServiceHostGlobals(
  deps: RuntimeApiDeps,
  helpers: ServiceHostHelpers,
  namedServices: Record<string, Record<string, unknown>>
): Record<string, unknown> {
  const containerCache = new Map<StudioServiceId, Record<string, unknown>>();

  const getService = (rawName: unknown): Record<string, unknown> | undefined => {
    const key = String(rawName ?? '').trim();
    if (!key) return undefined;
    const direct = namedServices[key] ?? namedServices[key.toLowerCase()];
    if (direct) return direct;
    const serviceId = SERVICE_NAME_TO_ID[key.toLowerCase()];
    if (!serviceId) return undefined;
    let proxy = containerCache.get(serviceId);
    if (!proxy) {
      proxy = createContainerServiceProxy(serviceId, deps, helpers);
      containerCache.set(serviceId, proxy);
    }
    return proxy;
  };

  const resolveModule = (target: unknown): { id: string; name: string; code: string; source: string } | undefined => {
    let modNode: LiveNode | undefined;
    if (typeof target === 'string') {
      const needle = target.trim().toLowerCase();
      const modules = deps.world.findByType('module_script');
      modNode =
        modules.find((m) => (m.def.serviceId ?? 'workspace') === 'replicatedstorage' && m.name.toLowerCase() === needle) ??
        modules.find((m) => m.name.toLowerCase() === needle || m.id === target);
    } else {
      const resolved = helpers.resolveNode(target);
      if (resolved && resolved.type === 'module_script') modNode = resolved;
    }
    if (!modNode) return undefined;
    return {
      id: modNode.id,
      name: modNode.name,
      source: modNode.def.luaScript ?? '',
      get code() { return preprocessLuau(modNode.def.luaScript ?? ''); }
    };
  };

  return {
    __mochi_get_service: getService,
    __mochi_resolve_module: resolveModule
  };
}
