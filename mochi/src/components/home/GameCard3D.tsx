// Luminous 3D Gaming Card Component
// Semantic <article> card with 16:10 3D cover artwork, clean genre pills, and theme-reactive play trigger

import React from 'react';
import { Play, ThumbsUp, Users, Sparkles } from 'lucide-react';
import { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { formatCompactCount, resolveGameThumbnail } from './gameThumbHelpers';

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
  const coverSrc = resolveGameThumbnail(game, index);

  return (
    <article
      onMouseEnter={() => onHover?.(game)}
      className={`mochi-game-card group select-none ${isSelected ? 'ring-2 ring-[var(--mochi-blue)]' : ''}`}
    >
      <div className="mochi-game-card-media">
        <img
          src={coverSrc}
          alt={game.title}
          decoding="sync"
          className="mochi-game-card-img"
        />
        <div className="mochi-game-card-scrim" />

        <div className="absolute top-2.5 start-2.5 z-10 flex items-center gap-1.5">
          {tag && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#090b10]/80 backdrop-blur-md border border-white/15 text-[11px] font-bold text-slate-100">
              {tag}
            </span>
          )}
          {game.isFeatured && (
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500/25 backdrop-blur-md border border-amber-400/45 text-amber-200">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="absolute top-2.5 end-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#090b10]/80 backdrop-blur-md border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 tabular-nums">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          <span>{displayPlayers}</span>
        </div>

        <div className="absolute bottom-2.5 end-2.5 z-20 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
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
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-[var(--mochi-blue)]"
            />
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
          <span className="text-[11px] font-bold text-[color:var(--mochi-blue)] group-hover:translate-x-0.5 transition-transform">
            {t.catalog.playNow}
          </span>
        </footer>
      </div>
    </article>
  );
};

export default GameCard3D;
