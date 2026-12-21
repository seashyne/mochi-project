import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import {
  Game,
  GameVersion,
  CreateGameRequest,
  UpdateGameRequest,
  PublishVersionRequest,
  GameListResponse,
  GameDetailResponse
} from '../types/api';
import {
  listGames,
  findGameByIdOrSlug,
  createGame,
  createGameVersion,
  listGameVersionsByGameId,
  updateGameMetadata,
  canAccessGamePlayability
} from '../services/db';
import { linkDraftPublishedVersion } from '../services/draftDb';
import { allocateNextGameNumericId } from '../services/gameIdGen';
import { canEditGroupProject, canManageGroupGame } from '../services/groupStudioDb';
import { extractGameMetaFromSettings } from '../services/experienceSettingsValidation';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import {
  resolveUniqueGameSlug,
  validatePublishManifest,
  validateOptionalGameStringFields,
  buildGameUpdatePatch,
  buildPublishMetadataPatch
} from './gamesHelpers';

export const gamesRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// GET /api/v1/games - Discover and list games
gamesRouter.get('/', optionalAuthMiddleware, async (c) => {
  const page = parseInt(c.req.query('page') || '1', 10);
  const limit = parseInt(c.req.query('limit') || '20', 10);
  const status = c.req.query('status') || 'published';
  const search = c.req.query('search') || undefined;
  const creatorId = c.req.query('creatorId') || undefined;
  const user = c.get('user');
  const includeUnlisted = Boolean(
    creatorId && user && (user.id === creatorId || user.role === 'admin')
  );

  const result = await listGames(c.env.DB, {
    page,
    limit,
    status,
    search,
    creatorId,
    includeUnlisted
  });
  const response: GameListResponse = {
    games: result.games,
    total: result.total,
    page,
    limit
  };

  return c.json(response, 200);
});

// GET /api/v1/games/:id - Fetch game details and published versions by ID or slug
gamesRouter.get('/:id', optionalAuthMiddleware, async (c) => {
  const idOrSlug = c.req.param('id');
  if (!idOrSlug) {
    return c.json({ error: 'Game ID or slug is required' }, 400);
  }
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);

  if (!game) {
    return c.json({ error: 'Game not found' }, 404);
  }

  const allowed = await canAccessGamePlayability(c.env.DB, game, c.get('user'));
  if (!allowed) {
    return c.json({ error: 'Forbidden: This experience is restricted' }, 403);
  }

  const versions = await listGameVersionsByGameId(c.env.DB, game.id);
  const response: GameDetailResponse = {
    game,
    versions
  };

  return c.json(response, 200);
});

// POST /api/v1/games - Create a new draft game (Creator authentication required)
gamesRouter.post('/', authMiddleware, async (c) => {
  try {
    const user = c.get('user');
    if (!user) return c.json({ error: 'Unauthorized' }, 401);

    const body = (await c.req.json().catch(() => null)) as CreateGameRequest | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return c.json({ error: 'Invalid JSON body' }, 400);
    const { title, description, thumbnailUrl, previewVideoUrl } = body;

    if (typeof title !== 'string' || title.trim().length === 0) return c.json({ error: 'Game title is required' }, 400);
    const fieldError = validateOptionalGameStringFields(
      body as unknown as Record<string, unknown>,
      ['description', 'thumbnailUrl', 'previewVideoUrl', 'slug']
    );
    if (fieldError) return c.json({ error: fieldError }, 400);

    const finalSlug = await resolveUniqueGameSlug(c.env.DB, typeof body.slug === 'string' ? body.slug : undefined, title);

    const meta = extractGameMetaFromSettings(null, body);
    const groupId = typeof body.groupId === 'string' && body.groupId.trim() ? body.groupId.trim() : null;
    if (groupId && !(await canEditGroupProject(c.env.DB, groupId, user.id))) {
      return c.json({ error: 'Forbidden: Only group owners or developers can create group games' }, 403);
    }
    const now = new Date().toISOString();
    const numericId = await allocateNextGameNumericId(c.env.DB);
    const newGame: Game = {
      id: String(numericId),
      numericId,
      slug: finalSlug,
      title: title.trim(),
      description: typeof description === 'string' ? description.trim() || null : null,
      creatorId: user.id,
      groupId,
      thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl.trim() || null : null,
      previewVideoUrl: typeof previewVideoUrl === 'string' ? previewVideoUrl.trim() || null : null,
      status: 'draft',
      currentVersionId: null,
      playCount: 0,
      playability: meta.playability,
      maxPlayers: meta.maxPlayers,
      genre: meta.genre,
      allowPrivateServers: meta.allowPrivateServers,
      createdAt: now,
      updatedAt: now
    };

    const created = await createGame(c.env.DB, newGame);
    return c.json({ game: created }, 201);
  } catch (err) {
    return c.json(
      { error: `Game creation failed: ${(err as Error).message}` },
      500
    );
  }
});

