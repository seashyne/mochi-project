// Store for projected 3D world-space UI items (ProximityPrompt & BillboardGui)
// rendered by WorldUiOverlay over the viewport, plus prompt trigger dispatch.

export interface ProjectedProximityPrompt {
  kind: 'proximity_prompt';
  id: string;
  objectText: string;
  actionText: string;
  keyboardKeyCode: string;
  keyLabel: string;
  screenX: number;
  screenY: number;
  distance: number;
  maxDistance: number;
  holdDuration: number;
  holdProgress: number;
  visible: boolean;
}

export interface ProjectedBillboardGui {
  kind: 'billboard_gui';
  id: string;
  screenX: number;
  screenY: number;
  width: number;
  height: number;
  distance: number;
  opacity: number;
  alwaysOnTop: boolean;
  guiRootId?: string;
  fallbackText?: string;
  visible: boolean;
}

export type ProjectedWorldUiItem = ProjectedProximityPrompt | ProjectedBillboardGui;

export class WorldUiStore {
  private items: ProjectedWorldUiItem[] = [];
  private listeners = new Set<() => void>();
  private triggerHandlers = new Map<string, () => void>();
  private holdHandlers = new Map<string, { begin: () => void; end: () => void }>();

  setItems(items: ProjectedWorldUiItem[]): void {
    this.items = items;
    this.notify();
  }

  getItems(): ProjectedWorldUiItem[] {
    return this.items;
  }

  getPrompts(): ProjectedProximityPrompt[] {
    return this.items.filter((item): item is ProjectedProximityPrompt => item.kind === 'proximity_prompt' && item.visible);
  }

  getBillboards(): ProjectedBillboardGui[] {
    return this.items.filter((item): item is ProjectedBillboardGui => item.kind === 'billboard_gui' && item.visible);
  }

  /** Closest visible prompt matching a key code (or any prompt if omitted). */
  findActivePrompt(keyCode?: string): ProjectedProximityPrompt | undefined {
    const prompts = this.getPrompts()
      .filter((p) => !keyCode || p.keyboardKeyCode.toLowerCase() === keyCode.toLowerCase())
      .sort((a, b) => a.distance - b.distance);
    return prompts[0];
  }

  registerPromptActions(
    id: string,
    actions: { trigger: () => void; beginHold?: () => void; endHold?: () => void }
  ): () => void {
    this.triggerHandlers.set(id, actions.trigger);
    if (actions.beginHold && actions.endHold) {
      this.holdHandlers.set(id, { begin: actions.beginHold, end: actions.endHold });
    }
    return () => {
      this.triggerHandlers.delete(id);
      this.holdHandlers.delete(id);
    };
  }

  triggerPrompt(id: string): boolean {
    const fn = this.triggerHandlers.get(id);
    if (!fn) return false;
    fn();
    return true;
  }

  beginHoldPrompt(id: string): void {
    this.holdHandlers.get(id)?.begin();
  }

  endHoldPrompt(id: string): void {
    this.holdHandlers.get(id)?.end();
  }

  reset(): void {
    this.items = [];
    this.triggerHandlers.clear();
    this.holdHandlers.clear();
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

export const defaultWorldUiStore = new WorldUiStore();
