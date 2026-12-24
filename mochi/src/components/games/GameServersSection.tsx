import type { ReactElement } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { GameSummary } from '../../api/types';
import type { GameDetailPageProps } from './GameDetailPage';
import type { usePublicServers } from './PlayingNow';
import { PrivateServersSection } from './PrivateServersSection';

interface GameServersProps extends Pick<GameDetailPageProps, 'onPlayGame' | 'onOpenCreator' | 'onRequireAuth'> {
  game: GameSummary;
  population: ReturnType<typeof usePublicServers>;
}

export function GameServersSection({
  game, population, onOpenCreator, onPlayGame, onRequireAuth
}: GameServersProps): ReactElement {
  const { t } = useI18n();
  const p = t.pages;
  const { servers, activePlayers, loading, refresh } = population;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{p.publicPlayers}</h2>
        <button type="button" disabled={loading} onClick={() => void refresh()}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold">
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>{p.gameDetailsRefreshServers}</span>
        </button>
      </div>
      {!loading && activePlayers === null && (
        <p className="text-sm text-[color:var(--mochi-text-sub)]" role="status">{p.gameCountUnavailable}</p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {servers.map(srv => (
          <div key={srv.roomId} className="mochi-card-soft space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold">{p.gameRoom} #{srv.shard}</span>
              <span className="mochi-chip tabular-nums text-xs">
                {srv.activePlayers} / {srv.capacity} {p.gameDetailsPlayersOnline}
              </span>
            </div>
            {srv.players.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {srv.players.map(pl => (
                  <button key={pl.id} type="button" className="mochi-chip text-xs hover:underline"
                    onClick={() => onOpenCreator?.(pl.id)}>{pl.username}</button>
                ))}
              </div>
            )}
            <button type="button" disabled={srv.activePlayers >= srv.capacity}
              onClick={() => onPlayGame(game, srv.shard)}
              className="mochi-btn-primary w-full px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50">
              {p.gameDetailsJoinServer}
            </button>
          </div>
        ))}
      </div>
      {game.allowPrivateServers !== false && (
        <PrivateServersSection game={game} onJoinPrivateServer={(g, code) => onPlayGame(g, undefined, code)}
          onRequireAuth={onRequireAuth} />
      )}
    </div>
  );
}
