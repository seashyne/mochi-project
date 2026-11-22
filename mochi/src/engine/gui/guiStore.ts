// The GUI tree: nodes, parenting, property writes, focus tracking, child ordering,
// and per-event dispatch (Click, InputBegan/Changed/Ended, FocusLost, Changed).

import { guiDefaults, isButtonClass, isDecorationClass, type GuiClass, type GuiNode } from './guiTypes';

type ClickHandler = () => void;
type EventHandler = (...args: unknown[]) => void;

const FIELD_TO_LUA_PROP: Partial<Record<keyof GuiNode, string>> = {
  name: 'Name',
  position: 'Position',
  size: 'Size',
  anchor: 'AnchorPoint',
  background: 'BackgroundColor3',
  backgroundTransparency: 'BackgroundTransparency',
  borderSize: 'BorderSizePixel',
  visible: 'Visible',
  zIndex: 'ZIndex',
  text: 'Text',
  textColor: 'TextColor3',
  textSize: 'TextSize',
  textScaled: 'TextScaled',
  textWrapped: 'TextWrapped',
  richText: 'RichText',
  font: 'Font',
  image: 'Image',
  imageColor: 'ImageColor3',
  canvasSize: 'CanvasSize',
  canvasPosition: 'CanvasPosition',
  placeholderText: 'PlaceholderText',
  clearTextOnFocus: 'ClearTextOnFocus',
  textEditable: 'TextEditable',
  strokeColor: 'Color',
  strokeTransparency: 'Transparency',
  thickness: 'Thickness',
  colorSequence: 'Color',
  transparencySequence: 'Transparency',
  rotation: 'Rotation',
  groupTransparency: 'GroupTransparency'
};

const POINTER_EVENTS = new Set([
  'Click', 'InputBegan', 'InputChanged', 'InputEnded',
  'MouseEnter', 'MouseLeave', 'MouseButton1Down', 'MouseButton1Up'
]);

export class GuiTreeStore {
  private nodes = new Map<string, GuiNode>();
  private events = new Map<string, Map<string, Set<EventHandler>>>();
  private listeners = new Set<() => void>();
  private nextId = 1;
  private revision = 0;
  private rootId = '';
  private focusedNodeId: string | null = null;

  constructor() {
    this.reset();
  }

  /** The root a ScreenGui hangs from. Created once, never destroyed by a script. */
  get playerGuiId(): string {
    return this.rootId;
  }

  /** Bumped on every change; the overlay reads it to know when to re-render. */
  get version(): number {
    return this.revision;
  }

  get(id: string): GuiNode | undefined {
    return this.nodes.get(id);
  }

  create(className: GuiClass, name?: string): GuiNode {
    const label = name?.trim() || `${className}_${this.nextId}`;
    const node: GuiNode = {
      ...guiDefaults(className, label),
      id: `gui_${this.nextId}`,
      parentId: null
    };
    this.nextId += 1;
    this.nodes.set(node.id, node);
    this.notify();
    return node;
  }

  /** Applies a patch, notifying and firing Changed / Change:<Prop> signals only on real diffs. */
  update(id: string, patch: Partial<GuiNode>): void {
    const node = this.nodes.get(id);
    if (!node) return;
    const changedKeys: (keyof GuiNode)[] = [];
    for (const key of Object.keys(patch) as (keyof GuiNode)[]) {
      const next = patch[key];
      if (next === undefined) continue;
      if (node[key] === next) continue;
      if (typeof next === 'object' && JSON.stringify(node[key]) === JSON.stringify(next)) continue;
      (node as unknown as Record<string, unknown>)[key] = next;
      changedKeys.push(key);
    }
    if (changedKeys.length === 0) return;
    this.notify();
    for (const key of changedKeys) {
      const luaProp = FIELD_TO_LUA_PROP[key];
      if (!luaProp) continue;
      this.fireRaw(id, 'Changed', luaProp);
      this.fireRaw(id, `Change:${luaProp}`, node[key]);
    }
  }

  /** Reparents a node; `null` detaches it. Prevents ancestor cycles. */
  setParent(id: string, parentId: string | null): void {
    const node = this.nodes.get(id);
    if (!node || id === this.rootId) return;

    if (parentId === null) {
      if (node.parentId === null) return;
      node.parentId = null;
      this.notify();
      return;
    }
    if (!this.nodes.has(parentId) || parentId === id) return;

    for (
      let cursor: GuiNode | undefined = this.nodes.get(parentId);
      cursor;
      cursor = cursor.parentId ? this.nodes.get(cursor.parentId) : undefined
    ) {
      if (cursor.id === id) return;
    }
    if (node.parentId === parentId) return;
    node.parentId = parentId;
    this.notify();
  }

