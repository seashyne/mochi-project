// Reconciles React-Lua virtual trees against GuiTreeStore nodes with keyed
// identity preservation, Fragment flattening, refs, and per-event dispatch.

import {
  extractChildEntries,
  FRAGMENT_TYPE,
  isVNode,
  resolveGuiEventName,
  type ChildEntry
} from './reactLuaHelpers';
import { createGuiProxy } from '../runtime/luaGuiApi';
import type { GuiTreeStore } from './guiStore';
import type { HostVNode, Instance, VNode } from './reactLua';
import { isGuiClass } from './guiTypes';

export const Fragment = Symbol('Fragment');

function isFragmentType(type: unknown): boolean {
  return type === Fragment || type === FRAGMENT_TYPE;
}

function readKey(props: Record<string, unknown> | undefined, mapKey?: string): string | number | undefined {
  const propKey = props?.key;
  if (typeof propKey === 'string' || typeof propKey === 'number') return propKey;
  return mapKey;
}

function assignRef(ref: unknown, value: unknown): void {
  if (typeof ref === 'function') {
    (ref as (v: unknown) => void)(value);
  } else if (ref && typeof ref === 'object') {
    (ref as Record<string, unknown>).current = value;
  }
}

export class Reconciler {
  constructor(private readonly store: GuiTreeStore) {}

  expand(
    node: unknown,
    path: string,
    renderComponent: (vnode: VNode, path: string) => unknown,
    inheritedKey?: string | number
  ): HostVNode | HostVNode[] | null {
    if (!isVNode(node)) return null;
    const vnode = node as VNode;
    const rawProps = (vnode.props ?? {}) as Record<string, unknown>;
    const ownKey = readKey(rawProps, typeof inheritedKey === 'string' ? inheritedKey : undefined) ?? inheritedKey;

    if (isFragmentType(vnode.type)) {
      const entries = this.collectChildren(vnode);
      const expanded: HostVNode[] = [];
      entries.forEach((entry, index) => {
        const childProps = isVNode(entry.node) ? (entry.node.props as Record<string, unknown> | undefined) : undefined;
        const childKey = readKey(childProps, entry.mapKey);
        const seg = childKey !== undefined ? `k:${childKey}` : String(index);
        const res = this.expand(entry.node, `${path}/f:${seg}`, renderComponent, childKey);
        if (Array.isArray(res)) expanded.push(...res);
        else if (res) expanded.push(res);
      });
      return expanded;
    }

    if (typeof vnode.type === 'function') {
      const rendered = renderComponent(vnode, path);
      const res = this.expand(rendered, path, renderComponent);
      if (ownKey === undefined || !res) return res;
      if (Array.isArray(res)) {
        return res.map((item, idx) => ({
          ...item,
          key: item.key !== undefined ? `${ownKey}::${item.key}` : `${ownKey}::${idx}`
        }));
      }
      return res.key === undefined ? { ...res, key: ownKey } : res;
    }

    const text: string[] = [];
    const children: HostVNode[] = [];
    const entries = this.collectChildren(vnode);
    entries.forEach((entry, index) => {
      if (typeof entry.node === 'string' || typeof entry.node === 'number') {
        text.push(String(entry.node));
        return;
      }
      const childProps = isVNode(entry.node) ? (entry.node.props as Record<string, unknown> | undefined) : undefined;
      const childKey = readKey(childProps, entry.mapKey);
      const seg = childKey !== undefined ? `k:${childKey}` : String(index);
      const expanded = this.expand(entry.node, `${path}/${seg}`, renderComponent, childKey);
      if (Array.isArray(expanded)) children.push(...expanded);
      else if (expanded) children.push(expanded);
    });

    const props: Record<string, unknown> =
      typeof inheritedKey === 'string' && rawProps.Name === undefined && rawProps.name === undefined
        ? { ...rawProps, Name: inheritedKey }
        : rawProps;
    return { type: String(vnode.type), props, children, text: text.join(''), key: ownKey };
  }

