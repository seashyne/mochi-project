// Keeps ServerScriptService Explorer Script objects and serverManifest.serverScripts
// in sync across CodeMirror, Toolbox Server Scripts panel, Playtest, and Cloud Publish.

import { useEffect, useMemo, useState } from 'react';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import type { ServerManifestController } from '../../components/studio/useServerManifest';
import {
  normalizeRemoteEvents,
  normalizeServerScripts,
  type ServerScript
} from '../../engine/scripting/serverManifest';
import type { StudioObject } from '../../engine/studio/types';

export function buildSyncedServerScripts(
  objects: StudioObject[],
  manifestScripts: ServerScript[]
): ServerScript[] {
  const byId = new Map<string, ServerScript>();
  for (const s of manifestScripts) byId.set(s.id, s);

  const synced: ServerScript[] = [];
  const seenIds = new Set<string>();

  for (const obj of objects) {
    if (obj.type !== 'script' || (obj.serviceId ?? 'workspace') !== 'serverscriptservice') continue;
    const prev = byId.get(obj.id);
    synced.push({
      id: obj.id,
      name: obj.name || prev?.name || 'ServerScript',
      code: obj.luaScript ?? prev?.code ?? '',
      enabled: prev?.enabled ?? true
    });
    seenIds.add(obj.id);
  }

  for (const s of manifestScripts) {
    if (!seenIds.has(s.id)) synced.push(s);
  }
  return synced;
}

export function useServerScriptSync(
  doc: StudioDocumentApi,
  serverManifest: ServerManifestController
): ServerManifestController {
  const [syncErrors, setSyncErrors] = useState<string[] | null>(null);
  const mergedScripts = useMemo(
    () => buildSyncedServerScripts(doc.objects, serverManifest.serverScripts),
    [doc.objects, serverManifest.serverScripts]
  );

  // Keep manifest store updated when Explorer/CodeMirror edits ServerScriptService scripts.
  useEffect(() => {
    const docServerScripts = doc.objects.filter(
      (o) => o.type === 'script' && (o.serviceId ?? 'workspace') === 'serverscriptservice'
    );
    const prevMap = new Map(serverManifest.serverScripts.map((s) => [s.id, s]));
    for (const obj of docServerScripts) {
      const existing = prevMap.get(obj.id);
      if (existing && (existing.name !== obj.name || existing.code !== (obj.luaScript ?? ''))) {
        serverManifest.updateScript(obj.id, { name: obj.name, code: obj.luaScript ?? '' });
      }
    }
  }, [doc.objects, serverManifest]);

  return useMemo<ServerManifestController>(
    () => ({
      ...serverManifest,
      serverScripts: mergedScripts,
      errors: syncErrors ?? serverManifest.errors,
      addScript: () => {
        const id = doc.addObject('script', {
          parentId: null,
          serviceId: 'serverscriptservice',
          luaScript: '-- Server authoritative script\nprint("ServerScript ready")\n'
        });
        return id;
      },
      updateScript: (id, patch) => {
        serverManifest.updateScript(id, patch);
        const obj = doc.objects.find((o) => o.id === id);
        if (obj) {
          const updates: Partial<StudioObject> = {};
          if (patch.name !== undefined) updates.name = patch.name;
          if (patch.code !== undefined) updates.luaScript = patch.code;
          if (Object.keys(updates).length > 0) doc.updateObject(id, updates);
        }
      },
      removeScript: (id) => {
        serverManifest.removeScript(id);
        if (doc.objects.some((o) => o.id === id)) doc.deleteObjects([id]);
      },
      replaceManifest: (manifest) => {
        setSyncErrors(null);
        serverManifest.replaceManifest(manifest);
      },
      validate: () => {
        const scriptRes = normalizeServerScripts(mergedScripts);
        const eventRes = normalizeRemoteEvents(serverManifest.remoteEvents);
        const nextErrors = [...scriptRes.errors, ...eventRes.errors];
        setSyncErrors(nextErrors);
        return nextErrors;
      }
    }),
    [doc, serverManifest, mergedScripts, syncErrors]
  );
}
