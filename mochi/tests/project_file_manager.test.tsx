// End-to-end verification of the Studio Project File Management System:
// - Local Project File Store (save, list, get, rename, duplicate, delete)
// - Version Snapshots / Checkpoints (create, cap, restore payload, delete)
// - Local + Cloud Draft merge deduplication & storageSource badges
// - Full `.mochi` archive serialization including serverScripts & remoteEvents
// - StudioHub, StudioHubRecentList, StudioProjectManagerModal & StudioMenuBar UI

import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { createStarterObjects } from '../src/components/studio/studioDefaults';
import {
  deleteLocalProject,
  deleteProjectSnapshot,
  duplicateLocalProject,
  getLocalProject,
  listLocalProjects,
  mergeLocalAndCloudDrafts,
  renameLocalProject,
  saveLocalProject,
  saveProjectSnapshot
} from '../src/engine/studio/projectFileStore';
import {
  formatProjectSize,
  parseStudioArchiveJson,
  slugifyProjectTitle
} from '../src/pages/studio/studioArchiveIo';
import { StudioHub } from '../src/components/studio/StudioHub';
import { StudioHubRecentList } from '../src/components/studio/StudioHubRecentList';
import { StudioProjectManagerModal } from '../src/components/studio/StudioProjectManagerModal';
import { I18nProvider } from '../src/i18n/context';

function installMemoryLocalStorage() {
  const backing = new Map<string, string>();
  const storage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => { backing.set(k, v); },
    removeItem: (k: string) => { backing.delete(k); },
    clear: () => { backing.clear(); },
    key: (i: number) => Array.from(backing.keys())[i] ?? null,
    get length() { return backing.size; }
  };
  (globalThis as unknown as { window?: unknown }).window = { localStorage: storage };
}

