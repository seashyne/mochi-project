// Gate the viewport before it creates a room or mounts a scene. URL keys
// identify a resource, but supply no metadata, version or playable content.
import { useEffect, useState, type ReactNode } from 'react';
import { gamesApi } from '../../api/games';
import type { GameDetailResponse, GameSummary } from '../../api/types';
import { useAuthStore } from '../../store/useAuthStore';
import { useI18n } from '../../i18n/context';
import { Loader2 } from 'lucide-react';

export function publishedVersion(key: string, detail: GameDetailResponse) {
  const { game, versions } = detail;
  if (!game?.id || !game.slug || !game.title || game.status !== 'published') return null;
  if (key !== game.id && key !== game.slug && key !== game.numericId?.toString()) return null;
  const version = versions?.find(v => v.gameId === game.id && v.id === game.currentVersionId && v.status === 'published');
  if (!version?.manifestJson?.trim()) return null;
  return { ...game, manifestJson: version.manifestJson };
}

async function loadPublishedGame(key: string, token: string | null) {
  const result = publishedVersion(key, await gamesApi.get(key, token));
  if (!result) return null;
  // Studio supports a starter scene for empty inputs. Published links must
  // never replace missing content with that scene. Keep Three lazy on Home.
  const [{ parseChunkedManifest }, { parseManifestObjects, DEFAULT_STARTER_OBJECTS }] = await Promise.all([
    import('../../engine/scene/chunkedWorldLoader'), import('../../engine/scene/sceneLoader')
  ]);
  const manifest = JSON.parse(result.manifestJson);
  if (!parseChunkedManifest(manifest) && parseManifestObjects(manifest) === DEFAULT_STARTER_OBJECTS) return null;
  return result;
}

export function GameRequestState({ failed, retry, leave }: {
  failed: boolean; retry: () => void; leave?: () => void;
}) {
  const { t } = useI18n();
  if (!failed) return <div role="status" className="flex justify-center p-12">
    <Loader2 className="animate-spin" aria-label={leave ? t.pages.playerLoadingWorld : t.catalog.title} />
  </div>;
  return <div role="alert" className="mochi-page items-center text-center">
    <p>{leave ? t.pages.gameProfileUnavailable : t.pages.catalogUnavailable}</p>
    <div className="flex gap-3 flex-wrap justify-center">
      <button type="button" className="mochi-btn-primary px-5" onClick={retry}>{t.pages.retry}</button>
      {leave && <button type="button" className="mochi-btn-secondary px-5" onClick={leave}>{t.pages.gameDetailsBackCatalog}</button>}
    </div>
  </div>;
}

export function PublishedGame({ gameKey, leave, children }: {
  gameKey: string; leave: () => void; children: (game: GameSummary) => ReactNode;
}) {
  const token = useAuthStore(s => s.token);
  const [game, setGame] = useState<GameSummary | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setGame(undefined);
    void loadPublishedGame(gameKey, token)
      .then(result => { if (active) setGame(result); })
      .catch(() => { if (active) setGame(null); });
    return () => { active = false; };
  }, [gameKey, token, attempt]);
  if (game) return children(game);
  return <GameRequestState failed={game === null} retry={() => setAttempt(n => n + 1)} leave={leave} />;
}
