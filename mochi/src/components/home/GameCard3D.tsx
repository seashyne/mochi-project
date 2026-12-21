// Clean 3D Game Card: unobstructed key art cover, clean hover Play trigger,
// and bottom metadata row (Genre + Like/Player counts) with accessible full-card button trigger.

import React from 'react';
import { Film, Play, ThumbsUp, Users, Sparkles } from 'lucide-react';
import { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { formatCompactCount, resolveGameThumbnail, GameCoverEmpty } from './gameThumbHelpers';

export interface GameCard3DProps {
  game: GameSummary;
  index?: number;
  tag?: string;
  rating?: string;
  players?: string;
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
  rating,
  players,
  progressPct,
  isSelected = false,
  onHover,
  onPlay,
  onInspect
}) => {
  const { t } = useI18n();
  const displayPlayers = players || formatCompactCount(game.playCount);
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
          <GameCoverEmpty className="aspect-[16/10]" />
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
            <span>Preview</span>
          </div>
        )}

        <div className="absolute bottom-2.5 end-2.5 z-20 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-mochi-ui duration-base">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(game);
            }}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>{t.catalog.playNow}</span>
          </button>
        </div>

        {typeof progressPct === 'number' && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/10">
            <div style={{ width: `${progressPct}%` }} className="h-full bg-[var(--mochi-blue)]" />
          </div>
        )}
      </div>

      <div className="mochi-game-card-body">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-[15px] leading-snug truncate">
            <button
              type="button"
              onFocus={() => onHover?.(game)}
              onClick={() => (onInspect ?? onPlay)(game)}
              className="mochi-game-card-trigger truncate transition-colors"
            >
              {game.title}
            </button>
          </h3>
          {(tag || game.creatorName) && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--mochi-text-muted)] truncate">
              {tag && <span className="truncate">{tag}</span>}
              {tag && game.creatorName && <span aria-hidden="true">•</span>}
              {game.creatorName && <span className="truncate">by {game.creatorName}</span>}
            </div>
          )}
          <p className="mochi-game-desc">
            {game.description || t.catalog.defaultDesc}
          </p>
        </div>

        <footer className="mochi-game-card-footer">
          {rating ? (
            <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
              <ThumbsUp className="w-3 h-3" aria-hidden="true" />
              <span>{rating}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[color:var(--mochi-text-sub)] font-semibold tabular-nums">
              <Users className="w-3.5 h-3.5 text-[color:var(--mochi-blue)]" aria-hidden="true" />
              <span>
                {displayPlayers} {t.catalog.plays}
              </span>
            </span>
          )}
          <span className="text-[11px] font-bold text-[color:var(--mochi-blue)] group-hover:translate-x-0.5 transition-studio-transform duration-fast">
            {t.catalog.playNow}
          </span>
        </footer>
      </div>
    </article>
  );
};

export default GameCard3D;
