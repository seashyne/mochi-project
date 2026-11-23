// Unified Studio Project File Repository: full CRUD, duplication, renaming,
// version checkpoints (snapshots), and local+cloud merge without duplicates.

import type { StudioProjectDraft } from '../../api/studioDrafts';
import { slugifyProjectTitle, type StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import {
  byteLengthOf,
  driverDeleteProject,
  driverGetProject,
  driverListProjects,
  driverPutProject,
  getProjectStorageLabel
} from './projectStorageDriver';

export { getProjectStorageLabel };

export interface StudioProjectSnapshot {
  id: string;
  label: string;
  createdAt: string;
  objectCount: number;
  archive: StudioArchivePayload;
}

export interface LocalStudioProject {
  id: string;
  title: string;
  slug: string;
  description: string;
  versionNumber: string;
  createdAt: string;
  updatedAt: string;
  isAutosave?: boolean;
  sizeBytes: number;
  objectCount: number;
  filePath?: string;
  thumbnailUrl?: string;
  archive: StudioArchivePayload;
  snapshots?: StudioProjectSnapshot[];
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
  snapshots?: StudioProjectSnapshot[];
}): Promise<LocalStudioProject> {
  const existing = await getLocalProject(input.id);
  const now = new Date().toISOString();
  const title = input.archive.title.trim() || 'Untitled Experience';
  const slug = input.archive.slug.trim() || slugifyProjectTitle(title);
  const fullArchive: StudioArchivePayload = {
    format: 'mochi-studio-project-v1',
    ...input.archive,
    title,
    slug
  };
  const record: LocalStudioProject = {
    id: input.id,
    title,
    slug,
    description: fullArchive.description,
    versionNumber: fullArchive.versionNumber || '1.0.0',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    isAutosave: input.isAutosave ?? false,
    objectCount: fullArchive.objects.length,
    sizeBytes: byteLengthOf(JSON.stringify(fullArchive)),
    filePath: existing?.filePath,
    thumbnailUrl: fullArchive.thumbnailUrl ?? existing?.thumbnailUrl,
    archive: fullArchive,
    snapshots: input.snapshots ?? existing?.snapshots ?? []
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
      slug: slugifyProjectTitle(copyTitle)
    },
    isAutosave: false,
    snapshots: []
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
  const fullArchive: StudioArchivePayload = { format: 'mochi-studio-project-v1', ...archive };
  snapshotSeq += 1;
  const snap: StudioProjectSnapshot = {
    id: `snap_${Date.now().toString(36)}_${snapshotSeq}`,
    label: label.trim() || `Checkpoint ${new Date().toLocaleTimeString()}`,
    createdAt: new Date().toISOString(),
    objectCount: fullArchive.objects.length,
    archive: fullArchive
  };
  const nextSnaps = [snap, ...(existing?.snapshots ?? [])].slice(0, MAX_SNAPSHOTS);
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
    snapshots: nextSnaps
  });
}

export function localProjectToDraft(p: LocalStudioProject): StudioProjectDraft {
  return {
    id: p.id,
    creatorId: 'local',
    gameId: null,
    title: p.title,
    description: p.description || null,
    slug: p.slug,
    manifestJson: JSON.stringify(p.archive),
    versionNumber: p.versionNumber,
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
    byId.set(draft.id, {
      ...draft,
      storageSource: 'cloud',
      objectCount: objCount,
      sizeBytes: draft.sizeBytes ?? byteLengthOf(draft.manifestJson || '')
    });
  }
  for (const local of localProjects) {
    const cloud = byId.get(local.id);
    if (!cloud) {
      byId.set(local.id, localProjectToDraft(local));
    } else {
      const localNewer = (local.updatedAt || '') >= (cloud.updatedAt || '');
      byId.set(local.id, {
        ...(localNewer ? localProjectToDraft(local) : cloud),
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
