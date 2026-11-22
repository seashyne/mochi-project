// Runtime manager for Tool instances, StarterPack granting, Backpack hotbar
// slots (1-9), equipping onto the avatar right arm, and dropping/pickup.

import type { HumanoidAvatarInstance } from '../avatar/avatarBuilder';
import {
  applyToolArmPose,
  buildToolDisplayGroup,
  mountAvatarToolMesh
} from '../avatar/avatarToolMount';
import {
  findToolOwner,
  moveToolTreeTo,
  setToolWorldHidden,
  type BackpackToolSnapshot,
  type ToolSignalBuckets
} from './backpackHelpers';
import type { LiveNode } from './liveNode';
import type { RuntimeWorld } from './objectRegistry';
import type { RuntimeVec3 } from './types';

export { findToolOwner, setToolWorldHidden, type BackpackToolSnapshot };

const SWING_DURATION_SEC = 0.28;
const DROP_PICKUP_COOLDOWN_MS = 1200;

export class BackpackRuntime {
  private avatar: HumanoidAvatarInstance | null = null;
  private readonly ownedOrder: string[] = [];
  private readonly packedIds = new Set<string>();
  private readonly enabledByTool = new Map<string, boolean>();
  private readonly dropCooldownUntil = new Map<string, number>();
  private readonly signals = new Map<string, ToolSignalBuckets>();
  private readonly listeners = new Set<() => void>();
  private equippedId: string | null = null;
  private swingRemaining = 0;
  private snapshot: BackpackToolSnapshot[] = [];

  constructor(private readonly world: RuntimeWorld) {}

