// Open the profile from anywhere on the card. Keep the direct Play action above the stretched link.

import React from 'react';
import { Film, Play, Sparkles } from 'lucide-react';
import { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { resolveGameDetailPath } from '../../routes/gameRouting';
import { PlayingNow } from '../games/PlayingNow';
import { resolveGameThumbnail, GameCoverEmpty } from './gameThumbHelpers';

export interface GameCard3DProps {
  game: GameSummary;
  index?: number;
  tag?: string;
  gradient?: string;
  accentClass?: string;
  icon?: React.ComponentType<{ className?: string }>;
  progressPct?: number;
  isSelected?: boolean;
  onHover?: (game: GameSummary) => void;
  onPlay: (game: GameSummary) => void;
  onInspect?: (game: GameSummary) => void;
}

export const GameCard3D: React.FC<GameCard3DProps> = ({
  game,
  index = 0,
  tag,
  progressPct,
  isSelected = false,
  onHover,
  onPlay,
  onInspect
}) => {
  const { t } = useI18n();
  const creator = game.creatorName;
  const coverSrc = resolveGameThumbnail(game);

  return (
    <article
      onMouseEnter={() => onHover?.(game)}
      className={`mochi-game-card group select-none transition-mochi-ui ${isSelected ? 'ring-2 ring-[var(--mochi-blue)]' : ''}`}
    >
      <div className="mochi-game-card-media">
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={game.title}
            loading={index > 3 ? 'lazy' : undefined}
            decoding="async"
            className="mochi-game-card-img"
          />
        ) : (
          <GameCoverEmpty title={game.title} className="aspect-[16/10]" />
        )}
        <div className="mochi-game-card-scrim" />

        {game.isFeatured && (
          <div className="absolute top-2.5 start-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/25 backdrop-blur-md border border-amber-400/45 text-[10px] font-bold text-amber-200">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
          </div>
        )}

        {game.previewVideoUrl && (
          <div className="absolute top-2.5 end-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-bold text-white">
            <Film className="w-3 h-3" aria-hidden="true" />
            <span>{t.pages.gamePreview}</span>
          </div>
        )}

        {typeof progressPct === 'number' && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/10">
            <div style={{ width: `${progressPct}%` }} className="h-full bg-[var(--mochi-blue)]" />
          </div>
        )}
      </div>

      <div className="mochi-game-card-body">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-[15px] leading-snug truncate">
            {onInspect ? (
              <a
                href={resolveGameDetailPath(game.id)}
                aria-label={`${t.pages.gameDetailsBtn} · ${game.title}`}
                onFocus={() => onHover?.(game)}
                onClick={event => {
                  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
                  event.preventDefault();
                  onInspect(game);
                }}
                className="mochi-game-card-trigger truncate transition-colors"
              >
                {game.title}
              </a>
            ) : (
              <button type="button" onClick={() => onPlay(game)} onFocus={() => onHover?.(game)}
                className="mochi-game-card-trigger truncate transition-colors">{game.title}</button>
            )}
          </h3>
          {(tag || creator) && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--mochi-text-muted)] truncate">
              {tag && <span className="truncate">{tag}</span>}
              {tag && creator && <span aria-hidden="true">•</span>}
              {creator && <span className="truncate">{t.pages.gameAttribution.replace('{creator}', () => creator)}</span>}
            </div>
          )}
          <p className="mochi-game-desc">
            {game.description || t.catalog.defaultDesc}
          </p>
        </div>

        <footer className="mochi-game-card-footer">
          <PlayingNow gameId={game.id} />
          <button type="button" onClick={() => onPlay(game)}
            aria-label={`${t.catalog.playNow} · ${game.title}`}
            className="mochi-btn-primary relative z-20 inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold">
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            {t.catalog.playNow}
          </button>
        </footer>
      </div>
    </article>
  );
};

export default GameCard3D;