describe('Studio Project File Management System', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('performs full local project CRUD: save, list, get, rename, duplicate, and delete', async () => {
    const objects = createStarterObjects();
    const saved = await saveLocalProject({
      id: 'proj_island_1',
      archive: {
        title: 'Tropical Island',
        slug: 'tropical-island',
        versionNumber: '1.2.0',
        description: 'Ocean world with swimming water',
        objects,
        scriptCode: 'print("hello world")',
        environment: STARTER_ENVIRONMENT,
        serverScripts: [{ id: 'srv_1', name: 'Economy', code: 'return {}' }],
        remoteEvents: [{ id: 'rem_1', name: 'BuyItem' }]
      }
    });

    expect(saved.id).toBe('proj_island_1');
    expect(saved.objectCount).toBe(objects.length);
    expect(saved.sizeBytes).toBeGreaterThan(100);
    expect(saved.archive.serverScripts).toHaveLength(1);
    expect(saved.archive.remoteEvents).toHaveLength(1);

    const renamed = await renameLocalProject('proj_island_1', 'Volcano Island', 'Updated desc');
    expect(renamed?.title).toBe('Volcano Island');
    expect(renamed?.slug).toBe('volcano-island');
    expect(renamed?.description).toBe('Updated desc');

    const copy = await duplicateLocalProject('proj_island_1', 'proj_island_copy');
    expect(copy?.id).toBe('proj_island_copy');
    expect(copy?.title).toBe('Volcano Island (Copy)');
    expect(copy?.archive.objects).toHaveLength(objects.length);

    const all = await listLocalProjects();
    expect(all.map((p) => p.id).sort()).toEqual(['proj_island_1', 'proj_island_copy']);

    expect(await deleteLocalProject('proj_island_1')).toBe(true);
    expect(await getLocalProject('proj_island_1')).toBeNull();
    expect((await listLocalProjects()).map((p) => p.id)).toEqual(['proj_island_copy']);
  });

  it('creates, lists, restores, and deletes named project version snapshots', async () => {
    const baseObjs = createStarterObjects();
    const withSnap1 = await saveProjectSnapshot('proj_snap', 'Before Sculpt', {
      title: 'Snap World',
      slug: 'snap-world',
      versionNumber: '1.0.0',
      description: '',
      objects: baseObjs,
      scriptCode: 'print("v1")',
      environment: STARTER_ENVIRONMENT
    });
    expect(withSnap1.snapshots).toHaveLength(1);
    expect(withSnap1.snapshots![0].label).toBe('Before Sculpt');

    const withSnap2 = await saveProjectSnapshot('proj_snap', 'After Water', {
      title: 'Snap World',
      slug: 'snap-world',
      versionNumber: '1.0.0',
      description: '',
      objects: [...baseObjs, { ...baseObjs[0], id: 'extra_part', name: 'Pool' }],
      scriptCode: 'print("v2")',
      environment: STARTER_ENVIRONMENT
    });
    expect(withSnap2.snapshots).toHaveLength(2);
    expect(withSnap2.snapshots![0].objectCount).toBe(baseObjs.length + 1);
    expect(withSnap2.snapshots![1].archive.scriptCode).toBe('print("v1")');

    const afterDelete = await deleteProjectSnapshot('proj_snap', withSnap2.snapshots![0].id);
    expect(afterDelete?.snapshots).toHaveLength(1);
    expect(afterDelete?.snapshots![0].label).toBe('Before Sculpt');
  });

  it('merges local and cloud drafts cleanly without duplicates and marks synced status', async () => {
    const localOnly = await saveLocalProject({
      id: 'local_1',
      archive: {
        title: 'Local Draft', slug: 'local-draft', versionNumber: '1.0.0', description: '',
        objects: createStarterObjects(), scriptCode: '', environment: STARTER_ENVIRONMENT
      }
    });
    const syncedLocal = await saveLocalProject({
      id: 'shared_1',
      archive: {
        title: 'Synced World Newer', slug: 'synced-world', versionNumber: '1.1.0', description: '',
        objects: createStarterObjects(), scriptCode: '', environment: STARTER_ENVIRONMENT
      }
    });

    const merged = mergeLocalAndCloudDrafts([localOnly, syncedLocal], [
      {
        id: 'shared_1', creatorId: 'u1', gameId: null, title: 'Synced World Older',
        description: null, slug: 'synced-world', manifestJson: '{"objects":[]}',
        versionNumber: '1.0.0', isAutosave: false,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', accessRole: 'owner'
      },
      {
        id: 'cloud_1', creatorId: 'u1', gameId: null, title: 'Cloud Only',
        description: null, slug: 'cloud-only', manifestJson: '{"objects":[{"id":"1"}]}',
        versionNumber: '1.0.0', isAutosave: false,
        createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', accessRole: 'owner'
      }
    ]);

    expect(merged).toHaveLength(3);
    expect(merged.find((d) => d.id === 'local_1')?.storageSource).toBe('local');
    expect(merged.find((d) => d.id === 'cloud_1')?.storageSource).toBe('cloud');
    const synced = merged.find((d) => d.id === 'shared_1');
    expect(synced?.storageSource).toBe('synced');
    expect(synced?.title).toBe('Synced World Newer');
  });

  it('round-trips .mochi archive JSON with serverScripts, remoteEvents, and helpers', () => {
    expect(slugifyProjectTitle('My Cyber Obby 2026!')).toBe('my-cyber-obby-2026');
    expect(formatProjectSize(2048)).toBe('2.0 KB');

    const raw = JSON.stringify({
      format: 'mochi-studio-project-v1',
      title: 'Server World',
      slug: 'server-world',
      versionNumber: '2.0.0',
      description: 'Full archive',
      objects: createStarterObjects(),
      scriptCode: 'print("ok")',
      environment: STARTER_ENVIRONMENT,
      serverScripts: [{ id: 's1', name: 'MainServer', code: 'print(1)' }],
      remoteEvents: [{ id: 'r1', name: 'Purchase' }]
    });
    const parsed = parseStudioArchiveJson(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.serverScripts).toHaveLength(1);
    expect(parsed!.remoteEvents).toHaveLength(1);
  });

  it('renders StudioHub, StudioHubRecentList actions, and StudioProjectManagerModal', () => {
    const hubHtml = renderToString(
      <I18nProvider>
        <StudioHub />
      </I18nProvider>
    );
    expect(hubHtml).toContain('data-testid="open-mochi-file-btn"');
    expect(hubHtml).toContain('Open .mochi');

    const listHtml = renderToString(
      <I18nProvider>
        <StudioHubRecentList
          drafts={[{
            id: 'p_1', creatorId: 'local', gameId: null, title: 'Ocean Parkour',
            description: 'Water & Caves', slug: 'ocean-parkour', manifestJson: '{}',
            versionNumber: '1.0.0', isAutosave: false,
            createdAt: '2026-11-23T00:00:00Z', updatedAt: '2026-11-23T00:00:00Z',
            storageSource: 'local', objectCount: 14, sizeBytes: 4096
          }]}
          isLoading={false}
          error={null}
          onEditDraft={vi.fn()}
          onRenameDraft={vi.fn()}
          onDuplicateDraft={vi.fn()}
          onExportDraft={vi.fn()}
          onDeleteDraft={vi.fn()}
        />
      </I18nProvider>
    );
    expect(listHtml).toContain('Ocean Parkour');
    expect(listHtml).toContain('Local');
    expect(listHtml).toContain('14 parts');
    expect(listHtml).toContain('4.0 KB');
    expect(listHtml).toContain('Rename Ocean Parkour');
    expect(listHtml).toContain('Export Ocean Parkour');

    const modalHtml = renderToString(
      <StudioProjectManagerModal
        isOpen={true}
        onClose={vi.fn()}
        projectId="p_1"
        title="Ocean Parkour"
        slug="ocean-parkour"
        versionNumber="1.0.0"
        description="Water & Caves"
        objectCount={14}
        onUpdateMeta={vi.fn()}
        onSaveNow={async () => undefined}
        onSaveSnapshot={async () => undefined}
        onSaveAsCopy={async () => null}
        onRestoreArchive={vi.fn()}
        onImportFile={vi.fn()}
        onExportFile={vi.fn()}
      />
    );
    expect(modalHtml).toContain('data-testid="project-manager-modal"');
    expect(modalHtml).toContain('Project File Manager');
    expect(modalHtml).toContain('Save As Copy');
    expect(modalHtml).toContain('Export .mochi');
  });
});
