// Bespoke Native Desktop Game Client Launch Screen for Mochi Player (Tauri).
// Replaces the marketing website LandingHero when running as an installed desktop app.

import React from 'react';
import { Play, LogIn, UserPlus, Sparkles, Compass } from 'lucide-react';
import type { GameSummary } from '../../api/types';
import { MochiBrandMark } from '../common/MochiBrandMark';

export interface NativePlayerWelcomeProps {
  games: GameSummary[];
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
  onRequestPlay: (game: GameSummary) => void;
  onBrowseCatalog: () => void;
}

export const NativePlayerWelcome: React.FC<NativePlayerWelcomeProps> = ({
  games,
  onOpenSignIn,
  onOpenSignUp,
  onRequestPlay,
  onBrowseCatalog
}) => {
  const featured = games.slice(0, 6);

  return (
    <div
      data-testid="native-player-welcome"
      className="flex-1 h-full overflow-y-auto bg-studio-bg text-studio-text p-6 space-y-6 select-none"
    >
      <div className="rounded-2xl bg-studio-panel border border-studio-border p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-studio-bg border border-studio-border">
            <MochiBrandMark size={48} variant="player" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-studio-text">Mochi Player</h1>
              <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border text-[10px] font-mono text-studio-accent">
                NATIVE CLIENT
              </span>
            </div>
            <p className="text-xs text-studio-muted max-w-md">
              Sign in to sync your avatar, join multiplayer worlds, and launch 3D experiences with local Rust asset caching.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSignIn}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={onOpenSignUp}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-studio-card hover:bg-studio-bg border border-studio-border text-studio-text flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5 text-studio-accent" />
            <span>Create Account</span>
          </button>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-studio-bg hover:bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text flex items-center gap-1.5 transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Browse Worlds</span>
          </button>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-studio-text">
            <Sparkles className="w-3.5 h-3.5 text-studio-accent" />
            <span>Featured 3D Worlds</span>
          </div>
          <span className="text-[10px] font-mono text-studio-muted">{games.length} available</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featured.map((game) => (
            <div
              key={game.id}
              className="rounded-xl bg-studio-panel border border-studio-border hover:border-studio-accent/60 overflow-hidden flex flex-col transition-all"
            >
              <div className="h-32 bg-studio-bg relative overflow-hidden flex items-center justify-center border-b border-studio-border">
                {game.thumbnailUrl ? (
                  <img src={game.thumbnailUrl} alt={game.title} className="w-full h-full object-cover" />
                ) : (
                  <MochiBrandMark size={36} variant="player" />
                )}
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-studio-text truncate">{game.title}</div>
                  <div className="text-[10px] font-mono text-studio-muted truncate">
                    {game.creatorName || game.creatorId || 'Mochi Creator'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestPlay(game)}
                  className="px-3 py-1.5 rounded-lg bg-studio-accent/15 hover:bg-studio-accent text-studio-accent hover:text-studio-on-accent border border-studio-accent/40 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                >
                  <Play className="w-3 h-3" />
                  <span>Play</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