  attachAvatar(avatar: HumanoidAvatarInstance | null): void {
    this.avatar = avatar;
    this.syncAvatarMount();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = (): BackpackToolSnapshot[] => this.snapshot;

  getOwnedTools(): LiveNode[] {
    const out: LiveNode[] = [];
    for (const id of this.ownedOrder) {
      const node = this.world.get(id);
      if (node && !node.destroyed && node.def.type === 'tool') out.push(node);
    }
    return out;
  }

  getEquippedTool(): LiveNode | null {
    if (!this.equippedId) return null;
    const node = this.world.get(this.equippedId);
    return node && !node.destroyed ? node : null;
  }

  owns(toolId: string): boolean {
    return this.ownedOrder.includes(toolId);
  }

  isToolEnabled(toolId: string): boolean {
    return this.enabledByTool.get(toolId) ?? true;
  }

  setToolEnabled(toolId: string, value: boolean): void {
    this.enabledByTool.set(toolId, Boolean(value));
    this.fireSignal(toolId, 'changed', 'Enabled');
    this.refreshSnapshot();
  }

  getSignals(toolId: string): ToolSignalBuckets {
    let bucket = this.signals.get(toolId);
    if (!bucket) {
      bucket = {
        equipped: new Set(), unequipped: new Set(),
        activated: new Set(), deactivated: new Set(), changed: new Set()
      };
      this.signals.set(toolId, bucket);
    }
    return bucket;
  }

  /** Pulls starterpack and backpack tools from RuntimeWorld into ordered slots and hides world copies. */
  syncFromWorld(): void {
    let changed = false;
    for (const node of this.world.getAll()) {
      if (node.destroyed || node.def.type !== 'tool') continue;
      const inPack = node.def.serviceId === 'starterpack' || this.packedIds.has(node.id);
      if (!inPack) continue;
      this.packedIds.add(node.id);
      setToolWorldHidden(node, true);
      if (!this.ownedOrder.includes(node.id)) {
        this.ownedOrder.push(node.id);
        changed = true;
      }
    }

    for (let i = this.ownedOrder.length - 1; i >= 0; i -= 1) {
      const id = this.ownedOrder[i];
      const node = this.world.get(id);
      if (!node || node.destroyed || (node.def.serviceId === 'workspace' && !this.packedIds.has(id))) {
        this.ownedOrder.splice(i, 1);
        this.packedIds.delete(id);
        if (this.equippedId === id) {
          this.equippedId = null;
          this.syncAvatarMount();
        }
        changed = true;
      }
    }

    if (changed) this.refreshSnapshot();
  }

  moveToBackpack(toolNode: LiveNode): void {
    if (toolNode.destroyed || toolNode.def.type !== 'tool') return;
    if (this.equippedId === toolNode.id) this.unequipAll();
    this.packedIds.add(toolNode.id);
    setToolWorldHidden(toolNode, true);
    if (!this.ownedOrder.includes(toolNode.id)) this.ownedOrder.push(toolNode.id);
    this.refreshSnapshot();
  }

  /** Picks up a Tool lying in workspace into the player's Backpack when touched. */
  pickupWorldTool(toolNode: LiveNode): boolean {
    if (toolNode.destroyed || toolNode.def.type !== 'tool') return false;
    const until = this.dropCooldownUntil.get(toolNode.id) ?? 0;
    if (Date.now() < until || this.owns(toolNode.id)) return false;

    this.packedIds.add(toolNode.id);
    setToolWorldHidden(toolNode, true);
    this.ownedOrder.push(toolNode.id);
    if (!this.equippedId) this.equipTool(toolNode.id);
    else this.refreshSnapshot();
    return true;
  }

  equipSlot(slotIndex: number): void {
    const id = this.ownedOrder[slotIndex];
    if (!id) return;
    if (this.equippedId === id) {
      this.unequipAll();
      return;
    }
    this.equipTool(id);
  }

  equipTool(toolId: string): boolean {
    const node = this.world.get(toolId);
    if (!node || node.destroyed || node.def.type !== 'tool') return false;
    if (!this.ownedOrder.includes(toolId)) {
      this.packedIds.add(toolId);
      setToolWorldHidden(node, true);
      this.ownedOrder.push(toolId);
    }
    if (this.equippedId === toolId) return true;
    if (this.equippedId) this.unequipAll();

    this.equippedId = toolId;
    this.syncAvatarMount();
    this.fireSignal(toolId, 'equipped');
    this.refreshSnapshot();
    return true;
  }

  unequipAll(): void {
    if (!this.equippedId) return;
    const prev = this.equippedId;
    this.equippedId = null;
    this.swingRemaining = 0;
    this.syncAvatarMount();
    this.fireSignal(prev, 'unequipped');
    this.refreshSnapshot();
  }

  activateEquipped(): boolean {
    if (!this.equippedId || !this.isToolEnabled(this.equippedId)) return false;
    this.swingRemaining = SWING_DURATION_SEC;
    this.fireSignal(this.equippedId, 'activated');
    return true;
  }

  deactivateEquipped(): void {
    if (this.equippedId) this.fireSignal(this.equippedId, 'deactivated');
  }

  dropEquipped(playerPos: RuntimeVec3, facingYawRad: number): boolean {
    if (!this.equippedId) return false;
    const node = this.world.get(this.equippedId);
    if (!node || node.destroyed || node.def.canBeDropped === false) return false;

    const id = node.id;
    this.unequipAll();
    const idx = this.ownedOrder.indexOf(id);
    if (idx >= 0) this.ownedOrder.splice(idx, 1);
    this.packedIds.delete(id);

    this.dropCooldownUntil.set(id, Date.now() + DROP_PICKUP_COOLDOWN_MS);
    node.def.serviceId = 'workspace';
    moveToolTreeTo(node, {
      x: playerPos.x + Math.sin(facingYawRad) * 2.0,
      y: playerPos.y + 0.5,
      z: playerPos.z + Math.cos(facingYawRad) * 2.0
    });
    setToolWorldHidden(node, false);
    this.refreshSnapshot();
    return true;
  }

  step(dt: number, avatarOverride?: HumanoidAvatarInstance | null): void {
    if (this.swingRemaining > 0) this.swingRemaining = Math.max(0, this.swingRemaining - dt);
    const targetAvatar = avatarOverride ?? this.avatar;
    if (!targetAvatar) return;
    const progress = this.swingRemaining > 0 ? 1 - this.swingRemaining / SWING_DURATION_SEC : 0;
    applyToolArmPose(targetAvatar, Boolean(this.equippedId), progress);
  }

  dispose(): void {
    if (this.avatar) mountAvatarToolMesh(this.avatar.parts.rightArm, null);
    this.ownedOrder.length = 0;
    this.packedIds.clear();
    this.equippedId = null;
    this.signals.clear();
    this.listeners.clear();
    this.snapshot = [];
  }

  private syncAvatarMount(): void {
    if (!this.avatar) return;
    const node = this.getEquippedTool();
    mountAvatarToolMesh(this.avatar.parts.rightArm, node ? buildToolDisplayGroup(node) : null);
  }

  private fireSignal(toolId: string, event: keyof ToolSignalBuckets, arg?: string): void {
    const bucket = this.signals.get(toolId);
    if (!bucket) return;
    if (event === 'changed') {
      bucket.changed.forEach((cb) => cb(arg ?? ''));
      return;
    }
    bucket[event].forEach((cb) => cb());
  }

  private refreshSnapshot(): void {
    const next: BackpackToolSnapshot[] = [];
    for (let i = 0; i < this.ownedOrder.length; i += 1) {
      const node = this.world.get(this.ownedOrder[i]);
      if (!node || node.destroyed) continue;
      next.push({
        id: node.id, name: node.name, toolTip: node.def.toolTip ?? '',
        equipped: this.equippedId === node.id, slot: i + 1,
        enabled: this.isToolEnabled(node.id), canBeDropped: node.def.canBeDropped !== false
      });
    }
    this.snapshot = next;
    this.listeners.forEach((fn) => fn());
  }
}
