// Tag registry mirroring the project's CollectionService.
// Maintains bidirectional tag <-> objectId sets and fires added/removed signals.

import type { StudioObject } from '@/engine/studio/types';

export type TagSignalHandler = (objectId: string) => void;

export class CollectionService {
  private readonly tagToIds = new Map<string, Set<string>>();
  private readonly idToTags = new Map<string, Set<string>>();
  private readonly addedListeners = new Map<string, Set<TagSignalHandler>>();
  private readonly removedListeners = new Map<string, Set<TagSignalHandler>>();

  constructor(objects: StudioObject[] = []) {
    for (const obj of objects) {
      this.syncObject(obj);
    }
  }

  public syncObject(obj: Pick<StudioObject, 'id' | 'tags'>): void {
    const next = new Set((obj.tags ?? []).map((t) => t.trim()).filter(Boolean));
    const prev = this.idToTags.get(obj.id) ?? new Set<string>();
    for (const tag of prev) {
      if (!next.has(tag)) this.removeTag(obj.id, tag);
    }
    for (const tag of next) {
      if (!prev.has(tag)) this.addTag(obj.id, tag);
    }
  }

  public addTag(objectId: string, rawTag: string): void {
    const tag = String(rawTag ?? '').trim();
    if (!objectId || !tag) return;
    let ids = this.tagToIds.get(tag);
    if (!ids) {
      ids = new Set();
      this.tagToIds.set(tag, ids);
    }
    if (ids.has(objectId)) return;
    ids.add(objectId);

    let tags = this.idToTags.get(objectId);
    if (!tags) {
      tags = new Set();
      this.idToTags.set(objectId, tags);
    }
    tags.add(tag);

    const listeners = this.addedListeners.get(tag);
    if (listeners) {
      for (const fn of [...listeners]) fn(objectId);
    }
  }

  public removeTag(objectId: string, rawTag: string): void {
    const tag = String(rawTag ?? '').trim();
    if (!objectId || !tag) return;
    const ids = this.tagToIds.get(tag);
    if (!ids || !ids.has(objectId)) return;
    ids.delete(objectId);
    if (ids.size === 0) this.tagToIds.delete(tag);

    const tags = this.idToTags.get(objectId);
    if (tags) {
      tags.delete(tag);
      if (tags.size === 0) this.idToTags.delete(objectId);
    }

    const listeners = this.removedListeners.get(tag);
    if (listeners) {
      for (const fn of [...listeners]) fn(objectId);
    }
  }

  public hasTag(objectId: string, rawTag: string): boolean {
    const tag = String(rawTag ?? '').trim();
    return this.idToTags.get(objectId)?.has(tag) ?? false;
  }

  public getTags(objectId: string): string[] {
    const tags = this.idToTags.get(objectId);
    return tags ? Array.from(tags) : [];
  }

  public getTagged(rawTag: string): string[] {
    const tag = String(rawTag ?? '').trim();
    const ids = this.tagToIds.get(tag);
    return ids ? Array.from(ids) : [];
  }

  public getAllTags(): string[] {
    return Array.from(this.tagToIds.keys());
  }

  public removeObject(objectId: string): void {
    const tags = this.idToTags.get(objectId);
    if (!tags) return;
    for (const tag of [...tags]) {
      this.removeTag(objectId, tag);
    }
  }

  public onTagAdded(rawTag: string, handler: TagSignalHandler): () => void {
    const tag = String(rawTag ?? '').trim();
    if (!tag) return () => undefined;
    let set = this.addedListeners.get(tag);
    if (!set) {
      set = new Set();
      this.addedListeners.set(tag, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
      if (set && set.size === 0) this.addedListeners.delete(tag);
    };
  }

  public onTagRemoved(rawTag: string, handler: TagSignalHandler): () => void {
    const tag = String(rawTag ?? '').trim();
    if (!tag) return () => undefined;
    let set = this.removedListeners.get(tag);
    if (!set) {
      set = new Set();
      this.removedListeners.set(tag, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
      if (set && set.size === 0) this.removedListeners.delete(tag);
    };
  }

  public clear(): void {
    this.tagToIds.clear();
    this.idToTags.clear();
    this.addedListeners.clear();
    this.removedListeners.clear();
  }
}
