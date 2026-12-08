// Typed Client SDK for Mochi Studio Project Drafts Persistence

import { ApiClient, defaultApiClient } from './client';
import { StudioObject } from '../engine/studio/types';
import type { EnvironmentState } from '../engine/environment/environmentTypes';
import type { AnimStateMachineDef } from '../engine/animation/stateMachine';
import type { MochiAnimationClip } from '../engine/animation/clip';
import {
  normalizeExperienceSettings,
  type ExperienceSettings
} from '../engine/studio/experienceSettings';

export interface StudioProjectDraft {
  id: string;
  creatorId: string;
  groupId?: string | null;
  groupName?: string | null;
  gameId: string | null;
  title: string;
  description: string | null;
  slug: string | null;
  manifestJson: string;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  experienceSettings?: ExperienceSettings;
  isAutosave: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present when the draft was shared through Team Create. */
  accessRole?: 'owner' | 'editor' | 'viewer';
  /** Storage badge for unified Local Disk / IndexedDB / Cloud project manager. */
  storageSource?: 'local' | 'cloud' | 'synced';
  sizeBytes?: number;
  objectCount?: number;
  filePath?: string;
  thumbnailUrl?: string;
}

export interface SaveDraftPayload {
  id?: string;
  title: string;
  description?: string;
  slug?: string;
  gameId?: string | null;
  groupId?: string | null;
  objects: StudioObject[];
  scriptCode: string;
  language?: string;
  versionNumber?: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  isAutosave?: boolean;
  environment?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  serverScripts?: unknown[];
  remoteEvents?: unknown[];
  animations?: MochiAnimationClip[];
  animationStateMachine?: AnimStateMachineDef;
}

export class StudioDraftsApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  public async save(
    payload: SaveDraftPayload,
    token?: string
  ): Promise<{ draft: StudioProjectDraft }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const normalizedExperienceSettings = payload.experienceSettings
      ? normalizeExperienceSettings(payload.experienceSettings)
      : undefined;
    const versionNumber = payload.versionNumber?.trim() || payload.gameVersion?.trim() || '1.0.0';
    const gameVersion = payload.gameVersion?.trim() || payload.versionNumber?.trim() || '1.0.0';

    const manifestJson = JSON.stringify({
      objects: payload.objects,
      scriptCode: payload.scriptCode,
      language: payload.language || 'lua',
      version: versionNumber,
      gameVersion,
      ...(payload.saveVersion !== undefined ? { saveVersion: payload.saveVersion } : {}),
      ...(payload.publishVersion !== undefined ? { publishVersion: payload.publishVersion } : {}),
      ...(payload.publishedVersionId !== undefined
        ? { publishedVersionId: payload.publishedVersionId }
        : {}),
      ...(payload.gameId !== undefined ? { gameId: payload.gameId } : {}),
      ...(payload.environment ? { environment: payload.environment } : {}),
      ...(normalizedExperienceSettings ? { experienceSettings: normalizedExperienceSettings } : {}),
      ...(payload.serverScripts ? { serverScripts: payload.serverScripts } : {}),
      ...(payload.remoteEvents ? { remoteEvents: payload.remoteEvents } : {}),
      ...(payload.animations?.length ? { animations: payload.animations } : {}),
      ...(payload.animationStateMachine ? { animationStateMachine: payload.animationStateMachine } : {})
    });

    return this.client.post<{ draft: StudioProjectDraft }>(
      '/api/v1/games/drafts',
      {
        id: payload.id,
        title: payload.title,
        description: payload.description,
        slug: payload.slug,
        gameId: payload.gameId,
        ...(payload.groupId !== undefined ? { groupId: payload.groupId } : {}),
        manifestJson,
        versionNumber: payload.versionNumber,
        ...(payload.saveVersion !== undefined ? { saveVersion: payload.saveVersion } : {}),
        ...(payload.gameVersion !== undefined ? { gameVersion: payload.gameVersion } : {}),
        ...(payload.publishVersion !== undefined ? { publishVersion: payload.publishVersion } : {}),
        ...(payload.publishedVersionId !== undefined
          ? { publishedVersionId: payload.publishedVersionId }
          : {}),
        ...(normalizedExperienceSettings ? { experienceSettings: normalizedExperienceSettings } : {}),
        isAutosave: payload.isAutosave
      },
      { headers }
    );
  }

  public async listMine(
    token?: string
  ): Promise<{ drafts: StudioProjectDraft[]; total: number }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.get<{ drafts: StudioProjectDraft[]; total: number }>(
      '/api/v1/games/drafts/mine',
      { headers }
    );
  }

  public async get(
    id: string,
    token?: string
  ): Promise<{ draft: StudioProjectDraft }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.get<{ draft: StudioProjectDraft }>(
      `/api/v1/games/drafts/${encodeURIComponent(id)}`,
      { headers }
    );
  }

  public async delete(
    id: string,
    token?: string
  ): Promise<{ success: boolean; deletedId: string }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.delete<{ success: boolean; deletedId: string }>(
      `/api/v1/games/drafts/${encodeURIComponent(id)}`,
      { headers }
    );
  }
}

export const studioDraftsApi = new StudioDraftsApi();