  /** Reorders direct children of `parentId` to match `orderedIds` (for keyed React reconciliation). */
  reorderChildren(parentId: string, orderedIds: string[]): void {
    if (orderedIds.length <= 1) return;
    const current = this.childrenOf(parentId).map((child) => child.id);
    const orderedSet = new Set(orderedIds);
    const desired = [
      ...orderedIds.filter((id) => this.nodes.get(id)?.parentId === parentId),
      ...current.filter((id) => !orderedSet.has(id))
    ];
    if (desired.length === current.length && desired.every((id, idx) => id === current[idx])) return;

    for (const id of desired) {
      const entry = this.nodes.get(id);
      if (!entry) continue;
      this.nodes.delete(id);
      this.nodes.set(id, entry);
    }
    this.notify();
  }

  /** Removes a node and everything under it; handlers and focus go with them. */
  destroy(id: string): void {
    if (id === this.rootId || !this.nodes.has(id)) return;
    for (const child of this.childrenOf(id)) this.destroy(child.id);
    if (this.focusedNodeId === id) this.focusedNodeId = null;
    this.nodes.delete(id);
    this.events.delete(id);
    this.notify();
  }

  childOfClass(parentId: string, className: GuiClass): GuiNode | undefined {
    for (const node of this.nodes.values()) {
      if (node.parentId === parentId && node.className === className) return node;
    }
    return undefined;
  }

  childrenOf(parentId: string): GuiNode[] {
    const children: GuiNode[] = [];
    for (const node of this.nodes.values()) {
      if (node.parentId === parentId) children.push(node);
    }
    return children;
  }

  arrangedChildrenOf(parentId: string): GuiNode[] {
    const children = this.childrenOf(parentId).filter((node) => !isDecorationClass(node.className));
    const layout = this.childOfClass(parentId, 'UIListLayout') ?? this.childOfClass(parentId, 'UIGridLayout');
    if (!layout) return children;
    if (layout.sortOrder === 'Name') return [...children].sort((a, b) => a.name.localeCompare(b.name));
    return [...children].sort((a, b) => a.layoutOrder - b.layoutOrder);
  }

  roots(): GuiNode[] {
    return this.childrenOf(this.rootId);
  }

  setFocused(id: string | null): void {
    const next = id && this.nodes.has(id) ? id : null;
    if (this.focusedNodeId === next) return;
    this.focusedNodeId = next;
    this.notify();
  }

  getFocusedId(): string | null {
    return this.focusedNodeId;
  }

  isTextInputFocused(): boolean {
    if (!this.focusedNodeId) return false;
    const node = this.nodes.get(this.focusedNodeId);
    return Boolean(node && node.visible && node.className === 'TextBox');
  }

  hasPointerListeners(nodeId: string): boolean {
    const nodeEvents = this.events.get(nodeId);
    if (!nodeEvents) return false;
    for (const name of nodeEvents.keys()) {
      if (POINTER_EVENTS.has(name)) return true;
    }
    return false;
  }

  on(nodeId: string, eventName: string, handler: EventHandler): () => void {
    let nodeEvents = this.events.get(nodeId);
    if (!nodeEvents) {
      nodeEvents = new Map<string, Set<EventHandler>>();
      this.events.set(nodeId, nodeEvents);
    }
    let handlers = nodeEvents.get(eventName);
    if (!handlers) {
      handlers = new Set<EventHandler>();
      nodeEvents.set(eventName, handlers);
    }
    handlers.add(handler);
    return () => {
      const map = this.events.get(nodeId);
      if (!map) return;
      const set = map.get(eventName);
      if (!set) return;
      set.delete(handler);
      if (set.size === 0) map.delete(eventName);
      if (map.size === 0) this.events.delete(nodeId);
    };
  }

  fire(nodeId: string, eventName: string, ...args: unknown[]): void {
    const node = this.nodes.get(nodeId);
    if (!node || !node.visible) return;
    this.fireRaw(nodeId, eventName, ...args);
  }

  private fireRaw(nodeId: string, eventName: string, ...args: unknown[]): void {
    const handlers = this.events.get(nodeId)?.get(eventName);
    if (!handlers) return;
    for (const handler of [...handlers]) {
      try {
        handler(...args);
      } catch (error) {
        console.error(`GUI ${eventName} handler failed:`, error);
      }
    }
  }

  onClick(id: string, handler: ClickHandler): () => void {
    return this.on(id, 'Click', handler);
  }

  fireClick(id: string): void {
    const node = this.nodes.get(id);
    if (!node || !isButtonClass(node.className)) return;
    this.fire(id, 'Click');
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reset(): void {
    this.nodes.clear();
    this.events.clear();
    this.focusedNodeId = null;
    const root: GuiNode = {
      ...guiDefaults('PlayerGui', 'PlayerGui'),
      id: 'gui_root',
      parentId: null
    };
    this.nodes.set(root.id, root);
    this.rootId = root.id;
    this.notify();
  }

  private notify(): void {
    this.revision += 1;
    for (const listener of [...this.listeners]) listener();
  }
}

/** The session-wide tree. Scripts in different contexts share it, as they share the world. */
export const defaultGuiStore = new GuiTreeStore();
