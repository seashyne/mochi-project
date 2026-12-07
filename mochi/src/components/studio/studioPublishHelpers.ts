// Helpers for parsing and merging Cloud GameVersion records with local published releases.

import type { GameVersion } from '../../api/types';
import type { StudioPublishedRelease } from '../../engine/studio/projectFileStore';
import { parseStudioArchiveJson, type StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import type { MergedPublishedRelease } from './StudioVersionHistoryPanels';

export function parseCloudRelease(
  ver: GameVersion,
  currentVersionId: string | null,
  idx: number,
  fallbackTitle: string,
  fallbackSlug: string
): MergedPublishedRelease {
  let objCount = 0;
  let archive: StudioArchivePayload | undefined;
  try {
    const parsed = JSON.parse(ver.manifestJson || '{}') as Record<string, unknown>;
    if (Array.isArray(parsed.objects)) objCount = parsed.objects.length;
    const restored = parseStudioArchiveJson(
      JSON.stringify({
        title: typeof parsed.title === 'string' ? parsed.title : fallbackTitle,
        slug: fallbackSlug,
        versionNumber: ver.versionNumber,
        gameVersion: ver.versionNumber,
        publishVersion: ver.versionNumber,
        publishedVersionId: ver.id,
        gameId: ver.gameId,
        ...parsed
      })
    );
    if (restored) {
      archive = { format: 'mochi-studio-project-v1', ...restored };
    }
  } catch {
    objCount = 0;
  }
  return {
    id: ver.id,
    versionNumber: ver.versionNumber,
    releaseNotes: ver.changelog || `v${ver.versionNumber}`,
    publishedAt: ver.publishedAt || ver.createdAt,
    objectCount: objCount,
    source: 'cloud',
    isLive: currentVersionId ? ver.id === currentVersionId : idx === 0,
    publishedVersionId: ver.id,
    gameId: ver.gameId,
    archive,
    manifestJson: ver.manifestJson
  };
}

export function mergeCloudAndLocalReleases(
  cloudVersions: GameVersion[],
  currentVersionId: string | null,
  localReleases: StudioPublishedRelease[],
  fallbackTitle: string,
  fallbackSlug: string
): MergedPublishedRelease[] {
  const localMapped: MergedPublishedRelease[] = localReleases.map((rel, idx) => ({
    ...rel,
    source: 'local',
    isLive: idx === 0
  }));
  if (!cloudVersions.length) return localMapped;
  const cloudMapped = cloudVersions.map((ver, idx) =>
    parseCloudRelease(ver, currentVersionId, idx, fallbackTitle, fallbackSlug)
  );
  const seenIds = new Set(cloudMapped.map((r) => r.publishedVersionId).filter(Boolean));
  const uniqueLocal = localMapped.filter(
    (rel) => !rel.publishedVersionId || !seenIds.has(rel.publishedVersionId)
  );
  return [...cloudMapped, ...uniqueLocal];
}