  reconcileList(
    prevList: Instance[],
    nextVNodes: HostVNode[],
    parentId: string,
    destroy: (instance: Instance) => void
  ): Instance[] {
    const prevByKey = new Map<string, Instance>();
    const prevUnkeyed: Instance[] = [];
    for (const inst of prevList) {
      if (inst.key !== undefined) prevByKey.set(String(inst.key), inst);
      else prevUnkeyed.push(inst);
    }

    const used = new Set<Instance>();
    let unkeyedCursor = 0;
    const nextInstances: Instance[] = [];

    for (const vnode of nextVNodes) {
      let match: Instance | null = null;
      if (vnode.key !== undefined) {
        const candidate = prevByKey.get(String(vnode.key));
        if (candidate && !used.has(candidate)) match = candidate;
      } else {
        while (unkeyedCursor < prevUnkeyed.length && used.has(prevUnkeyed[unkeyedCursor])) {
          unkeyedCursor += 1;
        }
        match = prevUnkeyed[unkeyedCursor] ?? null;
        unkeyedCursor += 1;
      }

      if (match) used.add(match);
      const next = this.reconcile(match, vnode, parentId, destroy);
      if (next) {
        next.key = vnode.key;
        nextInstances.push(next);
      }
    }

    for (const old of prevList) {
      if (!used.has(old)) destroy(old);
    }

    this.store.reorderChildren(parentId, nextInstances.map((inst) => inst.id));
    return nextInstances;
  }

  reconcile(
    prev: Instance | null,
    vnode: HostVNode | null,
    parentId: string,
    destroy: (instance: Instance) => void
  ): Instance | null {
    if (!vnode) {
      if (prev) destroy(prev);
      return null;
    }

    if (prev && prev.type === vnode.type && prev.key === vnode.key) {
      this.applyProps(prev, vnode.props, vnode.text);
      prev.children = this.reconcileList(prev.children, vnode.children, prev.id, destroy);
      prev.props =
        vnode.text && vnode.props.Text === undefined
          ? { ...vnode.props, Text: vnode.text }
          : { ...vnode.props };
      return prev;
    }

    if (prev) destroy(prev);
    const instance = this.mountNode(vnode, parentId);
    if (instance) instance.key = vnode.key;
    return instance;
  }

  mountNode(vnode: HostVNode, parentId: string): Instance | null {
    if (!isGuiClass(vnode.type)) return null;
    const node = this.store.create(vnode.type);
    this.store.setParent(node.id, parentId);
    const instance: Instance = {
      type: vnode.type,
      id: node.id,
      props: {},
      children: [],
      handlers: new Map(),
      key: vnode.key
    };
    this.applyProps(instance, vnode.props, vnode.text);
    instance.props =
      vnode.text && vnode.props.Text === undefined
        ? { ...vnode.props, Text: vnode.text }
        : { ...vnode.props };
    vnode.children.forEach((child) => {
      const mounted = this.mountNode(child, node.id);
      if (mounted) instance.children.push(mounted);
    });
    return instance;
  }

  applyProps(instance: Instance, props: Record<string, unknown>, text: string): void {
    const node = this.store.get(instance.id);
    if (!node) return;
    const proxy = createGuiProxy(this.store, node);

    // Unsubscribe handlers removed since the last render.
    for (const [oldKey, unsub] of [...instance.handlers.entries()]) {
      if (props[oldKey] === undefined) {
        unsub();
        instance.handlers.delete(oldKey);
      }
    }

    // Update ref if changed.
    if (instance.ref !== props.ref) {
      if (instance.ref) assignRef(instance.ref, undefined);
      instance.ref = props.ref;
      if (props.ref) assignRef(props.ref, proxy);
    }

    for (const [key, value] of Object.entries(props)) {
      if (key === 'key' || key === 'children' || key === 'ref') continue;
      const eventName = resolveGuiEventName(key);
      if (eventName) {
        if (instance.props[key] === value) continue;
        instance.handlers.get(key)?.();
        if (typeof value === 'function') {
          const fn = value as (...args: unknown[]) => void;
          const unsub = this.store.on(instance.id, eventName, (...args: unknown[]) => fn(proxy, ...args));
          instance.handlers.set(key, unsub);
        } else {
          instance.handlers.delete(key);
        }
        continue;
      }
      if (instance.props[key] === value) continue;
      proxy[key] = value;
    }

    if (text && props.Text === undefined && instance.props.Text !== text) {
      proxy.Text = text;
    }
  }

  private collectChildren(vnode: VNode): ChildEntry[] {
    const raw = extractChildEntries(vnode.children);
    const entries =
      raw.length > 0
        ? raw
        : vnode.props && vnode.props.children !== undefined
          ? extractChildEntries(vnode.props.children)
          : [];
    const flattened: ChildEntry[] = [];
    for (const entry of entries) {
      if (isVNode(entry.node) && isFragmentType(entry.node.type)) {
        flattened.push(...this.collectChildren(entry.node as VNode));
      } else {
        flattened.push(entry);
      }
    }
    return flattened;
  }
}
