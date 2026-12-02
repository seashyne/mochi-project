// Tests for modern Studio workspace management, WorkspaceModeMenu, live-wired
// StudioPreferences store & camera rig preferences, 2-pane Settings Center,
// Hub Grid/List/Sort controls, and native <dialog> Project File Manager.

import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { I18nProvider } from '../src/i18n/context';
import {
  DEFAULT_STUDIO_PREFERENCES,
  sanitizeStudioPreferences,
  useStudioPreferences
} from '../src/store/useStudioPreferences';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { StudioWorkspaceCustomizer } from '../src/components/studio/shell/StudioWorkspaceCustomizer';
import { WorkspaceModeMenu } from '../src/components/studio/shell/WorkspaceModeMenu';
import { StudioHub } from '../src/components/studio/StudioHub';
import { StudioHubRecentList } from '../src/components/studio/StudioHubRecentList';
import { StudioProjectManagerModal } from '../src/components/studio/StudioProjectManagerModal';
import { ALL_PANELS } from './shellFixtures';

describe('Studio Workspace Management & Configurable Preferences', () => {
  beforeEach(() => {
    useStudioPreferences.setState({ ...DEFAULT_STUDIO_PREFERENCES });
  });

  it('sanitizes, updates, and resets StudioPreferences cleanly', () => {
    const clean = sanitizeStudioPreferences({
      orbitSensitivity: 99,
      flySpeed: 2,
      cameraFov: 140,
      invertOrbitY: true,
      showGrid: false,
      autosaveIntervalSec: 999 as never,
      defaultStartupWorkspace: 'invalid' as never,
      hubViewMode: 'list',
      hubSortBy: 'parts'
    });
    expect(clean.orbitSensitivity).toBe(2.0);
    expect(clean.flySpeed).toBe(4);
    expect(clean.cameraFov).toBe(90);
    expect(clean.invertOrbitY).toBe(true);
    expect(clean.showGrid).toBe(false);
    expect(clean.autosaveIntervalSec).toBe(30);
    expect(clean.defaultStartupWorkspace).toBe('balanced');
    expect(clean.hubViewMode).toBe('list');
    expect(clean.hubSortBy).toBe('parts');

    useStudioPreferences.getState().updatePreferences({
      flySpeed: 24,
      autosaveIntervalSec: 60,
      defaultStartupWorkspace: 'map_builder'
    });
    expect(useStudioPreferences.getState().flySpeed).toBe(24);
    expect(useStudioPreferences.getState().autosaveIntervalSec).toBe(60);
    expect(useStudioPreferences.getState().defaultStartupWorkspace).toBe('map_builder');

    useStudioPreferences.getState().resetPreferences();
    expect(useStudioPreferences.getState().flySpeed).toBe(12);
    expect(useStudioPreferences.getState().defaultStartupWorkspace).toBe('balanced');
  });

  it('applies live orbit sensitivity and invertOrbitY to StudioCameraRig', () => {
    const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 1000);
    const rig = new StudioCameraRig(cam);
    const startPhi = rig.getState().phi;

    rig.setPreferences({ orbitSensitivity: 2.0, invertOrbitY: true, flySpeed: 24 });
    rig.orbit(0, 10);
    expect(rig.getState().phi).toBeGreaterThan(startPhi);
  });

  it('renders 2-pane StudioWorkspaceCustomizer with preferences and shortcuts tabs', () => {
    const prefsHtml = renderToString(
      <I18nProvider initialLocale="en">
        <StudioWorkspaceCustomizer
          open
          initialTab="preferences"
          onClose={vi.fn()}
          activePresetId="map_builder"
          panels={ALL_PANELS}
          customLayouts={[]}
          onApplyPreset={vi.fn()}
          onApplyCustomLayout={vi.fn()}
          onSaveCustomLayout={vi.fn()}
          onDeleteCustomLayout={vi.fn()}
          onTogglePanel={vi.fn()}
          onResetLayout={vi.fn()}
        />
      </I18nProvider>
    );
    expect(prefsHtml).toContain('studio-customizer-tab-layout');
    expect(prefsHtml).toContain('studio-customizer-tab-tokens');
    expect(prefsHtml).toContain('studio-customizer-tab-preferences');
    expect(prefsHtml).toContain('studio-customizer-tab-shortcuts');
    expect(prefsHtml).toContain('Orbit Sensitivity');
    expect(prefsHtml).toContain('Fly Speed');
    expect(prefsHtml).toContain('Auto-Save Crash Recovery');
    expect(prefsHtml).toContain('Default Startup Workspace');

    const shortcutsHtml = renderToString(
      <I18nProvider initialLocale="en">
        <StudioWorkspaceCustomizer
          open
          initialTab="shortcuts"
          onClose={vi.fn()}
          activePresetId="balanced"
          panels={ALL_PANELS}
          customLayouts={[]}
          onApplyPreset={vi.fn()}
          onApplyCustomLayout={vi.fn()}
          onSaveCustomLayout={vi.fn()}
          onDeleteCustomLayout={vi.fn()}
          onTogglePanel={vi.fn()}
          onResetLayout={vi.fn()}
        />
      </I18nProvider>
    );
    expect(shortcutsHtml).toContain('Studio Keyboard Shortcuts');
    expect(shortcutsHtml).toContain('Open Global Command Palette');
  });

  it('renders WorkspaceModeMenu with active workspace name on the top bar', () => {
    const html = renderToString(
      <WorkspaceModeMenu
        activePresetId="map_builder"
        onApplyPreset={vi.fn()}
        onOpenCustomizer={vi.fn()}
      />
    );
    expect(html).toContain('data-testid="studio-customize-workspace-btn"');
    expect(html).toContain('Map &amp; Terrain');
  });

  it('renders Hub Grid/List/Sort controls, startup workspace selector, and native Project Manager dialog', () => {
    const hubHtml = renderToString(
      <I18nProvider initialLocale="en">
        <StudioHub />
      </I18nProvider>
    );
    expect(hubHtml).toContain('data-testid="hub-sort-select"');
    expect(hubHtml).toContain('data-testid="hub-view-grid-btn"');
    expect(hubHtml).toContain('data-testid="hub-view-list-btn"');
    expect(hubHtml).toContain('data-testid="hub-startup-workspace-select"');

    const listHtml = renderToString(
      <I18nProvider initialLocale="en">
        <StudioHubRecentList
          viewMode="list"
          drafts={[{
            id: 'p_list', creatorId: 'local', gameId: null, title: 'Sky Island',
            description: 'Floating blocks', slug: 'sky-island', manifestJson: '{}',
            versionNumber: '1.2.0', isAutosave: false,
            createdAt: '2026-11-23T00:00:00Z', updatedAt: '2026-11-23T00:00:00Z',
            storageSource: 'local', objectCount: 42, sizeBytes: 8192
          }]}
          isLoading={false}
          error={null}
          onEditDraft={vi.fn()}
        />
      </I18nProvider>
    );
    expect(listHtml).toContain('Sky Island');
    expect(listHtml).toContain('42 parts');

    const pmHtml = renderToString(
      <StudioProjectManagerModal
        isOpen
        onClose={vi.fn()}
        projectId="p_1"
        title="Sky Island"
        slug="sky-island"
        versionNumber="1.2.0"
        description="Floating blocks"
        objectCount={42}
        onUpdateMeta={vi.fn()}
        onSaveNow={async () => undefined}
        onSaveSnapshot={async () => undefined}
        onSaveAsCopy={async () => null}
        onRestoreArchive={vi.fn()}
        onImportFile={vi.fn()}
        onExportFile={vi.fn()}
      />
    );
    expect(pmHtml).toContain('<dialog');
    expect(pmHtml).toContain('closedby="any"');
    expect(pmHtml).toContain('Project File Manager');
  });
});
