import type { GuiTreeStore } from './guiStore';
import {
  activeRoot,
  getRootSequence,
  sameDeps,
  setActiveRoot,
  slotOwners,
  toDepsArray
} from './reactLuaHelpers';
import { Reconciler } from './reactReconciler';

export { Fragment } from './reactReconciler';
export { useGuiNode } from './reactHooks';

export {
  bumpHookSlot,
  getHookSlot,
  hookSlot,
  registerEffect,
  setHookSlot,
  setHookSlotSilent
} from './reactLuaHelpers';

export type ComponentFn = (props: Record<string, unknown>) => unknown;

export interface VNode {
  type: string | ComponentFn | symbol;
  props: Record<string, unknown>;
  children: unknown;
}

export interface HostVNode {
  type: string;
  props: Record<string, unknown>;
  children: HostVNode[];
  text: string;
  key?: string | number;
}

export interface Instance {
  type: string;
  id: string;
  props: Record<string, unknown>;
  children: Instance[];
  handlers: Map<string, () => void>;
  key?: string | number;
  ref?: unknown;
}

function clearRef(ref: unknown): void {
  if (typeof ref === 'function') (ref as (v: unknown) => void)(undefined);
  else if (ref && typeof ref === 'object') (ref as Record<string, unknown>).current = undefined;
}

export class ReactRoot {
  private trees: Instance[] = [];
  private element: VNode | null = null;
  private hooks = new Map<string, unknown>();
  private effects = new Map<string, { deps: unknown[] | undefined; cleanup?: () => void }>();
  private pendingEffects: { slot: string; effect: () => unknown; deps: unknown[] | undefined }[] = [];
  private visitedHooks = new Set<string>();
  private visitedEffects = new Set<string>();
  private readonly uid: number;
  private path = '';
  private cursor = 0;
  private rendering = false;
  private dirty = false;
  private reconciler: Reconciler;

  constructor(
    private readonly store: GuiTreeStore,
    private readonly parentId: string
  ) {
    this.uid = getRootSequence();
    this.reconciler = new Reconciler(store);
  }

  /** First mounted root instance (compatibility accessor; `trees` holds Fragment siblings). */
  get tree(): Instance | null {
    return this.trees[0] ?? null;
  }

  render(element: VNode | null): void {
    this.element = element;
    this.renderNow();
  }

  unmount(): void {
    for (const entry of this.effects.values()) entry.cleanup?.();
    this.effects.clear();
    for (const slot of this.hooks.keys()) slotOwners.delete(slot);
    this.hooks.clear();
    for (const tree of this.trees) this.destroy(tree);
    this.trees = [];
    this.element = null;
  }

  claimHook(initial: unknown): { value: unknown; slot: string; initialized: boolean } {
    const slot = `${this.uid}:${this.path}#${this.cursor}`;
    this.cursor += 1;
    this.visitedHooks.add(slot);
    const initialized = this.hooks.has(slot);
    if (!initialized) this.hooks.set(slot, initial);
    slotOwners.set(slot, this);
    return { value: this.hooks.get(slot), slot, initialized };
  }

  readHook(slot: string): unknown {
    return this.hooks.get(slot);
  }

  writeHook(slot: string, value: unknown): void {
    if (!slot) return;
    this.hooks.set(slot, value);
    this.schedule();
  }

  bumpHook(slot: string): void {
    if (!slot) return;
    this.schedule();
  }

  writeHookSilent(slot: string, value: unknown): void {
    if (!slot) return;
    this.hooks.set(slot, value);
  }

  claimEffect(effect: unknown, deps: unknown): void {
    if (typeof effect !== 'function') return;
    const slot = `${this.uid}:${this.path}#${this.cursor}`;
    this.cursor += 1;
    this.visitedEffects.add(slot);
    this.pendingEffects.push({
      slot,
      effect: effect as () => unknown,
      deps: toDepsArray(deps)
    });
  }

  private schedule(): void {
    this.dirty = true;
    if (!this.rendering) this.renderNow();
  }

  private renderNow(): void {
    if (this.rendering) {
      this.dirty = true;
      return;
    }
    this.rendering = true;
    const previous = activeRoot;
    setActiveRoot(this);
    try {
      do {
        this.dirty = false;
        this.cursor = 0;
        this.pendingEffects = [];
        this.visitedHooks = new Set();
        this.visitedEffects = new Set();

        const host = this.reconciler.expand(this.element, '', (vnode, path) => {
          const savedPath = this.path;
          const savedCursor = this.cursor;
          this.path = path;
          this.cursor = 0;
          try {
            return (vnode.type as ComponentFn)(vnode.props ?? {});
          } finally {
            this.path = savedPath;
            this.cursor = savedCursor;
          }
        });

        const nextHosts = !host ? [] : Array.isArray(host) ? host : [host];
        this.trees = this.reconciler.reconcileList(
          this.trees,
          nextHosts,
          this.parentId,
          (instance) => this.destroy(instance)
        );
        this.pruneStaleHooks();
        this.flushEffects();
      } while (this.dirty);
    } finally {
      setActiveRoot(previous);
      this.rendering = false;
    }
  }

  private pruneStaleHooks(): void {
    for (const [slot, entry] of [...this.effects.entries()]) {
      if (!this.visitedEffects.has(slot)) {
        entry.cleanup?.();
        this.effects.delete(slot);
      }
    }
    for (const slot of [...this.hooks.keys()]) {
      if (!this.visitedHooks.has(slot)) {
        this.hooks.delete(slot);
        slotOwners.delete(slot);
      }
    }
  }

  private flushEffects(): void {
    for (const pending of this.pendingEffects) {
      const previous = this.effects.get(pending.slot);
      if (previous && pending.deps !== undefined && sameDeps(previous.deps, pending.deps)) continue;
      previous?.cleanup?.();
      const cleanup = pending.effect();
      this.effects.set(pending.slot, {
        deps: pending.deps,
        cleanup: typeof cleanup === 'function' ? (cleanup as () => void) : undefined
      });
    }
    this.pendingEffects = [];
  }

  private destroy(instance: Instance): void {
    if (instance.ref) clearRef(instance.ref);
    for (const unsubscribe of instance.handlers.values()) unsubscribe();
    for (const child of instance.children) this.destroy(child);
    this.store.destroy(instance.id);
  }
}
