// Unified Studio Project File Repository: full CRUD, duplication, renaming,
// version checkpoints (snapshots), and local+cloud merge without duplicates.

import { slugifyProjectTitle, type StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import {
  byteLengthOf,
  driverDeleteProject,
  driverGetProject,
  driverListProjects,
  driverPutProject,
  getProjectStorageLabel
} from './projectStorageDriver';
import {
  buildPublishedReleaseRecord,
  buildSnapshotRecord,
  localProjectToDraft,
  mergeLocalAndCloudDrafts,
  normalizeSaveVersion,
  normalizeSemver,
  resolveArchiveVersionMeta
} from './projectFileStoreHelpers';

export {
  getProjectStorageLabel,
  localProjectToDraft,
  mergeLocalAndCloudDrafts,
  normalizeSaveVersion,
  normalizeSemver
};

export interface StudioProjectSnapshot {
  id: string;
  label: string;
  createdAt: string;
  objectCount: number;
  saveVersion?: number;
  archive: StudioArchivePayload;
}

export interface StudioPublishedRelease {
  id: string;
  versionNumber: string;
  releaseNotes: string;
  publishedAt: string;
  objectCount: number;
  publishedVersionId?: string | null;
  gameId?: string | null;
  archive: StudioArchivePayload;
}

export interface LocalStudioProject {
  id: string;
  title: string;
  slug: string;
  description: string;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  createdAt: string;
  updatedAt: string;
  isAutosave?: boolean;
  sizeBytes: number;
  objectCount: number;
  filePath?: string;
  thumbnailUrl?: string;
  archive: StudioArchivePayload;
  snapshots?: StudioProjectSnapshot[];
  publishedReleases?: StudioPublishedRelease[];
}

const MAX_SNAPSHOTS = 15;
let snapshotSeq = 0;

export async function listLocalProjects(): Promise<LocalStudioProject[]> {
  return driverListProjects();
}

export async function getLocalProject(id: string): Promise<LocalStudioProject | null> {
  if (!id) return null;
  return driverGetProject(id);
}

export async function saveLocalProject(input: {
  id: string;
  archive: Omit<StudioArchivePayload, 'format'>;
  isAutosave?: boolean;
  incrementSaveVersion?: boolean;
  snapshots?: StudioProjectSnapshot[];
  publishedReleases?: StudioPublishedRelease[];
}): Promise<LocalStudioProject> {
  const existing = await getLocalProject(input.id);
  const now = new Date().toISOString();
  const title = input.archive.title.trim() || 'Untitled Experience';
  const slug = input.archive.slug.trim() || slugifyProjectTitle(title);

  const { saveVersion, gameVersion, publishVersion, publishedVersionId, gameId } =
    resolveArchiveVersionMeta(input.archive, existing, input.incrementSaveVersion);

  const fullArchive: StudioArchivePayload = {
    format: 'mochi-studio-project-v1',
    ...input.archive,
    title,
    slug,
    versionNumber: gameVersion,
    saveVersion,
    gameVersion,
    publishVersion,
    publishedVersionId,
    gameId
  };

  const record: LocalStudioProject = {
    id: input.id,
    title,
    slug,
    description: fullArchive.description,
    versionNumber: gameVersion,
    saveVersion,
    gameVersion,
    publishVersion,
    publishedVersionId,
    gameId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    isAutosave: input.isAutosave ?? false,
    objectCount: fullArchive.objects.length,
    sizeBytes: byteLengthOf(JSON.stringify(fullArchive)),
    filePath: existing?.filePath,
    thumbnailUrl: fullArchive.thumbnailUrl ?? existing?.thumbnailUrl,
    archive: fullArchive,
    snapshots: input.snapshots ?? existing?.snapshots ?? [],
    publishedReleases: input.publishedReleases ?? existing?.publishedReleases ?? []
  };
  return driverPutProject(record);
}

export async function renameLocalProject(
  id: string,
  title: string,
  description?: string
): Promise<LocalStudioProject | null> {
  const existing = await getLocalProject(id);
  if (!existing) return null;
  const nextTitle = title.trim() || existing.title;
  const nextDesc = description !== undefined ? description : existing.description;
  return saveLocalProject({
    id,
    archive: {
      ...existing.archive,
      title: nextTitle,
      slug: slugifyProjectTitle(nextTitle),
      description: nextDesc
    },
    isAutosave: false,
    snapshots: existing.snapshots
  });
}

export async function duplicateLocalProject(
  sourceId: string,
  newId: string
): Promise<LocalStudioProject | null> {
  const existing = await getLocalProject(sourceId);
  if (!existing) return null;
  const copyTitle = `${existing.title} (Copy)`;
  return saveLocalProject({
    id: newId,
    archive: {
      ...existing.archive,
      title: copyTitle,
      slug: slugifyProjectTitle(copyTitle),
      saveVersion: 1,
      publishVersion: null,
      publishedVersionId: null,
      gameId: null
    },
    isAutosave: false,
    incrementSaveVersion: false,
    snapshots: [],
    publishedReleases: []
  });
}

export async function deleteLocalProject(id: string): Promise<boolean> {
  return driverDeleteProject(id);
}

export async function saveProjectSnapshot(
  projectId: string,
  label: string,
  archive: Omit<StudioArchivePayload, 'format'>
): Promise<LocalStudioProject> {
  const existing = await getLocalProject(projectId);
  snapshotSeq += 1;
  const { fullArchive, snapshot } = buildSnapshotRecord(existing, label, archive, snapshotSeq);
  const nextSnaps = [snapshot, ...(existing?.snapshots ?? [])].slice(0, MAX_SNAPSHOTS);
  return saveLocalProject({ id: projectId, archive: fullArchive, isAutosave: false, snapshots: nextSnaps });
}

export async function deleteProjectSnapshot(
  projectId: string,
  snapshotId: string
): Promise<LocalStudioProject | null> {
  const existing = await getLocalProject(projectId);
  if (!existing) return null;
  const nextSnaps = (existing.snapshots ?? []).filter((s) => s.id !== snapshotId);
  return saveLocalProject({
    id: projectId,
    archive: existing.archive,
    isAutosave: existing.isAutosave,
    incrementSaveVersion: false,
    snapshots: nextSnaps,
    publishedReleases: existing.publishedReleases
  });
}

export async function recordPublishedRelease(
  projectId: string,
  versionNumber: string,
  releaseNotes: string,
  archive: Omit<StudioArchivePayload, 'format'>,
  meta?: { gameId?: string | null; publishedVersionId?: string | null }
): Promise<LocalStudioProject> {
  const existing = await getLocalProject(projectId);
  snapshotSeq += 1;
  const { fullArchive, release } = buildPublishedReleaseRecord(
    existing,
    versionNumber,
    releaseNotes,
    archive,
    snapshotSeq,
    meta
  );
  const nextReleases = [release, ...(existing?.publishedReleases ?? [])].slice(0, MAX_SNAPSHOTS);
  return saveLocalProject({
    id: projectId,
    archive: fullArchive,
    isAutosave: false,
    incrementSaveVersion: false,
    snapshots: existing?.snapshots,
    publishedReleases: nextReleases
  });
}
