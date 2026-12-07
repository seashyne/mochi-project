// Pure normalization, draft conversion, and local+cloud merge helpers for projectFileStore.ts.

import type { StudioProjectDraft } from '../../api/studioDrafts';
import type { StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import { normalizeExperienceSettings, type ExperienceSettings } from './experienceSettings';
import type {
  LocalStudioProject,
  StudioProjectSnapshot,
  StudioPublishedRelease
} from './projectFileStore';
import { byteLengthOf } from './projectStorageDriver';

export function normalizeSaveVersion(v: unknown, fallback = 1): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 1) return Math.max(1, Math.floor(fallback));
  return Math.floor(n);
}

export function normalizeSemver(v: unknown, fallback = '1.0.0'): string {
  if (typeof v === 'string' && v.trim()) return v.trim();
  return fallback;
}

export function extractDraftExperienceSettings(manifestJson: string): ExperienceSettings | undefined {
  if (!manifestJson) return undefined;
  try {
    const parsed = JSON.parse(manifestJson) as { experienceSettings?: Record<string, unknown> };
    if (parsed && typeof parsed === 'object' && parsed.experienceSettings) {
      return normalizeExperienceSettings(parsed.experienceSettings);
    }
  } catch {
    // Ignore malformed manifest JSON
  }
  return undefined;
}

export function localProjectToDraft(p: LocalStudioProject): StudioProjectDraft {
  const gameVersion = normalizeSemver(p.gameVersion ?? p.archive.gameVersion ?? p.versionNumber, '1.0.0');
  const saveVersion = normalizeSaveVersion(p.saveVersion ?? p.archive.saveVersion, 1);
  const publishVersion = p.publishVersion ?? p.archive.publishVersion ?? null;
  const publishedVersionId = p.publishedVersionId ?? p.archive.publishedVersionId ?? null;
  const gameId = p.gameId ?? p.archive.gameId ?? null;
  const archiveWithMeta = {
    ...p.archive,
    versionNumber: gameVersion,
    saveVersion,
    gameVersion,
    publishVersion,
    publishedVersionId,
    gameId
  };

  return {
    id: p.id,
    creatorId: 'local',
    gameId,
    title: p.title,
    description: p.description || null,
    slug: p.slug,
    manifestJson: JSON.stringify(archiveWithMeta),
    versionNumber: gameVersion,
    saveVersion,
    gameVersion,
    publishVersion,
    publishedVersionId,
    experienceSettings: p.archive.experienceSettings
      ? normalizeExperienceSettings(p.archive.experienceSettings)
      : undefined,
    isAutosave: Boolean(p.isAutosave),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    accessRole: 'owner',
    storageSource: 'local',
    sizeBytes: p.sizeBytes,
    objectCount: p.objectCount,
    filePath: p.filePath,
    thumbnailUrl: p.thumbnailUrl ?? p.archive.thumbnailUrl
  };
}

