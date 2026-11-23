// End-to-end verification of the 3 Studio professional upgrades:
// 1. Auto 3D Thumbnail Snapshot persistence & Hub card rendering
// 2. 3D Spatial Sound object (`type: 'sound'`), 3D marker mesh, StudioSoundInspector, and PlaytestSoundLoop
// 3. Live Playtest Performance Profiler (`PlaytestProfiler` + `StudioPlaytestProfiler`)

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { createStarterObjects } from '../src/components/studio/studioDefaults';
import { saveLocalProject, localProjectToDraft } from '../src/engine/studio/projectFileStore';
import { parseStudioArchiveJson } from '../src/pages/studio/studioArchiveIo';
import { StudioHubRecentList } from '../src/components/studio/StudioHubRecentList';
import { I18nProvider } from '../src/i18n/context';
import { DEFAULT_SOUND, normalizeSound } from '../src/engine/studio/soundTypes';
import { buildObjectMesh } from '../src/engine/studio/studioMeshBuilder';
import { StudioAdvancedInspector } from '../src/components/studio/StudioAdvancedInspector';
import { PlaytestSoundLoop } from '../src/engine/runtime/playtestSoundLoop';
import { PlaytestProfiler } from '../src/engine/runtime/playtestProfiler';
import { StudioPlaytestProfiler } from '../src/components/studio/StudioPlaytestProfiler';
import type { AudioBus } from '../src/engine/runtime/audioBus';
import type { StudioObject } from '../src/engine/studio/types';

const SAMPLE_THUMB = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';

describe('1. Auto 3D Thumbnail Snapshots', () => {
  it('persists thumbnailUrl through local project storage, .mochi archive parsing, and Hub cards', async () => {
    const backing = new Map<string, string>();
    (globalThis as unknown as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => backing.get(k) ?? null,
        setItem: (k: string, v: string) => { backing.set(k, v); },
        removeItem: (k: string) => { backing.delete(k); },
        clear: () => { backing.clear(); },
        key: (i: number) => Array.from(backing.keys())[i] ?? null,
        get length() { return backing.size; }
      }
    };

    const saved = await saveLocalProject({
      id: 'proj_thumb_1',
      archive: {
        title: 'Thumb Island',
        slug: 'thumb-island',
        versionNumber: '1.0.0',
        description: 'Preview test',
        objects: createStarterObjects(),
        scriptCode: '',
        environment: STARTER_ENVIRONMENT,
        thumbnailUrl: SAMPLE_THUMB
      }
    });

    expect(saved.thumbnailUrl).toBe(SAMPLE_THUMB);
    const parsed = parseStudioArchiveJson(JSON.stringify(saved.archive));
    expect(parsed?.thumbnailUrl).toBe(SAMPLE_THUMB);

    const draft = localProjectToDraft(saved);
    const html = renderToString(
      <I18nProvider>
        <StudioHubRecentList drafts={[draft]} isLoading={false} error={null} onEditDraft={vi.fn()} />
      </I18nProvider>
    );
    expect(html).toContain(`<img src="${SAMPLE_THUMB}"`);
  });
});

describe('2. 3D Spatial Sound Object & Runtime Playback', () => {
  it('builds a 3D speaker marker mesh, renders StudioSoundInspector, and fires spatial/looped audio in PlaytestSoundLoop', () => {
    const soundObj: StudioObject = {
      id: 'snd_waterfall',
      name: 'WaterfallAmbience',
      type: 'sound',
      position: { x: 4, y: 2, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: '#38bdf8',
      sound: normalizeSound({
        soundId: 'swoosh',
        bus: 'ambient',
        volume: 0.8,
        looped: true,
        loopIntervalSec: 1.5,
        playOnStart: true,
        spatial: true,
        maxDistance: 20
      })
    };

    const mesh = buildObjectMesh(soundObj);
    expect(mesh.children.length).toBeGreaterThanOrEqual(3);

    const inspectorHtml = renderToString(
      <StudioAdvancedInspector selectedObject={soundObj} objects={[soundObj]} onUpdate={vi.fn()} />
    );
    expect(inspectorHtml).toContain('3D Spatial Sound');
    expect(inspectorHtml).toContain('data-testid="studio-sound-inspector"');
    expect(inspectorHtml).toContain('Preview Sound');

    const played: Array<{ name: string; opts: Record<string, unknown> }> = [];
    const mockAudio = {
      play: (name: string, opts: Record<string, unknown>) => played.push({ name, opts }),
      playSample: vi.fn(),
      loadSample: vi.fn()
    } as unknown as AudioBus;

    const loop = new PlaytestSoundLoop(mockAudio);
    loop.mount([soundObj]);
    expect(loop.count).toBe(1);
    expect(played).toHaveLength(1);
    expect(played[0].name).toBe('swoosh');

    // Out of range (distance 100m > maxDistance 20m) -> skipped
    loop.update(2.0, { x: 100, y: 2, z: 0 });
    expect(played).toHaveLength(1);

    // Within range (distance 2m <= 20m) -> fires looped sound
    loop.update(2.0, { x: 6, y: 2, z: 0 });
    expect(played).toHaveLength(2);
    expect(DEFAULT_SOUND.spatial).toBe(true);
    loop.dispose();
  });
});

describe('3. Live Playtest Performance Profiler (F3)', () => {
  it('records rolling frame, physics, script, and WebGL metrics and renders the Profiler HUD', () => {
    const profiler = new PlaytestProfiler();
    for (let i = 0; i < 15; i++) {
      profiler.recordFrame({
        dtSec: 1 / 60,
        frameMs: 8.4,
        physicsMs: 1.2,
        scriptMs: 0.7,
        drawCalls: 42,
        triangles: 18500,
        objectCount: 64,
        bodyCount: 38,
        activeScripts: 5
      });
    }
    const stats = profiler.snapshot();
    expect(stats.fps).toBeGreaterThanOrEqual(55);
    expect(stats.drawCalls).toBe(42);
    expect(stats.triangles).toBe(18500);
    expect(stats.bodyCount).toBe(38);
    expect(stats.fpsHistory.length).toBeGreaterThan(0);

    const hudHtml = renderToString(<StudioPlaytestProfiler getStats={() => stats} />);
    expect(hudHtml).toContain('data-testid="playtest-profiler-hud"');
    expect(hudHtml).toContain('Profiler (F3)');
    expect(hudHtml).toContain('42');
    expect(hudHtml).toContain('18500');
  });
});
