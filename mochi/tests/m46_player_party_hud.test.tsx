// Tests for M46 Player Portal Party Join Bar, In-Game Floating HUD Party Invite
// & Emote triggers, and GameCard3D preview/creator badges.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { PartyJoinBar } from '../src/components/home/PartyJoinBar';
import { FloatingPlayerHud } from '../src/components/player/FloatingPlayerHud';
import { InGamePartyInvitePopover } from '../src/components/player/InGamePartyInvitePopover';
import { GameCard3D } from '../src/components/home/GameCard3D';
import { DashboardHome } from '../src/components/DashboardHome';

describe('M46 Player Portal, Party Same-Room Join & In-Game HUD', () => {
  it('renders PartyJoinBar with code input and in-game friend count badge', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <PartyJoinBar onJoinParty={() => {}} inGameFriendsCount={3} />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="party-join-bar"');
    expect(html).toContain('data-testid="party-code-input"');
    expect(html).toContain('3 in-game');
    expect(html).toContain('Join Room');
  });

  it('renders FloatingPlayerHud with 1-click Invite #shard pill and Emotes trigger', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <FloatingPlayerHud
          title="Sky Obby"
          description="Jump to the summit"
          isPaused={false}
          isFullscreen={false}
          isChatOpen={false}
          isMenuOpen={false}
          isSettingsOpen={false}
          isTouchPadVisible={false}
          playerCount={4}
          gameId="game_obby"
          roomId="room_sky-obby"
          shard={2}
          inviteUrl="https://tonnam.online/play/sky-obby?shard=2"
          onToggleEmoteWheel={() => {}}
          pauseLabel="Pause"
          resumeLabel="Resume"
          resetLabel="Respawn"
          onTogglePause={() => {}}
          onRestart={() => {}}
          onToggleFullscreen={() => {}}
          onToggleChat={() => {}}
          onToggleTabRoster={() => {}}
        />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="hud-invite-party-btn"');
    expect(html).toContain('#2');
    expect(html).toContain('data-testid="hud-emote-btn"');
  });

  it('renders InGamePartyInvitePopover with direct room link and party code generator', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <InGamePartyInvitePopover
          open
          gameId="game_obby"
          roomId="room_sky-obby"
          shard={1}
          inviteUrl="https://tonnam.online/play/sky-obby?shard=1"
          playerCount={5}
          onClose={() => {}}
        />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="ingame-party-popover"');
    expect(html).toContain('Room #1');
    expect(html).toContain('https://tonnam.online/play/sky-obby?shard=1');
    expect(html).toContain('data-testid="hud-create-party-code-btn"');
  });

  it('renders GameCard3D preview badge and creator attribution cleanly inside DashboardHome', () => {
    const sampleGame = {
      id: 'g1',
      slug: 'sky-obby',
      title: 'Sky Obby',
      description: 'Parkour above the clouds',
      playCount: 420,
      creatorName: 'MochiDev',
      previewVideoUrl: 'https://assets.tonnam.online/videos/preview.mp4',
      createdAt: '2026-12-01T00:00:00Z'
    };
    const cardHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <GameCard3D game={sampleGame} tag="Parkour" onPlay={() => {}} />
      </I18nProvider>
    );
    expect(cardHtml).toContain('Preview');
    expect(cardHtml).toContain('by MochiDev');

    const homeHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <DashboardHome games={[sampleGame]} onPlayGame={() => {}} onFollowFriend={() => {}} />
      </I18nProvider>
    );
    expect(homeHtml).toContain('data-testid="party-join-bar"');
  });
});
