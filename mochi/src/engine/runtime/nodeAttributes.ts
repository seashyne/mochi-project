// Extended M21 Lua node properties: Transparency, CanQuery, CastShadow, CanCollide,
// GetAttribute / SetAttribute / GetAttributes / GetAttributeChangedSignal, and
// CollectionService tag bindings.

import * as THREE from 'three';
import type { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias, lastFunction } from './luaProxyUtils';
import { notifyChanged } from './nodeSignals';
import { clampTransparency } from '../scene/runtimeMaterial';

type AttrListener = () => void;
const attrListeners = new WeakMap<LiveNode, Map<string, Set<AttrListener>>>();

function emitAttributeChanged(node: LiveNode, name: string): void {
  const map = attrListeners.get(node);
  const set = map?.get(name);
  if (!set) return;
  for (const fn of [...set]) {
    try {
      fn();
    } catch (err) {
      node.onError?.(err);
    }
  }
}

function addAttributeListener(node: LiveNode, name: string, fn: AttrListener): () => void {
  let map = attrListeners.get(node);
  if (!map) {
    map = new Map();
    attrListeners.set(node, map);
  }
  let set = map.get(name);
  if (!set) {
    set = new Set();
    map.set(name, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

function applyMeshTransparency(mesh: THREE.Object3D, transparency: number): void {
  const opacity = Math.max(0, Math.min(1, 1 - transparency));
  const transparent = transparency > 0;
  mesh.traverse((child) => {
    const target = child as THREE.Mesh;
    if (!target.isMesh) return;
    const mat = target.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const item of list) {
      item.transparent = transparent || item.opacity < 1;
      item.opacity = opacity;
      item.depthWrite = opacity >= 0.99;
      item.needsUpdate = true;
    }
  });
}

function applyMeshCastShadow(mesh: THREE.Object3D, castShadow: boolean): void {
  mesh.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = castShadow;
    }
  });
}

function stripSelf(proxy: Record<string, unknown>, args: unknown[]): unknown[] {
  return args[0] === proxy ? args.slice(1) : args;
}

export function attachNodeAttributes(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps
): void {
  defineAlias(
    proxy,
    ['transparency', 'Transparency'],
    () => clampTransparency(node.def.transparency),
    (value) => {
      const next = clampTransparency(Number(value));
      node.def.transparency = next;
      applyMeshTransparency(node.mesh, next);
      notifyChanged(node, 'Transparency');
    }
  );

  defineAlias(
    proxy,
    ['canQuery', 'CanQuery'],
    () => node.def.canQuery !== false,
    (value) => {
      const next = Boolean(value);
      node.def.canQuery = next;
      if (node.body) node.body.canQuery = next;
      notifyChanged(node, 'CanQuery');
    }
  );

  defineAlias(
    proxy,
    ['castShadow', 'CastShadow'],
    () => node.def.castShadow !== false,
    (value) => {
      const next = Boolean(value);
      node.def.castShadow = next;
      applyMeshCastShadow(node.mesh, next);
      notifyChanged(node, 'CastShadow');
    }
  );

  defineAlias(
    proxy,
    ['canCollide', 'CanCollide'],
    () => node.def.canCollide !== false,
    (value) => {
      const next = Boolean(value);
      node.def.canCollide = next;
      const inherentTrigger =
        node.def.type === 'coin' || node.def.type === 'jump_pad' || node.def.type === 'hazard';
      if (node.body && !inherentTrigger) {
        node.body.isPassThrough = !next;
      }
      notifyChanged(node, 'CanCollide');
    }
  );

  proxy.GetAttribute = (...raw: unknown[]) => {
    const [name] = stripSelf(proxy, raw);
    const key = String(name ?? '');
    if (!key || !node.def.attributes) return undefined;
    return node.def.attributes[key];
  };

  proxy.SetAttribute = (...raw: unknown[]) => {
    const [name, value] = stripSelf(proxy, raw);
    const key = String(name ?? '');
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    if (!node.def.attributes) node.def.attributes = {};
    if (value === undefined || value === null) {
      delete node.def.attributes[key];
    } else if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      node.def.attributes[key] = value;
    } else {
      node.def.attributes[key] = String(value);
    }
    emitAttributeChanged(node, key);
  };

  proxy.GetAttributes = () => ({ ...(node.def.attributes ?? {}) });

  proxy.GetAttributeChangedSignal = (...raw: unknown[]) => {
    const [name] = stripSelf(proxy, raw);
    const key = String(name ?? '');
    return {
      Connect: (...args: unknown[]) => {
        const handler = lastFunction(args);
        if (!handler) return { Disconnect: () => undefined };
        const disconnect = addAttributeListener(node, key, handler as AttrListener);
        return { Disconnect: disconnect };
      }
    };
  };

  proxy.AddTag = (...raw: unknown[]) => {
    const [tag] = stripSelf(proxy, raw);
    const text = String(tag ?? '').trim();
    if (!text) return;
    if (!node.def.tags) node.def.tags = [];
    if (!node.def.tags.includes(text)) node.def.tags.push(text);
    deps.world.collectionService.addTag(node.id, text);
  };

  proxy.RemoveTag = (...raw: unknown[]) => {
    const [tag] = stripSelf(proxy, raw);
    const text = String(tag ?? '').trim();
    if (!text) return;
    if (node.def.tags) node.def.tags = node.def.tags.filter((t) => t !== text);
    deps.world.collectionService.removeTag(node.id, text);
  };

  proxy.HasTag = (...raw: unknown[]) => {
    const [tag] = stripSelf(proxy, raw);
    return deps.world.collectionService.hasTag(node.id, String(tag ?? ''));
  };

  proxy.GetTags = () => deps.world.collectionService.getTags(node.id);
}

