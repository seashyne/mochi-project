// Bespoke Native Desktop Game Client Launch Screen for Mochi Player (Tauri).
// Replaces the marketing website LandingHero when running as an installed desktop app.

import React from 'react';
import { GameCard3D } from '../home/GameCard3D';
import { LogIn, UserPlus, Sparkles, Compass } from 'lucide-react';
import type { GameSummary } from '../../api/types';
import { MochiBrandMark } from '../common/MochiBrandMark';

export interface NativePlayerWelcomeProps {
  games: GameSummary[];
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
  onInspectGame?: (game: GameSummary) => void;
  onRequestPlay: (game: GameSummary) => void;
  onBrowseCatalog: () => void;
}

export const NativePlayerWelcome: React.FC<NativePlayerWelcomeProps> = ({
  games,
  onOpenSignIn,
  onOpenSignUp,
  onInspectGame,
  onRequestPlay,
  onBrowseCatalog
}) => {
  const featured = games.slice(0, 6);

  return (
    <div
      data-testid="native-player-welcome"
      className="flex-1 h-full overflow-y-auto bg-tone-bg text-tone-text p-6 space-y-6 select-none"
    >
      <div className="rounded-2xl bg-tone-panel border border-tone-border p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-tone-bg border border-tone-border">
            <MochiBrandMark size={48} variant="player" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-tone-text">Mochi Player</h1>
              <span className="px-2 py-0.5 rounded bg-tone-bg border border-tone-border text-[10px] font-semibold text-tone-accent">
                DESKTOP APP
              </span>
            </div>
            <p className="text-xs text-tone-text-muted max-w-md">
              Sign in to sync your avatar, join multiplayer worlds, and launch 3D experiences.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSignIn}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-tone-accent hover:bg-tone-accent-hover text-tone-on-accent flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={onOpenSignUp}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-tone-card hover:bg-tone-bg border border-tone-border text-tone-text flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5 text-tone-accent" />
            <span>Create Account</span>
          </button>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-tone-bg hover:bg-tone-card border border-tone-border text-tone-text-muted hover:text-tone-text flex items-center gap-1.5 transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Browse Worlds</span>
          </button>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tone-text">
            <Sparkles className="w-3.5 h-3.5 text-tone-accent" />
            <span>Featured 3D Worlds</span>
          </div>
          <span className="text-[10px] font-mono text-tone-text-muted">{games.length} available</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featured.map((game) => (
            <GameCard3D key={game.id} game={game} onInspect={onInspectGame} onPlay={onRequestPlay} />
          ))}
        </div>
      </section>
    </div>
  );
};
