// M4-3 UI & standards tests: dedicated inline Publish page, 3-track versioning UI,
// Cloud + Local release merge, Experience Settings Release Version removal, and 5-locale parity.

import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, translations } from '../src/i18n/context';
import type { Language } from '../src/i18n/registry';
import { StudioPublishPage } from '../src/components/studio/StudioPublishPage';
import { mergeCloudAndLocalReleases } from '../src/components/studio/studioPublishHelpers';
import {
  StudioPublishedReleasesTab,
  StudioSaveVersionsTab
} from '../src/components/studio/StudioVersionHistoryPanels';
import { StudioProjectManagerModal } from '../src/components/studio/StudioProjectManagerModal';
import { ExperienceSettingsModal } from '../src/components/studio/shell/ExperienceSettingsModal';
import { DEFAULT_EXPERIENCE_SETTINGS } from '../src/engine/studio/experienceSettings';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { StudioViewport } from '../src/pages/studio/StudioViewport';
import { makeProdPart, makeViewportProps, plain } from './e2e_prod_helpers';

const M4_3_FILES = [
  'src/pages/StudioPage.tsx',
  'src/pages/studio/useStudioVersioning.ts',
  'src/pages/studio/useStudioSavePublish.ts',
  'src/pages/studio/useStudioPageOps.ts',
  'src/pages/studio/StudioViewport.tsx',
  'src/pages/studio/StudioModals.tsx',
  'src/components/studio/useStudioPublish.ts',
  'src/components/studio/useStudioHubProjects.ts',
  'src/components/studio/team/useStudioTeamBridge.ts',
  'src/components/studio/shell/ExperienceSettingsBasicTabs.tsx',
  'src/components/studio/shell/ExperienceSettingsModal.tsx',
  'src/components/studio/StudioPublishPage.tsx',
  'src/components/studio/StudioPublishStatusBar.tsx',
  'src/components/studio/studioPublishHelpers.ts',
  'src/components/studio/StudioPublishForm.tsx',
  'src/components/studio/StudioVersionHistoryPanels.tsx',
  'src/components/studio/StudioProjectManagerModal.tsx'
];