export function createCollectionServiceApi(
  deps: RuntimeApiDeps,
  resolveNode: (value: unknown) => LiveNode | undefined,
  wrapNode: (node: LiveNode) => Record<string, unknown>
): Record<string, unknown> {
  const api: Record<string, unknown> = {};
  const argsOf = (raw: unknown[]): unknown[] => (raw[0] === api ? raw.slice(1) : raw);
  const cs = deps.world.collectionService;

  api.AddTag = (...raw: unknown[]) => {
    const [inst, tag] = argsOf(raw);
    const node = resolveNode(inst);
    const text = String(tag ?? '').trim();
    if (!node || !text) return;
    if (!node.def.tags) node.def.tags = [];
    if (!node.def.tags.includes(text)) node.def.tags.push(text);
    cs.addTag(node.id, text);
  };

  api.RemoveTag = (...raw: unknown[]) => {
    const [inst, tag] = argsOf(raw);
    const node = resolveNode(inst);
    const text = String(tag ?? '').trim();
    if (!node || !text) return;
    if (node.def.tags) node.def.tags = node.def.tags.filter((t) => t !== text);
    cs.removeTag(node.id, text);
  };

  api.HasTag = (...raw: unknown[]) => {
    const [inst, tag] = argsOf(raw);
    const node = resolveNode(inst);
    return node ? cs.hasTag(node.id, String(tag ?? '')) : false;
  };

  api.GetTags = (...raw: unknown[]) => {
    const [inst] = argsOf(raw);
    const node = resolveNode(inst);
    return node ? cs.getTags(node.id) : [];
  };

  api.GetTagged = (...raw: unknown[]) => {
    const [tag] = argsOf(raw);
    const ids = cs.getTagged(String(tag ?? ''));
    const nodes: Record<string, unknown>[] = [];
    for (const id of ids) {
      const node = deps.world.get(id);
      if (node) nodes.push(wrapNode(node));
    }
    return nodes;
  };

  api.GetAllTags = () => cs.getAllTags();

  api.GetInstanceAddedSignal = (...raw: unknown[]) => {
    const [tag] = argsOf(raw);
    const key = String(tag ?? '');
    return {
      Connect: (...args: unknown[]) => {
        const handler = lastFunction(args);
        if (!handler) return { Disconnect: () => undefined };
        const disconnect = cs.onTagAdded(key, (id) => {
          const node = deps.world.get(id);
          if (node) (handler as (n: Record<string, unknown>) => void)(wrapNode(node));
        });
        return { Disconnect: disconnect };
      }
    };
  };

  api.GetInstanceRemovedSignal = (...raw: unknown[]) => {
    const [tag] = argsOf(raw);
    const key = String(tag ?? '');
    return {
      Connect: (...args: unknown[]) => {
        const handler = lastFunction(args);
        if (!handler) return { Disconnect: () => undefined };
        const disconnect = cs.onTagRemoved(key, (id) => {
          const node = deps.world.get(id);
          if (node) (handler as (n: Record<string, unknown>) => void)(wrapNode(node));
        });
        return { Disconnect: disconnect };
      }
    };
  };

  return api;
}
