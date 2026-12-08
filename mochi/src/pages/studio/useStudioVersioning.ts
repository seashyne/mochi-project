// Manages Studio 3-track versioning state: private Save Version counter,
// editable Game Semantic Version, and live Published Release / Game ID link.

import { useCallback, useMemo, useState } from 'react';
import {
  normalizeSaveVersion,
  normalizeSemver
} from '../../engine/studio/projectFileStore';

export interface StudioMetaPatch {
  title?: string;
  slug?: string;
  versionNumber?: string;
  gameVersion?: string;
  description?: string;
}

export interface StudioVersionMetaPatch {
  saveVersion?: number | null;
  gameVersion?: string | null;
  versionNumber?: string | null;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  groupId?: string | null;
}

export interface StudioPublishSuccessMeta {
  gameId: string;
  publishVersion: string;
  publishedVersionId: string | null;
}

export function extractVersionMeta(
  src?: Partial<StudioVersionMetaPatch> | null
): StudioVersionMetaPatch {
  if (!src) return {};
  return {
    saveVersion: src.saveVersion,
    gameVersion: src.gameVersion ?? src.versionNumber,
    publishVersion: src.publishVersion,
    publishedVersionId: src.publishedVersionId,
    gameId: src.gameId,
    groupId: src.groupId
  };
}

export function useStudioVersioning() {
  const [title, setTitle] = useState('My Cyber Obby');
  const [slug, setSlug] = useState('my-cyber-obby');
  const [description, setDescription] = useState(
    'Fast-paced parkour course built with Mochi 3D Studio.'
  );
  const [saveVersion, setSaveVersion] = useState<number>(1);
  const [gameVersion, setGameVersion] = useState<string>('1.0.0');
  const [publishVersion, setPublishVersion] = useState<string | null>(null);
  const [publishedVersionId, setPublishedVersionId] = useState<string | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [changelog, setChangelog] = useState<string>('');

  const updateMeta = useCallback((patch: StudioMetaPatch) => {
    if (patch.title !== undefined) setTitle(patch.title);
    if (patch.slug !== undefined) setSlug(patch.slug);
    if (patch.description !== undefined) setDescription(patch.description);
    const nextGameVer = patch.gameVersion ?? patch.versionNumber;
    if (nextGameVer !== undefined) setGameVersion(nextGameVer);
  }, []);

  const applyVersionMeta = useCallback((meta: StudioVersionMetaPatch) => {
    if (meta.saveVersion !== undefined && meta.saveVersion !== null) {
      setSaveVersion(normalizeSaveVersion(meta.saveVersion, 1));
    }
    const nextGameVer = meta.gameVersion ?? meta.versionNumber;
    if (typeof nextGameVer === 'string' && nextGameVer.trim()) {
      setGameVersion(normalizeSemver(nextGameVer, '1.0.0'));
    }
    if (meta.publishVersion !== undefined) {
      setPublishVersion(
        typeof meta.publishVersion === 'string' ? meta.publishVersion.trim() || null : null
      );
    }
    if (meta.publishedVersionId !== undefined) {
      setPublishedVersionId(
        typeof meta.publishedVersionId === 'string'
          ? meta.publishedVersionId.trim() || null
          : null
      );
    }
    if (meta.gameId !== undefined) {
      setGameId(typeof meta.gameId === 'string' ? meta.gameId.trim() || null : null);
    }
    if (meta.groupId !== undefined) {
      setGroupId(typeof meta.groupId === 'string' ? meta.groupId.trim() || null : null);
    }
  }, []);

  // Group membership is authoritative on draft load: a draft without a group
  // must clear a previously loaded group id instead of inheriting it.
  const hydrateGroupId = useCallback((groupId: string | null) => {
    setGroupId(typeof groupId === 'string' ? groupId.trim() || null : null);
  }, []);

  const recordPublishSuccess = useCallback((res: StudioPublishSuccessMeta) => {
    setGameId(res.gameId);
    setPublishVersion(res.publishVersion);
    setPublishedVersionId(res.publishedVersionId);
    setChangelog('');
  }, []);

  const metaSnapshot = useMemo(
    () => ({
      title,
      slug,
      description,
      versionNumber: gameVersion,
      saveVersion,
      gameVersion,
      publishVersion,
      publishedVersionId,
      gameId,
      groupId,
      changelog
    }),
    [title, slug, description, gameVersion, saveVersion, publishVersion, publishedVersionId, gameId, groupId, changelog]
  );

  return {
    ...metaSnapshot,
    metaSnapshot,
    setTitle,
    setSlug,
    setDescription,
    setGameVersion,
    setVersionNumber: setGameVersion,
    setChangelog,
    updateMeta,
    applyVersionMeta,
    hydrateGroupId,
    recordPublishSuccess
  };
}
