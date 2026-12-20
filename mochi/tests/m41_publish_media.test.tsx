import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { StudioPublishMediaSection } from '../src/components/studio/StudioPublishMediaSection';
import { GameDetailHeroMedia } from '../src/components/games/GameDetailHeroMedia';
import { enStudioPublish } from '../src/i18n/locales/enStudioPublish';
import { thStudioPublish } from '../src/i18n/locales/thStudioPublish';
import { jaStudioPublish } from '../src/i18n/locales/jaStudioPublish';
import { zhStudioPublish } from '../src/i18n/locales/zhStudioPublish';
import { idStudioPublish } from '../src/i18n/locales/idStudioPublish';

describe('M41 Game Cover Image & Video Preview Media', () => {
  it('renders StudioPublishMediaSection with cover image, 3D capture button, and MP4/WebM video preview without extra text inputs', () => {
    const html = renderToString(
      <I18nProvider initialLocale="th">
        <StudioPublishMediaSection
          token="tok"
          slug="sky-obby"
          coverUrl="https://assets.tonnam.online/sky-cover.jpg"
          previewVideoUrl="https://assets.tonnam.online/sky-trailer.mp4"
          onCoverChange={vi.fn()}
          onPreviewVideoChange={vi.fn()}
          onCaptureThumbnail={() => 'data:image/jpeg;base64,abc'}
        />
      </I18nProvider>
    );

    expect(html).toContain('data-testid="studio-publish-media"');
    expect(html).toContain('https://assets.tonnam.online/sky-cover.jpg');
    expect(html).toContain('<video');
    expect(html).toContain('https://assets.tonnam.online/sky-trailer.mp4');
    expect(html).toContain('accept="image/png,image/jpeg,image/webp"');
    expect(html).toContain('accept="video/mp4,video/webm"');
    expect(html).toContain('แคปภาพ 3D');
    // Must not introduce input[type="text"] inside Publish page (keeps Title/Slug/Version order invariant)
    expect(html).not.toContain('type="text"');
  });

  it('renders GameDetailHeroMedia with playable video trailer and video/cover switcher when previewVideoUrl is set', () => {
    const withVideo = renderToString(
      <GameDetailHeroMedia
        title="Neon Racer"
        thumbnailUrl="https://assets.tonnam.online/neon-cover.webp"
        previewVideoUrl="https://assets.tonnam.online/neon-trailer.webm"
        playCount={1250}
        playsLabel="Plays"
        videoTabLabel="Video Preview"
        coverTabLabel="Cover Image"
      />
    );

    expect(withVideo).toContain('data-testid="game-detail-hero-media"');
    expect(withVideo).toContain('<video');
    expect(withVideo).toContain('https://assets.tonnam.online/neon-trailer.webm');
    expect(withVideo).toContain('poster="https://assets.tonnam.online/neon-cover.webp"');
    expect(withVideo).toContain('Video Preview');
    expect(withVideo).toContain('Cover Image');

    const coverOnly = renderToString(
      <GameDetailHeroMedia
        title="Calm Parkour"
        thumbnailUrl="https://assets.tonnam.online/parkour.jpg"
        previewVideoUrl={null}
        playCount={42}
        playsLabel="Plays"
        videoTabLabel="Video Preview"
        coverTabLabel="Cover Image"
      />
    );

    expect(coverOnly).toContain('<img');
    expect(coverOnly).toContain('https://assets.tonnam.online/parkour.jpg');
    expect(coverOnly).not.toContain('<video');
  });

  it('maintains identical StudioPublish media i18n keys across all 5 locales', () => {
    const enKeys = Object.keys(enStudioPublish).sort();
    for (const dict of [thStudioPublish, jaStudioPublish, zhStudioPublish, idStudioPublish]) {
      expect(Object.keys(dict).sort()).toEqual(enKeys);
    }
  });
});
