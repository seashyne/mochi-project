// Full-screen player UI tests: in-app launch overlay, floating glass HUD, left overlay menu, and shell invariants

import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { Language } from '../src/i18n/types';
import { GameLaunchOverlay } from '../src/components/player/GameLaunchOverlay';
import { PlayerControlsBar } from '../src/components/player/PlayerControlsBar';
import { Sidebar } from '../src/components/Sidebar';
import { INITIAL_GAMES } from './catalogFixtures';
import { UserProfile } from '../src/api/types';

const ROOT = path.resolve(__dirname, '..');

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToString(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

const SAMPLE_USER: UserProfile = {
  id: 'u_test_1',
  username: 'mochi_player',
  displayName: 'Mochi Player',
  numericId: 10082,
  coins: 250,
  role: 'player',
  createdAt: '2026-01-01T00:00:00.000Z'
};

describe('Full-Screen Player Experience UI', () => {
  it('renders GameLaunchOverlay with cover art, progress bar, menu toggle, and leave control in Thai & English', () => {
    const thHtml = renderLocale(
      'th',
      <GameLaunchOverlay
        game={INITIAL_GAMES[2]}
        phase="loading"
        isMenuOpen={false}
        onToggleMenu={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(thHtml).toContain('Cyber Drift 3D');
    expect(thHtml).toContain('game-cover-empty');
    expect(thHtml).toContain('กำลังโหลดโลก 3 มิติ...');
    expect(thHtml).toContain('เมนู');
    expect(thHtml).toContain('ออกจากเกม');
    expect(thHtml).toContain('role="progressbar"');
    expect(thHtml).not.toContain('aria-valuenow');
    expect(thHtml).not.toMatch(/>\d+%<\/span>/);

    const enHtml = renderLocale(
      'en',
      <GameLaunchOverlay
        game={INITIAL_GAMES[0]}
        phase="connecting"
        isMenuOpen
        onToggleMenu={() => {}}
        onLeaveGame={() => {}}
      />
    );
    expect(enHtml).toContain('Neon Sky Obby');
    expect(enHtml).toContain('Connecting to live server...');
    expect(enHtml).toContain('role="progressbar"');
    expect(enHtml).not.toContain('aria-valuenow');
    expect(enHtml).not.toMatch(/>\d+%<\/span>/);
    expect(enHtml).toContain('aria-expanded="true"');

    const readyHtml = renderLocale(
      'en',
      <GameLaunchOverlay game={INITIAL_GAMES[0]} phase="ready" />
    );
    expect(readyHtml).toBe('');
  });

  it('renders PlayerControlsBar in floating full-screen mode with left menu trigger, leave control, and classic fallback', () => {
    const floatingHtml = renderLocale(
      'th',
      <PlayerControlsBar
        variant="floating"
        title="Cyber Drift 3D"
        description="High-speed 3D hovercraft track"
        isPaused={false}
        isFullscreen={false}
        isChatOpen={false}
        isMenuOpen={false}
        isTouchPadVisible={false}
        pauseLabel="หยุด"
        resumeLabel="เล่นต่อ"
        resetLabel="รีเซ็ต"
        onTogglePause={() => {}}
        onRestart={() => {}}
        onToggleFullscreen={() => {}}
        onToggleChat={() => {}}
        onToggleMenu={() => {}}
        onLeaveGame={() => {}}
        onToggleTouchPad={() => {}}
      />
    );
    expect(floatingHtml).toContain('mochi-player-topbar');
    expect(floatingHtml).toContain('เมนู');
    expect(floatingHtml).toContain('aria-label="ข้อความ"');
    expect(floatingHtml).toContain('aria-label="เต็มหน้าจอ"');
    expect(floatingHtml).not.toContain('Cyber Drift 3D');
    expect(floatingHtml).not.toContain('ออกจากเกม');
    expect(floatingHtml).not.toContain('aria-label="จอยสัมผัส"');

    const classicHtml = renderLocale(
      'en',
      <PlayerControlsBar
        title="Neon Sky Obby"
        description="Classic bar"
        isPaused={false}
        isFullscreen={false}
        isChatOpen={false}
        pauseLabel="Pause"
        resumeLabel="Resume"
        resetLabel="Reset"
        onTogglePause={() => {}}
        onRestart={() => {}}
        onToggleFullscreen={() => {}}
        onToggleChat={() => {}}
      />
    );
    expect(classicHtml).toContain('mochi-glass-panel');
    expect(classicHtml).toContain('CONTROLS');
  });

  it('renders Sidebar as a full-height left overlay drawer while playing', () => {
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
      />
    );
    expect(html).toContain('mochi-player-sidebar-drawer');
    expect(html).toContain('กลับเข้าสู่เกม');
    expect(html).toContain('Mochi Player');
    expect(html).toContain('หน้าหลัก');
    expect(html).toContain('ตั้งค่า');
  });

  it('keeps App shell full-screen in player mode without footer and obeys SRP line limits', () => {
    const appSource = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    expect(appSource).toContain("const isPlayerMode = activeTab === 'player' && Boolean(user)");
    expect(appSource).toContain('h-[100dvh] overflow-hidden');
    expect(appSource).toContain('{!isAppShell && <Footer');
    expect(appSource).toContain('overlay={isPlayerMode}');

    const ownedFiles = [
      'src/App.tsx',
      'src/components/AppContent.tsx',
      'src/components/Sidebar.tsx',
      'src/components/PlayerViewport.tsx',
      'src/components/player/PlayerControlsBar.tsx',
      'src/components/player/FloatingPlayerHud.tsx',
      'src/components/player/PlayerStageOverlays.tsx',
      'src/components/player/GameLaunchOverlay.tsx',
      'src/components/player/viewportHelpers.ts',
      'src/styles/player-fullscreen.css'
    ];
    for (const file of ownedFiles) {
      const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').length;
      expect(lines, `${file} exceeds 300 lines`).toBeLessThanOrEqual(300);
    }
  });
});
