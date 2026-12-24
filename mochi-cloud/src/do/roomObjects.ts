import type { RoomEvent, WorldOpPayload } from '../types/api';
import type { RoomMessageContext, RoomSession } from './roomMessages';
import type { TransformDeltaEntry } from './transformDelta';
import { buildColliderFromObject, type RoomWorldPhysics } from './roomWorldPhysics';
import { validateWorldOp } from './worldOpValidation';

function event(owner: string, data: WorldOpPayload): RoomEvent {
  return { type: 'world_op', senderId: owner, timestamp: Date.now(), data };
}

export class RoomObjects {
  private readonly active = new Map<string, { owner: string; object: Record<string, unknown> }>();

  handle(context: RoomMessageContext, session: RoomSession, payload: unknown): void {
    const verdict = validateWorldOp(payload);
    if (!verdict.ok) return;
    const owner = session.playerId;
    const op = payload as WorldOpPayload;
    if (op.kind === 'spawn' && op.object) {
      const id = op.object.id as string;
      if (
        this.active.size >= 128 || this.active.has(id) || context.worldPhysics?.has(id) ||
        !context.spawnBudget.allow(owner) || !context.ownership.claim(id, owner)
      ) return;
      const object = { ...op.object };
      delete object.luaScript;
      this.active.set(id, { owner, object });
      updateCollider(context.worldPhysics, object);
      context.broadcast(event(owner, { kind: 'spawn', object }));
    } else if (op.id && this.active.get(op.id)?.owner === owner) {
      this.active.delete(op.id);
      context.ownership.release(op.id, owner);
      context.worldPhysics?.remove(op.id);
      context.broadcast(event(owner, { kind: 'destroy', id: op.id }));
    }
  }

  pose(world: RoomWorldPhysics | undefined, owner: string, entry: TransformDeltaEntry): void {
    const saved = this.active.get(entry.id);
    if (!saved || saved.owner !== owner || Math.max(Math.abs(entry.x), Math.abs(entry.y), Math.abs(entry.z)) > 10_000) return;
    saved.object = {
      ...saved.object,
      position: { x: entry.x, y: entry.y, z: entry.z },
      rotation: { x: 0, z: 0, ...(saved.object.rotation as object | undefined), y: entry.ry }
    };
    updateCollider(world, saved.object);
  }

  replay(send: (packet: RoomEvent) => void): void {
    for (const { owner, object } of this.active.values()) send(event(owner, { kind: 'spawn', object }));
  }

  leave(owner: string, world: RoomWorldPhysics, send: (packet: RoomEvent) => void): void {
    for (const [id, part] of this.active) {
      if (part.owner !== owner) continue;
      this.active.delete(id);
      world.remove(id);
      send(event(owner, { kind: 'destroy', id }));
    }
  }
}

function updateCollider(world: RoomWorldPhysics | undefined, object: Record<string, unknown>): void {
  if (!world) return;
  const collider = buildColliderFromObject(object);
  if (collider) world.upsert(collider);
}
