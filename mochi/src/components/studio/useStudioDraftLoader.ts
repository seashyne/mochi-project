// Unified local + cloud project hydration for the Studio editor.
// Loads from local project storage (Native Rust Disk / IndexedDB) immediately
// and reconciles with Cloud Drafts when signed in (newest `updatedAt` wins).

import { useEffect } from 'react';
import { studioDraftsApi, StudioProjectDraft } from '../../api/studioDrafts';
import { getLocalProject, localProjectToDraft } from '../../engine/studio/projectFileStore';
import { parseStudioRoute } from '../../routes/studioRouting';

export interface StudioDraftLoaderOptions {
  mapId: string | null;
  token: string | null;
  onLoaded: (draft: StudioProjectDraft, manifest: Record<string, unknown>) => void;
}

function parseManifest(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function useStudioDraftLoader({ mapId, token, onLoaded }: StudioDraftLoaderOptions): void {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const parsed = parseStudioRoute(window.location.pathname, window.location.search);
    const targetId = mapId || parsed.mapId || parsed.projectId;
    if (!targetId) return undefined;
    let cancelled = false;

    const load = async () => {
      const local = await getLocalProject(targetId).catch(() => null);
      if (cancelled) return;
      if (local) {
        onLoaded(localProjectToDraft(local), local.archive as unknown as Record<string, unknown>);
      }
      if (!token) return;
      const cloudRes = await studioDraftsApi.get(targetId, token).catch(() => null);
      if (cancelled || !cloudRes?.draft) return;
      const cloudDraft = cloudRes.draft;
      if (!local || (cloudDraft.updatedAt || '') > (local.updatedAt || '')) {
        onLoaded(cloudDraft, parseManifest(cloudDraft.manifestJson));
      }
    };

    void load();
    return () => { cancelled = true; };
  }, [mapId, token, onLoaded]);
}
