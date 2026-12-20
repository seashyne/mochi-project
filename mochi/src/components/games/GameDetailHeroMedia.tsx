// Hero media showcase for Game Detail: renders a playable MP4/WebM trailer with
// cover-image toggle and audio mute control, or falls back cleanly to the cover image.

import React, { useEffect, useState } from 'react';
import { Film, Image as ImageIcon, Users, Volume2, VolumeX } from 'lucide-react';
import { formatCompactCount, GameCoverEmpty } from '../home/gameThumbHelpers';

export interface GameDetailHeroMediaProps {
  title: string;
  thumbnailUrl?: string | null;
  previewVideoUrl?: string | null;
  playCount: number;
  playsLabel: string;
  videoTabLabel: string;
  coverTabLabel: string;
}

export const GameDetailHeroMedia: React.FC<GameDetailHeroMediaProps> = ({
  title,
  thumbnailUrl,
  previewVideoUrl,
  playCount,
  playsLabel,
  videoTabLabel,
  coverTabLabel
}) => {
  const hasVideo = Boolean(previewVideoUrl && previewVideoUrl.trim());
  const hasCover = Boolean(thumbnailUrl && thumbnailUrl.trim());
  const [mode, setMode] = useState<'video' | 'cover'>(hasVideo ? 'video' : 'cover');
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    setMode(hasVideo ? 'video' : 'cover');
  }, [hasVideo, previewVideoUrl]);

  const showVideo = hasVideo && mode === 'video';

  return (
    <div
      data-testid="game-detail-hero-media"
      className="relative min-h-[220px] sm:min-h-[280px] aspect-video lg:aspect-auto bg-tone-panel overflow-hidden"
    >
      {showVideo ? (
        <video
          key={previewVideoUrl!}
          src={previewVideoUrl!}
          poster={hasCover ? thumbnailUrl! : undefined}
          autoPlay
          loop
          muted={muted}
          playsInline
          controls
          className="w-full h-full object-cover"
        />
      ) : hasCover ? (
        <img
          src={thumbnailUrl!}
          alt={title}
          fetchPriority="high"
          decoding="async"
          className="w-full h-full object-cover"
        />
      ) : (
        <GameCoverEmpty className="min-h-[220px] sm:min-h-[280px]" />
      )}

      {!showVideo && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
      )}

      {hasVideo && (
        <div className="absolute top-3 end-3 flex items-center gap-1.5 z-10">
          {hasCover && (
            <div className="inline-flex items-center p-0.5 rounded-full bg-black/70 border border-white/15 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setMode('video')}
                aria-pressed={showVideo}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                  showVideo ? 'bg-white text-black' : 'text-white/80 hover:text-white'
                }`}
              >
                <Film className="w-3 h-3" />
                <span>{videoTabLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('cover')}
                aria-pressed={!showVideo}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                  !showVideo ? 'bg-white text-black' : 'text-white/80 hover:text-white'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                <span>{coverTabLabel}</span>
              </button>
            </div>
          )}

          {showVideo && (
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Unmute trailer' : 'Mute trailer'}
              className="w-8 h-8 rounded-full bg-black/70 border border-white/15 text-white inline-flex items-center justify-center hover:bg-black/85 backdrop-blur-sm"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}

      {!showVideo && (
        <div className="absolute bottom-3 start-4 flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            {formatCompactCount(playCount)} {playsLabel}
          </span>
        </div>
      )}
    </div>
  );
};
