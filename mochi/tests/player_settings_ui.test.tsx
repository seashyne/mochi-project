// Center in-game settings modal, 10-step graphics profile, performance HUD, and categorized sidebar tests

import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { Language } from '../src/i18n/types';
import {
  DEFAULT_GAME_SETTINGS,
  sanitizeGameSettings,
  useGameSettingsStore
} from '../src/store/useGameSettingsStore';
import { computeRenderProfile } from '../src/components/player/applyGameSettings';
import { PlayerSettingsModal } from '../src/components/player/PlayerSettingsModal';
import { PlayerPerfStatsBar } from '../src/components/player/PlayerPerfStatsBar';
import { Sidebar } from '../src/components/Sidebar';
import { UserProfile } from '../src/api/types';

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToStaticMarkup(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

const SAMPLE_USER: UserProfile = {
  id: 'u_settings_1',
  username: 'shyne',
  displayName: 'Shyne',
  numericId: 10082,
  coins: 1250,
  role: 'player',
  createdAt: '2026-01-01T00:00:00.000Z'
};

describe('In-Game Graphics Settings & Center Menu', () => {
  beforeEach(() => {
    useGameSettingsStore.getState().resetDefaults();
  });

  it('computes real render scaling profiles across quality levels 1 to 10', () => {
    const low = computeRenderProfile(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 1 },
      2
    );
    expect(low.effectiveLevel).toBe(1);
    expect(low.pixelRatio).toBe(0.6);
    expect(low.shadows).toBe(false);
    expect(low.bloom).toBe(false);
    expect(low.farPlane).toBeLessThan(400);

    const ultra = computeRenderProfile(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 10, shadowsEnabled: true, bloomEnabled: true },
      2
    );
    expect(ultra.effectiveLevel).toBe(10);
    expect(ultra.pixelRatio).toBe(2);
    expect(ultra.shadows).toBe(true);
    expect(ultra.bloom).toBe(true);
    expect(ultra.bloomIntensity).toBeGreaterThan(0.4);
    expect(ultra.farPlane).toBe(1200);
  });

  it('sanitizes out-of-range settings and updates the zustand store cleanly', () => {
    const clamped = sanitizeGameSettings({ qualityLevel: 99, fov: 12, masterVolume: 150, cameraSensitivity: 9 });
    expect(clamped.qualityLevel).toBe(10);
    expect(clamped.fov).toBe(50);
    expect(clamped.masterVolume).toBe(100);
    expect(clamped.cameraSensitivity).toBe(2);

    useGameSettingsStore.getState().setQualityLevel(9);
    expect(useGameSettingsStore.getState().graphicsMode).toBe('manual');
    expect(useGameSettingsStore.getState().qualityLevel).toBe(9);
  });

  it('renders native modal <dialog> PlayerSettingsModal with 10-step graphics meter, tabs, and switches in Thai & English', () => {
    const thHtml = renderLocale(
      'th',
      <PlayerSettingsModal
        isOpen
        gameTitle="Cyber Drift 3D"
        settings={{ ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 8 }}
        isFullscreen={false}
        initialTab="graphics"
        onClose={() => {}}
        onUpdateSettings={() => {}}
        onSetQualityLevel={() => {}}
        onResetDefaults={() => {}}
        onToggleFullscreen={() => {}}
        onRestartScene={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(thHtml).toContain('<dialog');
    expect(thHtml).toContain('mochi-game-dialog');
    expect(thHtml).toContain('closedby="any"');
    expect(thHtml).toContain('ตั้งค่าในเกม');
    expect(thHtml).toContain('Cyber Drift 3D');
    expect(thHtml).toContain('ระดับคุณภาพกราฟิก');
    expect(thHtml).toContain('สูง · 8/10');
    expect(thHtml).toContain('role="tablist"');
    expect(thHtml).toContain('role="tab"');
    expect(thHtml).toContain('aria-selected="true"');
    expect(thHtml).toContain('mochi-switch-input');
    expect(thHtml).toContain('กลับเข้าสู่เกม');
    expect(thHtml).toContain('ออกจากเกม');

    const enHtml = renderLocale(
      'en',
      <PlayerSettingsModal
        isOpen
        gameTitle="Neon Sky Obby"
        settings={DEFAULT_GAME_SETTINGS}
        isFullscreen={false}
        initialTab="settings"
        onClose={() => {}}
        onUpdateSettings={() => {}}
        onSetQualityLevel={() => {}}
        onResetDefaults={() => {}}
        onToggleFullscreen={() => {}}
        onRestartScene={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(enHtml).toContain('Game Menu');
    expect(enHtml).toContain('Master Volume');
    expect(enHtml).toContain('Ambient');
    expect(enHtml).toContain('3D Spatial Audio');

    const thControlsHtml = renderLocale(
      'th',
      <PlayerSettingsModal
        isOpen
        gameTitle="Cyber Drift 3D"
        settings={DEFAULT_GAME_SETTINGS}
        isFullscreen={false}
        initialTab="controls"
        onClose={() => {}}
        onUpdateSettings={() => {}}
        onSetQualityLevel={() => {}}
        onResetDefaults={() => {}}
        onToggleFullscreen={() => {}}
        onRestartScene={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(thControlsHtml).toContain('เคลื่อนที่ตัวละคร');
    expect(thControlsHtml).toContain('กระโดด');
    expect(thControlsHtml).toContain('ความไวกล้อง');
    expect(thControlsHtml).toContain('กลับทิศทางกล้องแนวตั้ง');
  });

  it('renders live FPS / draw calls bar when enabled and hides it when disabled', () => {
    const hiddenHtml = renderLocale(
      'en',
      <PlayerPerfStatsBar
        visible={false}
        stats={{ fps: 60, frameTimeMs: 16.6, drawCalls: 42, triangles: 8400, qualityLevel: 7, pixelRatio: 1.35 }}
      />
    );
    expect(hiddenHtml).toBe('');

    const visibleHtml = renderLocale(
      'en',
      <PlayerPerfStatsBar
        visible
        stats={{ fps: 59.6, frameTimeMs: 16.7, drawCalls: 42, triangles: 8400, qualityLevel: 8, pixelRatio: 1.55 }}
      />
    );
    expect(visibleHtml).toContain('60 FPS');
    expect(visibleHtml).toContain('16.7 ms');
    expect(visibleHtml).toContain('42 draws');
    expect(visibleHtml).toContain('Q8 (1.6x)');
  });

  it('renders the redesigned categorized Sidebar with coin balance and in-game graphics quick action', () => {
    const html = renderLocale(
      'th',
      <Sidebar
        user={SAMPLE_USER}
        isOpen
        overlay
        activeSection="player"
        onSelectSection={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
        onClose={() => {}}
        onOpenGameSettings={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(html).toContain('สำรวจ');
    expect(html).toContain('สังคม');
    expect(html).toContain('อวาตาร์และร้านค้า');
    expect(html).toContain('บัญชี');
    expect(html).toContain('1,250');
    expect(html).toContain('กลับเข้าสู่เกม');
    expect(html).toContain('กราฟิก');
    expect(html).toContain('ออกจากเกม');

    const portalHtml = renderLocale(
      'th',
      <Sidebar
        user={SAMPLE_USER}
        isOpen
        activeSection="home"
        onSelectSection={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
      />
    );
    expect(portalHtml).toContain('mochi-sidebar-portal');
    expect(portalHtml).not.toContain('bg-white/95');
  });

  it('contains zero invalid Tailwind v3 unbracketed opacity modifiers in sidebar and player UI', () => {
    const root = path.resolve(__dirname, '..');
    const files = [
      'src/components/Sidebar.tsx',
      'src/components/SidebarHeader.tsx',
      'src/components/player/GameLaunchOverlay.tsx',
      'src/components/player/PlayerSettingsModal.tsx',
      'src/components/player/PlayerSettingsFooter.tsx',
      'src/components/player/PlayerGraphicsPanel.tsx',
      'src/components/player/PlayerPlayersPanel.tsx',
      'src/components/player/PlayerAudioPanel.tsx',
      'src/components/player/PlayerAudioDevicesCard.tsx',
      'src/components/player/PlayerControlsPanel.tsx',
      'src/components/player/PlayerCustomizePanel.tsx',
      'src/components/player/PlayerReportPanel.tsx',
      'src/components/player/PlayerSettingsPanels.tsx',
      'src/components/player/FloatingPlayerHud.tsx',
      'src/components/player/PlayerStageOverlays.tsx',
      'src/components/player/PlayerChatDrawer.tsx',
      'src/components/player/PlayerLeaderboardOverlay.tsx',
      'src/components/MochiNavbar.tsx',
      'src/components/theme/ThemeBuyModal.tsx'
    ];
    const invalidOpacity =
      /(?:bg|text|border|from|via|to|ring)-[^\s"'`]+\/(?:1[1-46-9]|2[1-46-9]|3[1-46-9]|4[1-46-9]|5[1-46-9]|6[1-46-9]|7[1-46-9]|8[1-46-9]|9[1-46-9]|[1-46-9])\b/g;
    for (const file of files) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      const matches = source.match(invalidOpacity) ?? [];
      expect(matches, `${file} has dropped Tailwind v3 opacity classes`).toEqual([]);
    }
  });
});
