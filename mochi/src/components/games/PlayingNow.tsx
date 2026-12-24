import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import { gamesApi, type GameServerShard } from '../../api/games';
import { useI18n } from '../../i18n/context';

interface Snapshot {
  servers: GameServerShard[];
  activePlayers: number | null;
  loading: boolean;
}

const empty: Snapshot = { servers: [], activePlayers: null, loading: false };
const feeds = new Map<string, ReturnType<typeof createFeed>>();

// The spotlight and card often show the same game. Share one request and timer.
function createFeed(id: string, key: string, summary: boolean) {
  const listeners = new Set<(snapshot: Snapshot) => void>();
  let snapshot = empty;
  let timer: ReturnType<typeof setInterval>;
  function publish(next: Snapshot) {
    snapshot = next;
    listeners.forEach(listener => listener(next));
  }
  async function refresh() {
    if (snapshot.loading || document.hidden) return;
    publish({ ...snapshot, loading: true });
    try {
      const result = await gamesApi.serverSnapshot(id, summary);
      publish({ ...result, loading: false });
    } catch {
      publish(empty);
    }
  }
  function subscribe(listener: (snapshot: Snapshot) => void) {
    listeners.add(listener);
    listener(snapshot);
    if (listeners.size === 1) {
      void refresh();
      timer = setInterval(refresh, 30000);
      document.addEventListener('visibilitychange', refresh);
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', refresh);
        feeds.delete(key);
      }
    };
  }
  return { subscribe, refresh };
}

export function usePublicServers(id: string, summary = false) {
  const key = summary ? `count:${id}` : `rooms:${id}`;
  const [data, setData] = useState({ id, snapshot: empty });
  useEffect(() => {
    if (!id) return;
    const feed = feeds.get(key) ?? createFeed(id, key, summary);
    feeds.set(key, feed);
    return feed.subscribe(snapshot => setData({ id, snapshot }));
  }, [key, id, summary]);
  const refresh = useCallback(() => feeds.get(key)?.refresh(), [key]);
  return { ...(id === data.id ? data.snapshot : empty), refresh };
}

export function PlayerTotal({ count }: { count: number | null }) {
  const { t, lang } = useI18n();
  return (
    <span title={t.pages.publicPlayers} className="mochi-playing inline-flex items-center gap-1.5 tabular-nums font-semibold">
      <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{count === null ? '—' : count.toLocaleString(lang)} {t.pages.playingNow}</span>
    </span>
  );
}

export function PlayingNow({ gameId }: { gameId: string }): React.ReactElement {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const { activePlayers } = usePublicServers(visible ? gameId : '', true);
  return <span ref={ref} className="inline-flex"><PlayerTotal count={activePlayers} /></span>;
}
