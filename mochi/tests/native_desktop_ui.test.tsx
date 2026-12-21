import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NativeWindowBar, NativeWindowControls } from '../src/components/common/NativeWindowBar';
import { MochiBrandMark } from '../src/components/common/MochiBrandMark';
import { AppLoadingScreen } from '../src/apps/shared/AppLoadingScreen';
import { StudioHub } from '../src/components/studio/StudioHub';
import { I18nProvider } from '../src/i18n/context';
import { NativePlayerWelcome } from '../src/components/player/NativePlayerWelcome';
import { INITIAL_GAMES } from './catalogFixtures';
import {
  closeNativeWindow,
  isNativeWindowMaximized,
  minimizeNativeWindow,
  startNativeWindowDrag,
  toggleMaximizeNativeWindow
} from '../src/native/tauriWindowBridge';

describe('Bespoke Native Desktop App Shell & UX', () => {
  it('renders frameless NativeWindowBar with drag region and window controls for Studio and Player', () => {
    const studioBar = renderToString(
      <NativeWindowBar appMode="studio" subtitle="Project Workbench" forceShow />
    );
    expect(studioBar).toContain('MOCHI STUDIO');
    expect(studioBar).toContain('data-tauri-drag-region');
    expect(studioBar).toContain('Minimize window');
    expect(studioBar).toContain('Maximize window');
    expect(studioBar).toContain('Close window');

    const playerBar = renderToString(
      <NativeWindowBar appMode="player" subtitle="HOME" forceShow />
    );
    expect(playerBar).toContain('MOCHI PLAYER');

    const compactControls = renderToString(<NativeWindowControls forceShow compact />);
    expect(compactControls).toContain('native-window-controls');
  });

  it('renders bespoke Mochi brand mark and Engine boot splash', () => {
    const mark = renderToString(<MochiBrandMark size={32} variant="studio" />);
    expect(mark).toContain('<svg');

    const splash = renderToString(<AppLoadingScreen mode="studio" />);
    expect(splash).toContain('MOCHI STUDIO');
    expect(splash).toContain('Preparing 3D Workspace...');
  });

  it('renders StudioHub as a standalone desktop workbench with left navigation rail', () => {
    const html = renderToString(
      <I18nProvider>
        <StudioHub />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="studio-hub-landing"');
    expect(html).toContain('data-testid="studio-hub-sidebar"');
    expect(html).toContain('New Blank Project');
    expect(html).toContain('Open .mochi');
    expect(html).toContain('Saved on Device');
    expect(html).toContain('template-chooser-section');
    expect(html).toContain('recent-drafts-section');
  });

  it('renders NativePlayerWelcome for installed desktop Player without marketing web chrome', () => {
    const noop = () => {};
    const html = renderToString(
      <I18nProvider initialLocale="en">
        <NativePlayerWelcome
          games={INITIAL_GAMES}
          onOpenSignIn={noop}
          onOpenSignUp={noop}
          onRequestPlay={noop}
          onInspectGame={noop}
          onBrowseCatalog={noop}
        />
      </I18nProvider>
    );
    expect(html).toContain('Details · Neon Sky Obby');
    expect(html).toContain('native-player-welcome');
    expect(html).toContain('DESKTOP APP');
    expect(html).toContain('Featured 3D Worlds');
  });

  it('degrades window bridge commands to safe no-ops on pure web', async () => {
    await expect(minimizeNativeWindow()).resolves.toBeUndefined();
    await expect(toggleMaximizeNativeWindow()).resolves.toBe(false);
    await expect(isNativeWindowMaximized()).resolves.toBe(false);
    await expect(startNativeWindowDrag()).resolves.toBeUndefined();
    await expect(closeNativeWindow()).resolves.toBeUndefined();
  });
});
