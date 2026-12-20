// Tests for the upgraded 3D avatar portrait system and full 10-slot dress-up wardrobe.

import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { I18nProvider } from '../src/i18n/context';
import { buildAvatarSnapshotSvg } from '../src/engine/avatar/avatarSnapshot';
import { ALL_WEARABLE_KINDS, isDraftDirty, toAvatarDraft, toUpdateRequest } from '../src/components/avatar/avatarDraft';
import { deleteOutfit, listSavedOutfits, saveOutfit } from '../src/components/avatar/avatarOutfits';
import { AvatarWorkbench } from '../src/components/avatar/AvatarWorkbench';
import { AvatarPortraitModal } from '../src/components/avatar/AvatarPortraitModal';
import { STAGE_BACKDROPS } from '../src/engine/avatar/avatarPortraitCapture';
import type { UserAvatar } from '../src/api/types';

const ROOT = path.resolve(__dirname, '..');
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/u;
const LEGACY_BRAND_REGEX = /roblox|rbx/i;

const NEW_FILES = [
  'src/engine/avatar/avatarSnapshot.ts',
  'src/engine/avatar/avatarPortraitCapture.ts',
  'src/components/avatar/avatarDraft.ts',
  'src/components/avatar/avatarOutfits.ts',
  'src/components/avatar/AvatarBodyPanel.tsx',
  'src/components/avatar/AvatarStageToolbar.tsx',
  'src/components/avatar/AvatarWearingStrip.tsx',
  'src/components/avatar/AvatarSavedOutfits.tsx',
  'src/components/avatar/AvatarEmotesPanel.tsx',
  'src/components/avatar/AvatarPortraitModal.tsx',
  'src/components/avatar/AvatarWorkbench.tsx',
  'src/components/avatar/AvatarPreviewCanvas.tsx'
];

describe('3D Avatar Portrait & Full 10-Slot Dress-Up System', () => {
  it('renders shaded SVG bust portraits reflecting limbs, accessories, and face styles', () => {
    const base = decodeURIComponent(buildAvatarSnapshotSvg('hero', {
      headColor: '#f6d5b0',
      torsoColor: '#3b82f6',
      leftArmColor: '#10b981',
      rightArmColor: '#ef4444'
    }));
    expect(base).toContain('#10b981');
    expect(base).toContain('#ef4444');
    expect(base).toContain('#3b82f6');
    expect(base).toContain('#18181b'); // expressive eyes + smile

    const geared = decodeURIComponent(buildAvatarSnapshotSvg('hero', {
      headColor: '#f6d5b0',
      torsoColor: '#3b82f6',
      hatId: 'hat_crown_royal',
      hairId: 'hair_ponytail_purple',
      faceId: 'face_shades_dark',
      backId: 'back_wings_angel'
    }));
    expect(geared).toContain('#fbbf24'); // crown
    expect(geared).toContain('#9333ea'); // ponytail
    expect(geared).toContain('#e2e8f0'); // wings
    expect(geared).not.toBe(base);
  });

  it('tracks all 10 wearable slots, body parts, and up to 4 emotes in AvatarDraft', () => {
    const saved: UserAvatar = {
      userId: 'u1',
      modelType: 'humanoid_v1',
      headColor: '#fcd34d',
      torsoColor: '#0284c7',
      leftArmColor: '#fcd34d',
      rightArmColor: '#fcd34d',
      leftLegColor: '#1e293b',
      rightLegColor: '#1e293b',
      hairId: 'hair_1',
      faceId: 'face_1',
      pantsId: 'pants_1',
      backId: 'back_1',
      emoteIds: ['emote_wave', 'emote_dance'],
      updatedAt: '2026-12-20T00:00:00.000Z'
    };
    const draft = toAvatarDraft(saved);
    expect(isDraftDirty(draft, saved)).toBe(false);
    draft.emoteIds = ['e1', 'e2', 'e3', 'e4', 'e5'];
    expect(isDraftDirty(draft, saved)).toBe(true);
    const req = toUpdateRequest(draft);
    expect(req.hairId).toBe('hair_1');
    expect(req.faceId).toBe('face_1');
    expect(req.pantsId).toBe('pants_1');
    expect(req.backId).toBe('back_1');
    expect(req.emoteIds).toEqual(['e1', 'e2', 'e3', 'e4']);
  });

  it('saves, lists, and deletes local outfits cleanly', () => {
    const prevWindow = globalThis.window;
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); }
        }
      }
    });
    try {
      const draft = toAvatarDraft(null);
      expect(listSavedOutfits('u_test')).toHaveLength(0);
      const afterSave = saveOutfit('u_test', 'Cobalt Hero', draft);
      expect(afterSave).toHaveLength(1);
      expect(afterSave[0].name).toBe('Cobalt Hero');
      const afterDelete = deleteOutfit('u_test', afterSave[0].id);
      expect(afterDelete).toHaveLength(0);
    } finally {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  });

  it('renders AvatarWorkbench with all 5 tabs, 10 catalog pickers, toolbar, wearing strip, and portrait modal', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <AvatarWorkbench active />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="avatar-stage-toolbar"');
    expect(html).toContain('data-testid="avatar-wearing-strip"');
    expect(html).toContain('data-testid="avatar-saved-outfits"');
    expect(html).toContain('data-testid="avatar-emotes-panel"');
    expect(html).toContain('data-testid="open-portrait-modal"');
    expect((html.match(/role="tab"/g) || []).length).toBe(5);
    for (const kind of ALL_WEARABLE_KINDS) {
      expect(html).toContain(`data-testid="avatar-catalog-${kind}"`);
    }

    const modalHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="th">
        <AvatarPortraitModal
          isOpen
          initialBackdrop="cobalt"
          onCapture={() => 'data:image/png;base64,iVBORw0KGgo='}
          onClose={() => {}}
        />
      </I18nProvider>
    );
    expect(modalHtml).toContain('data-testid="avatar-portrait-modal"');
    expect(modalHtml).toContain('role="dialog"');
    for (const spec of STAGE_BACKDROPS) {
      expect(modalHtml).toContain(`aria-label="${spec.id}"`);
    }
  });

  it('passes zero-emoji and zero-legacy-brand compliance across all new avatar files', () => {
    for (const rel of NEW_FILES) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(EMOJI_REGEX.test(src), `${rel} contains emoji`).toBe(false);
      expect(LEGACY_BRAND_REGEX.test(src), `${rel} contains legacy brand`).toBe(false);
    }
  });
});
