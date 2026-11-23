// M34/M35 frontend tests: Wallet topup/payout UI, Admin payouts queue,
// NativeUpdateBanner, Studio avatar bone authoring, and custom emote sampling.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { WalletTopupPanel } from '../src/components/shop/WalletTopupPanel';
import { AdminPayoutsQueue } from '../src/components/admin/AdminPayoutsQueue';
import { NativeUpdateBanner, isValidNativeUpdate } from '../src/components/common/NativeUpdateBanner';
import { StudioAnimationEditor } from '../src/components/studio/StudioAnimationEditor';
import type { StudioAnimationsApi } from '../src/components/studio/useStudioAnimations';
import type { MochiAnimationClip } from '../src/engine/animation/clip';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import {
  AVATAR_BONE_TARGETS,
  sampleCustomEmotePose,
  serializeClipAsEmote,
  stepEmoteAnimation
} from '../src/engine/avatar/avatarEmotes';

const renderEn = (node: React.ReactElement) =>
  renderToStaticMarkup(<I18nProvider initialLocale="en">{node}</I18nProvider>);

const renderTh = (node: React.ReactElement) =>
  renderToStaticMarkup(<I18nProvider initialLocale="th">{node}</I18nProvider>);

describe('M34 Wallet Top-up & Admin Payouts UI', () => {
  it('renders topup and DevEx cashout panels cleanly in EN and TH', () => {
    const topupEn = renderEn(
      <WalletTopupPanel mode="topup" token="tok" earnedBalance={1500} onWalletUpdated={vi.fn()} />
    );
    expect(topupEn).toContain('wallet-topup-panel');
    expect(topupEn).toContain('promptpay');
    expect(topupEn).toContain('stripe');

    const payoutTh = renderTh(
      <WalletTopupPanel mode="payout" token="tok" earnedBalance={2500} onWalletUpdated={vi.fn()} />
    );
    expect(payoutTh).toContain('wallet-payout-panel');
    expect(payoutTh).toContain('ส่งคำขอถอนรายได้');
    expect(payoutTh).toContain('PromptPay');

    const queueHtml = renderEn(<AdminPayoutsQueue />);
    expect(queueHtml).toContain('admin-payouts-queue');
    expect(queueHtml).toContain('Creator DevEx Payout Queue');
  });
});

describe('M35 NativeUpdateBanner', () => {
  it('hides on web and non-HTTPS update URLs, renders on verified HTTPS native updates', () => {
    expect(renderEn(<NativeUpdateBanner />)).toBe('');
    expect(
      isValidNativeUpdate({
        currentVersion: '26.1.0',
        latestVersion: '26.2.0',
        updateAvailable: true,
        downloadUrl: 'http://insecure.example/mochi.deb',
        sha256: 'abc'
      })
    ).toBe(false);
    expect(
      renderEn(
        <NativeUpdateBanner
          initialUpdate={{
            currentVersion: '26.1.0',
            latestVersion: '26.2.0',
            updateAvailable: true,
            downloadUrl: 'http://insecure.example/mochi.deb',
            sha256: 'abc'
          }}
        />
      )
    ).toBe('');

    const html = renderEn(
      <NativeUpdateBanner
        initialUpdate={{
          currentVersion: '26.1.0',
          latestVersion: '26.2.0',
          updateAvailable: true,
          downloadUrl: 'https://mochi.games/download',
          sha256: 'abcdef1234567890'
        }}
      />
    );
    expect(html).toContain('native-update-banner');
    expect(html).toContain('v26.2.0');
    expect(html).toContain('sha256:abcdef123456');
    expect(html).toContain('https://mochi.games/download');
  });
});

describe('M35 Avatar Bone Keyframe Authoring & Custom Emotes', () => {
  it('exposes all 6 HumanoidPart targets and Export Emote JSON in StudioAnimationEditor', () => {
    expect(AVATAR_BONE_TARGETS.map((entry) => entry.target)).toEqual([
      'avatar/head',
      'avatar/torso',
      'avatar/leftArm',
      'avatar/rightArm',
      'avatar/leftLeg',
      'avatar/rightLeg'
    ]);

    const emoteClip: MochiAnimationClip = {
      id: 'emote_hero_salute',
      name: 'Hero Salute',
      duration: 2,
      loop: true,
      tracks: [
        {
          target: 'avatar/rightArm',
          keyframes: [
            { time: 0, rotation: { x: 0, y: 0, z: 0 } },
            { time: 1, rotation: { x: -1.6, y: 0, z: 0.4 } },
            { time: 2, rotation: { x: 0, y: 0, z: 0 } }
          ]
        }
      ]
    };

    const api: StudioAnimationsApi = {
      clips: [emoteClip],
      selectedClipId: emoteClip.id,
      selectedClip: emoteClip,
      playhead: 0,
      isPlaying: false,
      graph: { initial: 'idle', states: [], parameters: [], transitions: [] },
      setGraph: vi.fn(),
      selectClip: vi.fn(),
      createClip: vi.fn(),
      deleteClip: vi.fn(),
      updateClip: vi.fn(),
      replaceClips: vi.fn(),
      addTrack: vi.fn(),
      removeTrack: vi.fn(),
      captureKeyframe: vi.fn(),
      deleteKeyframe: vi.fn(),
      setKeyframeEasing: vi.fn(),
      seek: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      stop: vi.fn()
    };

    const html = renderEn(<StudioAnimationEditor api={api} objects={[]} />);
    expect(html).toContain('Avatar Bones');
    expect(html).toContain('value="avatar/head"');
    expect(html).toContain('value="avatar/rightArm"');
    expect(html).toContain('animation-export-emote');

    const json = serializeClipAsEmote(emoteClip);
    const parsed = JSON.parse(json) as { format: string; valid: boolean; tracks: Array<{ target: string }> };
    expect(parsed.format).toBe('mochi-emote-v1');
    expect(parsed.valid).toBe(true);
    expect(parsed.tracks).toHaveLength(1);
    expect(parsed.tracks[0].target).toBe('avatar/rightArm');

    const avatar = buildHumanoidAvatar();
    sampleCustomEmotePose(avatar, emoteClip, 0.5);
    expect(avatar.parts.rightArm.rotation.x).toBeCloseTo(-0.8, 5);
    expect(avatar.parts.rightArm.rotation.z).toBeCloseTo(0.2, 5);

    // Wrapping through stepEmoteAnimation loops at elapsedSec=3.0 -> t=1.0
    stepEmoteAnimation(avatar, emoteClip.id, 3.0, [emoteClip]);
    expect(avatar.parts.rightArm.rotation.x).toBeCloseTo(-1.6, 5);
    avatar.dispose();
  });
});