// PATCH /api/v1/games/:id - Update game metadata/experience settings
gamesRouter.patch('/:id', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const idOrSlug = c.req.param('id');
  if (!idOrSlug) return c.json({ error: 'Game ID or slug is required' }, 400);

  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);
  if (!(await canManageGroupGame(c.env.DB, game, user))) {
    return c.json({ error: 'Forbidden: You do not own this game' }, 403);
  }

  const body = (await c.req.json().catch(() => null)) as UpdateGameRequest | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  const fieldError = validateOptionalGameStringFields(
    body as unknown as Record<string, unknown>,
    ['description', 'thumbnailUrl', 'previewVideoUrl', 'title', 'slug']
  );
  if (fieldError) return c.json({ error: fieldError }, 400);
  const { patch, conflictError } = await buildGameUpdatePatch(c.env.DB, game, body);
  if (conflictError) return c.json({ error: conflictError }, 409);

  const updated = await updateGameMetadata(c.env.DB, game.id, patch ?? {});
  return c.json({ game: updated ?? game }, 200);
});

// POST /api/v1/games/:id/publish - Publish a new game release version
gamesRouter.post('/:id/publish', authMiddleware, async (c) => {
  try {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const idOrSlug = c.req.param('id');
    if (!idOrSlug) {
      return c.json({ error: 'Game ID or slug is required' }, 400);
    }
    const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);

    if (!game) {
      return c.json({ error: 'Game not found' }, 404);
    }

    // Enforce creator or community group developer ownership
    if (!(await canManageGroupGame(c.env.DB, game, user))) {
      return c.json({ error: 'Forbidden: You do not own this game' }, 403);
    }

    const body = (await c.req.json().catch(() => null)) as PublishVersionRequest | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }
    const fieldError = validateOptionalGameStringFields(
      body as unknown as Record<string, unknown>,
      ['description', 'thumbnailUrl', 'previewVideoUrl', 'title', 'changelog', 'draftId']
    );
    if (fieldError) return c.json({ error: fieldError }, 400);
    const { versionNumber, changelog, bundleUrl, manifestJson } = body;

    if (
      typeof versionNumber !== 'string' ||
      !versionNumber.trim() ||
      typeof bundleUrl !== 'string' ||
      !bundleUrl.trim() ||
      typeof manifestJson !== 'string' ||
      !manifestJson.trim()
    ) {
      return c.json(
        { error: 'versionNumber, bundleUrl, and manifestJson are required' },
        400
      );
    }

    const manifestErr = await validatePublishManifest(c.env, user, manifestJson);
    if (manifestErr) {
      return c.json(manifestErr.body, manifestErr.status);
    }

    const metadataPatch = buildPublishMetadataPatch(manifestJson, body, game);

    const now = new Date().toISOString();
    const newVersion: GameVersion = {
      id: crypto.randomUUID(),
      gameId: game.id,
      versionNumber: versionNumber.trim(),
      changelog: typeof changelog === 'string' ? changelog.trim() || null : null,
      bundleUrl: bundleUrl.trim(),
      manifestJson,
      status: 'published',
      publishedAt: now,
      createdAt: now
    };

    const publishedVersion = await createGameVersion(c.env.DB, newVersion, metadataPatch);
    if (typeof body.draftId === 'string' && body.draftId.trim()) {
      await linkDraftPublishedVersion(c.env.DB, {
        draftId: body.draftId.trim(),
        creatorId: user.id,
        isAdmin: user.role === 'admin',
        gameId: game.id,
        publishVersion: publishedVersion.versionNumber,
        publishedVersionId: publishedVersion.id
      });
    }
    const updatedGame = await findGameByIdOrSlug(c.env.DB, game.id);

    return c.json(
      {
        version: publishedVersion,
        game: updatedGame
      },
      200
    );
  } catch (err) {
    return c.json(
      { error: `Publish failed: ${(err as Error).message}` },
      500
    );
  }
});

// POST /api/v1/games/:id/play - Increment real play count in D1
gamesRouter.post('/:id/play', optionalAuthMiddleware, async (c) => {
  const idOrSlug = c.req.param('id');
  if (!idOrSlug) return c.json({ error: 'Game ID or slug is required' }, 400);
  const game = await findGameByIdOrSlug(c.env.DB, idOrSlug);
  if (!game) return c.json({ error: 'Game not found' }, 404);
  const allowed = await canAccessGamePlayability(c.env.DB, game, c.get('user'));
  if (!allowed) return c.json({ error: 'Forbidden: This experience is restricted' }, 403);

  await c.env.DB
    .prepare('UPDATE games SET play_count = play_count + 1, updated_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), game.id)
    .run();

  return c.json({
    success: true,
    gameId: game.id,
    playCount: game.playCount + 1,
    newPlayCount: game.playCount + 1
  }, 200);
});
