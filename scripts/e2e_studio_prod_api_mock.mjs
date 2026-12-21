// Offline stateful API, WebSocket, and public asset CDN interceptor for Playwright Tier 4 E2E.
// Ensures zero live external network requests escape the local test sandbox.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTinyPngBuffer } from './e2e_studio_prod_helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WASMOON_GLUE_PATH = path.join(ROOT, 'node_modules', 'wasmoon', 'dist', 'glue.wasm');

const MATERIAL_INDEX = 'https://assets.tonnam.online/catalog/v1/materials/index.json';

function parseManifest(raw) {
  if (typeof raw !== 'string') return raw && typeof raw === 'object' ? raw : {};
  try { return JSON.parse(raw); } catch { return {}; }
}

function isLocalOrMockedUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (rawUrl === MATERIAL_INDEX) return true;
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return true;
    if (u.pathname.startsWith('/api/v1/')) return true;
    if (/^(assets-game|access-game)\./i.test(u.hostname)) return true;
    if (u.hostname === 'unpkg.com' && /^\/wasmoon@[^/]+\/dist\/glue\.wasm$/i.test(u.pathname)) return true;
    return false;
  } catch {
    return true;
  }
}

export async function installProdApiInterceptor(context) {
  const state = {
    drafts: new Map(), draftSaves: [], games: new Map(), gameVersions: new Map(),
    publishHistory: [], files: new Map(), keys: new Map(), uploads: new Map(),
    objects: new Map(), requests: [], wsConnections: [], cdnRequests: [], externalLeaks: []
  };
  let seq = 1;
  const user = {
    id: 'e2e_creator', numericId: 42, username: 'e2e_creator',
    email: 'e2e@mochi.local', displayName: 'E2E Creator', role: 'creator', isVerified: true
  };

  await context.addInitScript((u) => {
    try { localStorage.setItem('mochi_auth_token', JSON.stringify({ token: 'e2e_prod_token', user: u })); } catch {}
  }, user);

  context.on('request', (req) => {
    const url = req.url();
    if ((url.startsWith('http://') || url.startsWith('https://') || url.startsWith('ws://') || url.startsWith('wss://')) && !isLocalOrMockedUrl(url)) {
      state.externalLeaks.push(`${req.method()} ${url}`);
    }
  });

  // Match only the material picker index. Other unmocked remote URLs still fail the run.
  await context.route(MATERIAL_INDEX, route => route.fulfill({
    status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: { items: [] }
  }));

  await context.routeWebSocket('**/api/v1/rooms/*/ws*', (ws) => {
    state.wsConnections.push(ws.url());
    ws.onMessage(() => {});
  });
  await context.routeWebSocket('**/api/v1/games/drafts/*/team/ws*', (ws) => {
    state.wsConnections.push(ws.url());
    ws.onMessage(() => {});
  });

  await context.route(/^https:\/\/unpkg\.com\/wasmoon@[^/]+\/dist\/glue\.wasm$/i, async (route) => {
    if (!fs.existsSync(WASMOON_GLUE_PATH)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/wasm' },
      body: fs.readFileSync(WASMOON_GLUE_PATH)
    });
  });

  await context.route(/^https:\/\/(assets-game|access-game)\.[^/]+\//i, async (route) => {
    const url = new URL(route.request().url());
    state.cdnRequests.push(url.pathname);
    const cors = { 'Access-Control-Allow-Origin': '*' };
    if (/^\/catalog\/v1\/[^/]+\/index\.json$/i.test(url.pathname)) {
      return route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({ status: 404, headers: cors, body: '' });
  });

  await context.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const pathname = new URL(req.url()).pathname;
    const cors = {
      'Access-Control-Allow-Origin': req.headers().origin || '*',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Upload-Token, X-Part-Sha256',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, ETag'
    };
    state.requests.push(`${method} ${pathname}`);
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    const json = (status, body) =>
      route.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    if (method === 'GET' && pathname === '/api/v1/auth/me') return json(200, { user });
    if (method === 'GET' && pathname === '/api/v1/studio/team/shared') return json(200, { drafts: [], total: 0 });
    if (method === 'GET' && pathname === '/api/v1/games/drafts/shared') return json(200, { drafts: [], total: 0 });
    if (method === 'GET' && /^\/api\/v1\/games\/drafts\/[^/]+\/team$/.test(pathname)) {
      const draftId = decodeURIComponent(pathname.split('/')[5]);
      return json(200, { team: { draftId, ownerId: user.id, role: 'owner', enabled: false, members: [], websocketPath: `/api/v1/games/drafts/${draftId}/team/ws` } });
    }
    if (method === 'GET' && pathname === '/api/v1/games/drafts/mine') {
      const drafts = [...state.drafts.values()];
      return json(200, { drafts, total: drafts.length });
    }
    if (method === 'POST' && pathname === '/api/v1/games/drafts') {
      const body = req.postDataJSON() || {};
      const id = body.id || `draft_${seq++}`;
      const prev = state.drafts.get(id);
      const now = new Date().toISOString();
      const parsed = parseManifest(body.manifestJson);
      const saveVersion = (prev?.saveVersion ?? 0) + 1;
      const draft = {
        id,
        creatorId: user.id,
        gameId: body.gameId ?? parsed.gameId ?? prev?.gameId ?? null,
        title: body.title || prev?.title || 'Untitled',
        description: body.description ?? prev?.description ?? null,
        slug: body.slug ?? prev?.slug ?? null,
        manifestJson: typeof body.manifestJson === 'string' ? body.manifestJson : JSON.stringify(parsed),
        versionNumber: body.versionNumber || prev?.versionNumber || '0.1.0',
        gameVersion: body.gameVersion ?? parsed.gameVersion ?? body.versionNumber ?? prev?.gameVersion ?? '1.0.0',
        saveVersion,
        publishVersion: body.publishVersion ?? prev?.publishVersion ?? null,
        publishedVersionId: body.publishedVersionId ?? prev?.publishedVersionId ?? null,
        experienceSettings: body.experienceSettings ?? parsed.experienceSettings ?? prev?.experienceSettings ?? null,
        isAutosave: Boolean(body.isAutosave),
        createdAt: prev?.createdAt || now,
        updatedAt: now
      };
      state.drafts.set(id, draft);
      state.draftSaves.push({ id, saveVersion, gameVersion: draft.gameVersion, publishVersion: draft.publishVersion, gameId: draft.gameId, body, parsed, at: now });
      return json(200, { draft });
    }
    if (method === 'GET' && pathname.startsWith('/api/v1/games/drafts/')) {
      const draft = state.drafts.get(decodeURIComponent(pathname.slice('/api/v1/games/drafts/'.length)));
      return draft ? json(200, { draft }) : json(404, { error: 'Draft not found' });
    }
    if (method === 'DELETE' && pathname.startsWith('/api/v1/games/drafts/')) {
      const id = decodeURIComponent(pathname.slice('/api/v1/games/drafts/'.length));
      state.drafts.delete(id);
      return json(200, { success: true, deletedId: id });
    }
    if (method === 'POST' && pathname === '/api/v1/games') {
      const body = req.postDataJSON() || {}, id = `game_${seq++}`, now = new Date().toISOString();
      const game = {
        id, slug: body.slug || `game-${id}`, title: body.title || 'Untitled Game',
        description: body.description ?? null, creatorId: user.id, creatorName: user.displayName,
        thumbnailUrl: body.thumbnailUrl ?? null, status: 'draft', playCount: 0,
        currentVersionId: null, currentVersion: undefined, createdAt: now, updatedAt: now
      };
      state.games.set(id, game);
      return json(201, { game });
    }
    if (method === 'PATCH' && /^\/api\/v1\/games\/[^/]+$/.test(pathname)) {
      const game = state.games.get(decodeURIComponent(pathname.split('/')[4]));
      if (!game) return json(404, { error: 'Game not found' });
      const body = req.postDataJSON() || {};
      for (const k of ['title', 'slug', 'description', 'thumbnailUrl', 'status']) {
        if (body[k] !== undefined) game[k] = body[k];
      }
      game.updatedAt = new Date().toISOString();
      return json(200, { game });
    }
    if (method === 'POST' && /^\/api\/v1\/games\/[^/]+\/publish$/.test(pathname)) {
      const gameId = decodeURIComponent(pathname.split('/')[4]);
      const game = state.games.get(gameId);
      if (!game) return json(404, { error: 'Game not found' });
      const body = req.postDataJSON() || {};
      const now = new Date().toISOString();
      const verId = `ver_${seq++}`;
      const versionNumber = body.versionNumber || '1.0.0';
      const version = {
        id: verId, gameId, versionNumber, changelog: body.changelog ?? null,
        bundleUrl: body.bundleUrl || '', manifestJson: body.manifestJson || '{}',
        status: 'published', publishedAt: now, createdAt: now
      };
      state.gameVersions.set(verId, version);
      state.publishHistory.push({ gameId, versionId: verId, versionNumber, at: now });
      game.currentVersionId = verId;
      game.currentVersion = `v${versionNumber}`;
      game.status = 'published';
      game.updatedAt = now;
      for (const draft of state.drafts.values()) {
        if (draft.gameId === gameId || (body.draftId && draft.id === body.draftId) || (!draft.gameId && state.drafts.size === 1)) {
          draft.gameId = gameId;
          draft.publishVersion = versionNumber;
          draft.publishedVersionId = verId;
          draft.updatedAt = now;
        }
      }
      return json(200, { version, game });
    }
    if (method === 'GET' && pathname === '/api/v1/games') {
      const games = [...state.games.values()];
      return json(200, { games, total: games.length, page: 1, limit: 20 });
    }
    if (method === 'GET' && /^\/api\/v1\/games\/[^/]+$/.test(pathname)) {
      const key = decodeURIComponent(pathname.split('/')[4]);
      const game = state.games.get(key) || [...state.games.values()].find((g) => g.slug === key);
      if (!game) return json(404, { error: 'Game not found' });
      const versions = [...state.gameVersions.values()].filter((v) => v.gameId === game.id).reverse();
      return json(200, { game, versions });
    }
    if (method === 'GET' && pathname.endsWith('/servers')) return json(200, { servers: [] });
    if (method === 'GET' && pathname.endsWith('/engagement')) {
      return json(200, { gameId: pathname.split('/')[4], likesCount: 0, dislikesCount: 0, favoritesCount: 0, userVote: 0, isFavorite: false });
    }
    if (method === 'POST' && pathname.endsWith('/play')) {
      const game = state.games.get(decodeURIComponent(pathname.split('/')[4]));
      if (game) game.playCount += 1;
      return json(200, { success: true, playCount: game?.playCount ?? 1 });
    }
    if (method === 'GET' && pathname === '/api/v1/files') return json(200, { files: [...state.files.values()] });
    if (method === 'GET' && pathname === '/api/v1/files/folders') return json(200, { folders: [] });
    if (method === 'GET' && pathname === '/api/v1/access/keys') return json(200, { keys: [], total: 0 });
    if (method === 'GET' && pathname.startsWith('/api/v1/assets/file/')) {
      return route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'image/png' }, body: createTinyPngBuffer() });
    }
    return json(200, {});
  });
  return state;
}
