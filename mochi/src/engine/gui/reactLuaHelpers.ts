import { readProp } from '../runtime/types';
import type { ReactRoot } from './reactLua';

export const FRAGMENT_TYPE = '__mochi_fragment__';

export const EVENT_PROPS = [
  'onClick', 'MouseButton1Click', 'Activated', 'onActivated',
  'MouseButton1Down', 'MouseButton1Up',
  'FocusLost', 'Focused', 'InputBegan', 'InputChanged', 'InputEnded',
  'Changed', 'MouseEnter', 'MouseLeave'
];

const CLICK_ALIASES = new Set(['onClick', 'MouseButton1Click', 'Activated', 'onActivated']);
const DIRECT_EVENT_SET = new Set(EVENT_PROPS);

/**
 * Resolves a React prop key into a GuiTreeStore event name, or null for non-event props.
 * Supports direct names (`MouseButton1Click`, `FocusLost`), `[React.Event.*]`, and `[React.Change.*]`.
 */
export function resolveGuiEventName(propKey: string): string | null {
  if (propKey.startsWith('__mochi_event:')) {
    const raw = propKey.slice('__mochi_event:'.length);
    return CLICK_ALIASES.has(raw) ? 'Click' : raw;
  }
  if (propKey.startsWith('__mochi_change:')) {
    const prop = propKey.slice('__mochi_change:'.length);
    return `Change:${prop}`;
  }
  if (!DIRECT_EVENT_SET.has(propKey)) return null;
  return CLICK_ALIASES.has(propKey) ? 'Click' : propKey;
}

export function isVNode(value: unknown): value is { type: unknown; props: Record<string, unknown>; children: unknown } {
  return Boolean(value) && typeof value === 'object' && readProp(value, 'type') !== undefined;
}

export function toArray(value: unknown): unknown[] {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value;
  const out: unknown[] = [];
  for (let index = 1; ; index += 1) {
    const item = readProp(value, String(index));
    if (item === undefined || item === null) break;
    out.push(item);
  }
  return out;
}

export function toDepsArray(value: unknown): unknown[] | undefined {
  if (value === undefined || value === null) return undefined;
  return toArray(value);
}

export interface ChildEntry {
  node: unknown;
  mapKey?: string;
}

function isSequentialIntegerKeys(keys: string[]): boolean {
  if (keys.length === 0) return true;
  for (let i = 0; i < keys.length; i += 1) {
    if (!keys.includes(String(i + 1))) return false;
  }
  return true;
}

/**
 * Extracts child entries from varargs arrays, nested arrays, or Roact-style keyed maps
 * (`{ Header = el1, Footer = el2 }`).
 */
export function extractChildEntries(raw: unknown): ChildEntry[] {
  if (raw === undefined || raw === null || typeof raw === 'boolean') return [];
  if (typeof raw === 'string' || typeof raw === 'number' || isVNode(raw)) {
    return [{ node: raw }];
  }
  if (Array.isArray(raw)) {
    const out: ChildEntry[] = [];
    for (const item of raw) out.push(...extractChildEntries(item));
    return out;
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 0) return [];
    if (isSequentialIntegerKeys(keys)) {
      const out: ChildEntry[] = [];
      for (let i = 1; i <= keys.length; i += 1) {
        out.push(...extractChildEntries(obj[String(i)]));
      }
      return out;
    }
    const out: ChildEntry[] = [];
    for (const key of keys) {
      const value = obj[key];
      if (value === undefined || value === null || typeof value === 'boolean') continue;
      if (isVNode(value) || typeof value === 'string' || typeof value === 'number') {
        out.push({ node: value, mapKey: key });
      } else {
        out.push(...extractChildEntries(value));
      }
    }
    return out;
  }
  return [];
}

export function sameDeps(a: unknown[] | undefined, b: unknown[] | undefined): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

export let activeRoot: ReactRoot | null = null;
export function setActiveRoot(root: ReactRoot | null): void { activeRoot = root; }

export const slotOwners = new Map<string, ReactRoot>();
export let rootSequence = 0;
export function getRootSequence(): number { return ++rootSequence; }

export function hookSlot(initial: unknown): { value: unknown; slot: string; initialized: boolean } {
  if (!activeRoot) return { value: initial, slot: '', initialized: false };
  return activeRoot.claimHook(initial);
}

export function getHookSlot(slot: string): unknown {
  return slotOwners.get(slot)?.readHook(slot);
}

export function setHookSlot(slot: string, value: unknown): void {
  slotOwners.get(slot)?.writeHook(slot, value);
}

export function setHookSlotSilent(slot: string, value: unknown): void {
  slotOwners.get(slot)?.writeHookSilent(slot, value);
}

export function bumpHookSlot(slot: string): void {
  slotOwners.get(slot)?.bumpHook(slot);
}

export function registerEffect(effect: unknown, deps: unknown): void {
  activeRoot?.claimEffect(effect, deps);
}