describe('M4-3 Publish Page, Experience Settings & Compliance UI', () => {
  it('StudioPublishPage renders 3-track versioning, linked gameId, changelog, and preserves input order', () => {
    const html = renderToString(
      <I18nProvider initialLocale="en">
        <StudioPublishPage
          projectId="proj_m43" title="Sky Obby" slug="sky-obby" versionNumber="1.2.0"
          saveVersion={4} gameVersion="1.2.0" publishVersion="1.1.0" publishedVersionId="ver_live_110"
          gameId="game_linked_42" changelog="Added lava bridge" isDirty description="Live experience"
          objects={[makeProdPart('p1')]} notice={null} error={null} isPublishing={false} progress={null}
          onTitleChange={vi.fn()} onSlugChange={vi.fn()} onVersionChange={vi.fn()} onDescriptionChange={vi.fn()}
          onChangelogChange={vi.fn()} onSubmit={vi.fn()} onSaveDraftNow={async () => undefined}
          onExportMochi={vi.fn()} onImportMochi={vi.fn()} onClose={vi.fn()}
        />
      </I18nProvider>
    );

    const text = plain(html);
    expect(text).toContain('data-testid="studio-publish-page"');
    expect(text).toContain('data-testid="studio-publish-status-bar"');
    expect(text).toContain('Save #4');
    expect(text).toContain('v1.2.0');
    expect(text).toContain('LIVE v1.1.0');
    expect(text).toContain('game_linked_42');
    expect(text).toContain('Added lava bridge');
    expect(text).toContain('+patch (1.2.1)');
    expect(text).toContain('Publish Update to Live Game');
    expect(html.match(/<button[^>]*type="submit"/g)).toHaveLength(1);
    expect(html).toContain('form="studio-publish-form"');
    expect(text).toContain('Export .mochi');
    expect(text).toContain('Import .mochi');

    // Verify first 3 input[type="text"] elements remain Title, Slug, Game Version
    const textInputMatches = [...html.matchAll(/<input[^>]*type="text"[^>]*>/g)].map((m) => m[0]);
    expect(textInputMatches.length).toBe(3);
    expect(textInputMatches[0]).toContain('Sky Obby');
    expect(textInputMatches[1]).toContain('sky-obby');
    expect(textInputMatches[2]).toContain('1.2.0');
  });

  it('StudioViewport view="publish" renders inline without modal overlay and renders all 5 locales cleanly', () => {
    const locales: Language[] = ['en', 'th', 'ja', 'zh', 'id'];
    for (const lang of locales) {
      const html = renderToString(
        <I18nProvider initialLocale={lang}>
          <StudioViewport
            {...makeViewportProps({
              view: 'publish',
              publish: {
                ...makeViewportProps({ view: 'publish' }).publish,
                saveVersion: 7,
                gameVersion: '2.0.0',
                publishVersion: null,
                gameId: null
              }
            })}
          />
        </I18nProvider>
      );
      const text = plain(html);
      expect(text).toContain('data-testid="studio-publish-page"');
      expect(text).not.toContain('role="dialog"');
      expect(text).not.toContain('fixed inset-0');
      expect(text).toContain(`${translations[lang].studio.saveVersionPrefix}7`);
    }
  });

  it('mergeCloudAndLocalReleases merges Cloud game_versions with local cache and history tabs render source badges', () => {
    const merged = mergeCloudAndLocalReleases(
      [
        {
          id: 'ver_cloud_2',
          gameId: 'g_1',
          versionNumber: '1.1.0',
          changelog: 'Cloud release 2',
          bundleUrl: 'https://tonnam.online/games/x',
          manifestJson: JSON.stringify({ objects: [makeProdPart('p1'), makeProdPart('p2')] }),
          status: 'published',
          publishedAt: '2026-12-06T10:00:00Z',
          createdAt: '2026-12-06T10:00:00Z'
        }
      ],
      'ver_cloud_2',
      [
        {
          id: 'rel_local_dup',
          versionNumber: '1.1.0',
          releaseNotes: 'Local copy of 2',
          publishedAt: '2026-12-06T10:00:00Z',
          objectCount: 2,
          publishedVersionId: 'ver_cloud_2',
          gameId: 'g_1',
          archive: {
            format: 'mochi-studio-project-v1',
            title: 'X',
            slug: 'x',
            versionNumber: '1.1.0',
            description: '',
            objects: [makeProdPart('p1')],
            scriptCode: '',
            environment: STARTER_ENVIRONMENT
          }
        },
        {
          id: 'rel_local_1',
          versionNumber: '1.0.0',
          releaseNotes: 'Initial local release',
          publishedAt: '2026-12-05T10:00:00Z',
          objectCount: 1,
          publishedVersionId: 'ver_local_1',
          gameId: 'g_1',
          archive: {
            format: 'mochi-studio-project-v1',
            title: 'X',
            slug: 'x',
            versionNumber: '1.0.0',
            description: '',
            objects: [makeProdPart('p1')],
            scriptCode: '',
            environment: STARTER_ENVIRONMENT
          }
        }
      ],
      'X',
      'x'
    );

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ source: 'cloud', isLive: true, objectCount: 2 });
    expect(merged[1]).toMatchObject({ source: 'local', versionNumber: '1.0.0' });

    const relHtml = renderToString(
      <StudioPublishedReleasesTab releases={merged} onLoadReleaseIntoStudio={vi.fn()} />
    );
    expect(relHtml).toContain('Cloud History');
    expect(relHtml).toContain('Local Cache');
    expect(relHtml).toContain('LIVE');

    const chunkedCloudOnlyHtml = renderToString(
      <StudioPublishedReleasesTab
        releases={[{
          id: 'ver_chunked', versionNumber: '2.0.0', notes: 'Chunked v2', publishedAt: '2026-12-06T12:00:00Z',
          objectCount: 500, source: 'cloud', isLive: true, archive: null, rawManifestJson: '{"chunked":true}'
        }]}
        onLoadReleaseIntoStudio={vi.fn()}
      />
    );
    expect(chunkedCloudOnlyHtml).not.toContain('Load into Studio');

    const saveHtml = renderToString(
      <StudioSaveVersionsTab
        snapshots={[
          {
            id: 'snap_1',
            label: 'Checkpoint A',
            createdAt: '2026-12-06T09:00:00Z',
            objectCount: 3,
            saveVersion: 8,
            archive: merged[1].archive!
          }
        ]}
        onCreateCheckpoint={async () => undefined}
        onRestoreArchive={vi.fn()}
        onDeleteCheckpoint={async () => undefined}
      />
    );
    expect(saveHtml).toContain('Save #8');
    expect(saveHtml).toContain('Checkpoint A');
  });

  it('ExperienceSettingsModal removes Release Version field, renders Open Publish Page hint, and supports 5 locales + no provider', () => {
    const noProviderHtml = renderToString(
      <ExperienceSettingsModal
        open
        onClose={vi.fn()}
        title="R4 World"
        slug="r4-world"
        description="Desc"
        settings={DEFAULT_EXPERIENCE_SETTINGS}
        onUpdateMeta={vi.fn()}
        onChange={vi.fn()}
        onReset={vi.fn()}
        onOpenPublish={vi.fn()}
      />
    );
    expect(noProviderHtml).not.toContain('Release Version');
    expect(noProviderHtml).toContain('Versioning &amp; Releases');
    expect(noProviderHtml).toContain('data-testid="exp-settings-open-publish-btn"');

    for (const lang of ['en', 'th', 'ja', 'zh', 'id'] as Language[]) {
      const html = renderToString(
        <I18nProvider initialLocale={lang}>
          <ExperienceSettingsModal
            open
            onClose={vi.fn()}
            title="R4 World"
            slug="r4-world"
            description="Desc"
            settings={DEFAULT_EXPERIENCE_SETTINGS}
            onUpdateMeta={vi.fn()}
            onChange={vi.fn()}
            onReset={vi.fn()}
            onOpenPublish={vi.fn()}
          />
        </I18nProvider>
      );
      expect(html).toContain('data-testid="exp-settings-open-publish-btn"');
    }
  });

  it('StudioProjectManagerModal displays optional 3-track summary cleanly', () => {
    const html = renderToString(
      <StudioProjectManagerModal
        isOpen onClose={vi.fn()} projectId="p_1" title="Manager World" slug="manager-world"
        versionNumber="1.5.0" saveVersion={12} publishVersion="1.4.0" gameId="g_mgr_1"
        description="Desc" objectCount={10} onUpdateMeta={vi.fn()}
        onSaveNow={async () => undefined} onSaveSnapshot={async () => undefined} onSaveAsCopy={async () => null}
        onRestoreArchive={vi.fn()} onImportFile={vi.fn()} onExportFile={vi.fn()}
      />
    );
    const text = plain(html);
    expect(text).toContain('Save #12');
    expect(text).toContain('Published v1.4.0');
    expect(text).toContain('g_mgr_1');
  });

  it('all M4-3 files comply with line ceilings, Studio token rules, and zero emojis', () => {
    const forbiddenTokens =
      /(\b(bg|text|border|accent)-(emerald|amber|rose|violet|indigo|sky|red|green|purple|pink|orange|slate|gray|zinc|neutral)-[0-9]{3})|mochi-input|mochi-btn-primary|shadow-mochi-cyan/;
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const rel of M4_3_FILES) {
      const content = readFileSync(join(__dirname, '..', rel), 'utf-8');
      const lineCount = content.split('\n').length;
      if (rel === 'src/pages/StudioPage.tsx') {
        expect(lineCount, `${rel} exceeded 275 lines`).toBeLessThanOrEqual(275);
      } else {
        expect(lineCount, `${rel} exceeded 300 lines`).toBeLessThanOrEqual(300);
      }
      expect(content, `${rel} has forbidden CSS class`).not.toMatch(forbiddenTokens);
      expect(content, `${rel} contains Unicode emoji`).not.toMatch(emojiRegex);
    }
  });
});
