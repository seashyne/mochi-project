import { describe, it, expect } from 'vitest';
import {
  buildGameUpdatePatch,
  buildPublishMetadataPatch,
  validateOptionalGameStringFields
} from '../src/routes/gamesHelpers';
import { mapGameRow } from '../src/services/gameDb';

describe('M41 Game Cover Image & Preview Video Cloud Contracts', () => {
  it('validates previewVideoUrl scheme and rejects unsafe URLs', () => {
    expect(
      validateOptionalGameStringFields(
        { previewVideoUrl: 'https://assets.tonnam.online/demo-trailer.mp4' },
        ['previewVideoUrl']
      )
    ).toBeNull();
    expect(
      validateOptionalGameStringFields(
        { previewVideoUrl: '/assets/local-trailer.webm' },
        ['previewVideoUrl']
      )
    ).toBeNull();
    expect(
      validateOptionalGameStringFields(
        { previewVideoUrl: 'javascript:alert(1)' },
        ['previewVideoUrl']
      )
    ).toContain('previewVideoUrl');
  });

  it('propagates thumbnailUrl and previewVideoUrl in publish and metadata update patches', async () => {
    const publishPatch = buildPublishMetadataPatch(
      JSON.stringify({ objects: [] }),
      {
        versionNumber: '1.2.0',
        bundleUrl: 'https://tonnam.online/play/g1',
        manifestJson: '{}',
        thumbnailUrl: 'https://assets.tonnam.online/cover.jpg',
        previewVideoUrl: 'https://assets.tonnam.online/trailer.mp4'
      }
    );
    expect(publishPatch.thumbnailUrl).toBe('https://assets.tonnam.online/cover.jpg');
    expect(publishPatch.previewVideoUrl).toBe('https://assets.tonnam.online/trailer.mp4');

    const clearPatch = await buildGameUpdatePatch(
      {} as D1Database,
      {
        id: 'g1',
        slug: 'my-game',
        title: 'My Game',
        description: null,
        creatorId: 'u1',
        thumbnailUrl: 'https://assets.tonnam.online/cover.jpg',
        previewVideoUrl: 'https://assets.tonnam.online/trailer.mp4',
        status: 'published',
        currentVersionId: 'v1',
        playCount: 0,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      },
      { previewVideoUrl: null }
    );
    expect(clearPatch.patch?.previewVideoUrl).toBeNull();
  });

  it('maps preview_video_url cleanly from D1 GameRow', () => {
    const mapped = mapGameRow({
      id: 'g2',
      slug: 'video-world',
      title: 'Video World',
      description: 'Has trailer',
      creator_id: 'u1',
      thumbnail_url: 'https://assets.tonnam.online/cover.png',
      preview_video_url: 'https://assets.tonnam.online/trailer.webm',
      status: 'published',
      current_version_id: 'v1',
      play_count: 10,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    });
    expect(mapped.thumbnailUrl).toBe('https://assets.tonnam.online/cover.png');
    expect(mapped.previewVideoUrl).toBe('https://assets.tonnam.online/trailer.webm');
  });
});