/** Merges local disk/IndexedDB projects with cloud/shared drafts without duplicates. */
export function mergeLocalAndCloudDrafts(
  localProjects: LocalStudioProject[],
  cloudDrafts: StudioProjectDraft[]
): StudioProjectDraft[] {
  const byId = new Map<string, StudioProjectDraft>();
  for (const draft of cloudDrafts) {
    let objCount = draft.objectCount;
    if (objCount === undefined && draft.manifestJson) {
      try {
        const parsed = JSON.parse(draft.manifestJson) as { objects?: unknown[] };
        objCount = Array.isArray(parsed.objects) ? parsed.objects.length : 0;
      } catch {
        objCount = 0;
      }
    }
    const gameVersion = normalizeSemver(draft.gameVersion ?? draft.versionNumber, '0.1.0');
    byId.set(draft.id, {
      ...draft,
      gameVersion,
      saveVersion: draft.saveVersion !== undefined ? normalizeSaveVersion(draft.saveVersion, 1) : 1,
      publishVersion: draft.publishVersion ?? null,
      publishedVersionId: draft.publishedVersionId ?? null,
      experienceSettings: draft.experienceSettings ?? extractDraftExperienceSettings(draft.manifestJson),
      storageSource: 'cloud',
      objectCount: objCount,
      sizeBytes: draft.sizeBytes ?? byteLengthOf(draft.manifestJson || '')
    });
  }
  for (const local of localProjects) {
    const cloud = byId.get(local.id);
    const localDraft = localProjectToDraft(local);
    if (!cloud) {
      byId.set(local.id, localDraft);
    } else {
      const localNewer = (local.updatedAt || '') >= (cloud.updatedAt || '');
      const base = localNewer ? localDraft : cloud;
      const mergedSaveVersion = Math.max(
        normalizeSaveVersion(localDraft.saveVersion, 1),
        normalizeSaveVersion(cloud.saveVersion, 1)
      );
      const mergedGameId = cloud.gameId ?? localDraft.gameId ?? null;
      const mergedPublishVersion = cloud.publishVersion ?? localDraft.publishVersion ?? null;
      const mergedPublishedVersionId =
        cloud.publishedVersionId ?? localDraft.publishedVersionId ?? null;
      byId.set(local.id, {
        ...base,
        gameId: mergedGameId,
        saveVersion: mergedSaveVersion,
        gameVersion: normalizeSemver(base.gameVersion ?? base.versionNumber, '1.0.0'),
        publishVersion: mergedPublishVersion,
        publishedVersionId: mergedPublishedVersionId,
        experienceSettings:
          base.experienceSettings ??
          (localNewer ? cloud.experienceSettings : localDraft.experienceSettings),
        accessRole: cloud.accessRole ?? 'owner',
        storageSource: 'synced',
        filePath: local.filePath,
        thumbnailUrl: local.thumbnailUrl ?? local.archive.thumbnailUrl ?? cloud.thumbnailUrl
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
  );
}

function cleanOptionalString(v: unknown): string | null {
  return typeof v === 'string' ? v.trim() || null : null;
}

export function resolveArchiveVersionMeta(
  archive: Omit<StudioArchivePayload, 'format'>,
  existing: LocalStudioProject | null,
  incrementSaveVersion?: boolean
) {
  const incrementSave = incrementSaveVersion !== false;
  const existingSave = existing ? normalizeSaveVersion(existing.saveVersion ?? existing.archive?.saveVersion, 1) : 0;
  const explicitSave = archive.saveVersion !== undefined ? normalizeSaveVersion(archive.saveVersion, 1) : 0;
  const saveVersion = incrementSave
    ? Math.max(existingSave + 1, explicitSave || 1)
    : Math.max(1, explicitSave || existingSave || 1);
  const fallbackGameVersion = normalizeSemver(
    existing?.gameVersion,
    normalizeSemver(existing?.versionNumber, '1.0.0')
  );
  const gameVersion =
    normalizeSemver(archive.gameVersion, '') ||
    normalizeSemver(archive.versionNumber, '') ||
    fallbackGameVersion;
  const publishVersion =
    archive.publishVersion !== undefined
      ? cleanOptionalString(archive.publishVersion)
      : cleanOptionalString(existing?.publishVersion ?? existing?.archive?.publishVersion);
  const publishedVersionId =
    archive.publishedVersionId !== undefined
      ? cleanOptionalString(archive.publishedVersionId)
      : cleanOptionalString(existing?.publishedVersionId ?? existing?.archive?.publishedVersionId);
  const gameId =
    archive.gameId !== undefined
      ? cleanOptionalString(archive.gameId)
      : cleanOptionalString(existing?.gameId ?? existing?.archive?.gameId);
  return { saveVersion, gameVersion, publishVersion, publishedVersionId, gameId };
}

export function buildSnapshotRecord(
  existing: LocalStudioProject | null,
  label: string,
  archive: Omit<StudioArchivePayload, 'format'>,
  seq: number
): { fullArchive: StudioArchivePayload; snapshot: StudioProjectSnapshot } {
  const meta = resolveArchiveVersionMeta(archive, existing, true);
  const fullArchive: StudioArchivePayload = {
    format: 'mochi-studio-project-v1',
    ...archive,
    versionNumber: meta.gameVersion,
    saveVersion: meta.saveVersion,
    gameVersion: meta.gameVersion,
    publishVersion: meta.publishVersion,
    publishedVersionId: meta.publishedVersionId,
    gameId: meta.gameId
  };
  const snapshot: StudioProjectSnapshot = {
    id: `snap_${Date.now().toString(36)}_${seq}`,
    label: label.trim() || `Checkpoint ${new Date().toLocaleTimeString()}`,
    createdAt: new Date().toISOString(),
    objectCount: fullArchive.objects.length,
    saveVersion: meta.saveVersion,
    archive: fullArchive
  };
  return { fullArchive, snapshot };
}

export function buildPublishedReleaseRecord(
  existing: LocalStudioProject | null,
  versionNumber: string,
  releaseNotes: string,
  archive: Omit<StudioArchivePayload, 'format'>,
  seq: number,
  meta?: { gameId?: string | null; publishedVersionId?: string | null }
): { fullArchive: StudioArchivePayload; release: StudioPublishedRelease } {
  const cleanVersion = normalizeSemver(versionNumber, '1.0.0');
  const rawGameId = meta?.gameId !== undefined ? meta.gameId : (archive.gameId ?? existing?.gameId ?? null);
  const rawPubId =
    meta?.publishedVersionId !== undefined
      ? meta.publishedVersionId
      : (archive.publishedVersionId ?? existing?.publishedVersionId ?? null);
  const gameId = typeof rawGameId === 'string' ? rawGameId.trim() || null : null;
  const publishedVersionId = typeof rawPubId === 'string' ? rawPubId.trim() || null : null;
  const fullArchive: StudioArchivePayload = {
    format: 'mochi-studio-project-v1',
    ...archive,
    versionNumber: cleanVersion,
    gameVersion: cleanVersion,
    publishVersion: cleanVersion,
    publishedVersionId,
    gameId
  };
  const release: StudioPublishedRelease = {
    id: `rel_${Date.now().toString(36)}_${seq}`,
    versionNumber: cleanVersion,
    releaseNotes: releaseNotes.trim() || `Published v${cleanVersion}`,
    publishedAt: new Date().toISOString(),
    objectCount: fullArchive.objects.length,
    publishedVersionId,
    gameId,
    archive: fullArchive
  };
  return { fullArchive, release };
}
