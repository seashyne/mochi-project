// Shared opaque-box E2E test helpers, fake Three.js/DOM/R2 simulators, and fixtures.
// Strictly <= 300 lines, zero emojis, imports only from ../src/.

import * as THREE from 'three';
import { vi } from 'vitest';
import type { StudioObject, StudioObjectType } from '../src/engine/studio/types';
import type { MaterialTextureSet } from '../src/engine/materials/materialTextures';

export interface ExtendedPbrFields {
  normalTextureAccessId?: string | null;
  normalTextureUrl?: string | null;
  roughnessTextureAccessId?: string | null;
  roughnessTextureUrl?: string | null;
  metalnessTextureAccessId?: string | null;
  metalnessTextureUrl?: string | null;
  aoTextureAccessId?: string | null;
  aoTextureUrl?: string | null;
}

export type ExtendedStudioObject = StudioObject & ExtendedPbrFields;

export function makeStudioPart(id: string, type: StudioObjectType = 'block', extra: Partial<ExtendedStudioObject> = {}): StudioObject {
  return {
    id, name: id, type,
    position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 },
    color: '#3b82f6', anchored: true, canCollide: true, ...extra
  } as unknown as StudioObject;
}

export function createFakeRenderer(width = 800, height = 450, calls = 120, triangles = 40_000): THREE.WebGLRenderer {
  return {
    domElement: { width, height, clientWidth: width, clientHeight: height },
    info: { render: { calls, triangles, lines: 0, points: 0 }, memory: { textures: 2, geometries: 4 } },
    shadowMap: { enabled: true, type: THREE.PCFSoftShadowMap },
    toneMapping: THREE.NoToneMapping,
    toneMappingExposure: 1,
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn()
  } as unknown as THREE.WebGLRenderer;
}

export interface FakeEventTarget {
  addEventListener: (type: string, fn: (event: unknown) => void) => void;
  removeEventListener: (type: string, fn: (event: unknown) => void) => void;
  emit: (type: string, event: Record<string, unknown>) => void;
}

export function createFakeEventTarget(): FakeEventTarget {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    emit(type, event) { listeners.get(type)?.forEach((fn) => fn(event)); }
  };
}

export function createMockCanvas(width = 800, height = 600) {
  const captured = new Set<number>();
  return Object.assign(createFakeEventTarget(), {
    width, height, clientWidth: width, clientHeight: height, style: { cursor: '' },
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    setPointerCapture: vi.fn((id: number) => captured.add(id)),
    releasePointerCapture: vi.fn((id: number) => captured.delete(id)),
    hasPointerCapture: vi.fn((id: number) => captured.has(id))
  });
}

export function withMockGlobals<T>(overrides: { window?: unknown; document?: unknown; fetch?: unknown }, fn: () => T): T {
  const g = globalThis as { window?: unknown; document?: unknown; fetch?: unknown };
  const [prevWin, prevDoc, prevFetch] = [g.window, g.document, g.fetch];
  if ('window' in overrides) g.window = overrides.window;
  if ('document' in overrides) g.document = overrides.document;
  if ('fetch' in overrides) g.fetch = overrides.fetch;
  try { return fn(); } finally { g.window = prevWin; g.document = prevDoc; g.fetch = prevFetch; }
}

export async function withMockFetchAsync<T>(mockFetch: typeof fetch, fn: () => Promise<T>): Promise<T> {
  const g = globalThis as { fetch?: typeof fetch };
  const prev = g.fetch;
  g.fetch = mockFetch;
  try { return await fn(); } finally { g.fetch = prev; }
}

export function createMockTextureSet(seedUrl: string, includeExtended = true): MaterialTextureSet & {
  metalnessMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
} {
  const mk = (tag: string) => Object.assign(new THREE.Texture(), { name: `${seedUrl}:${tag}` });
  return {
    map: mk('color'), normalMap: mk('normal'), roughnessMap: mk('roughness'),
    ...(includeExtended ? { metalnessMap: mk('metalness'), aoMap: mk('ao') } : {})
  };
}

export interface SimulatedR2File {
  id: string; ownerId: string; folderId: string | null; name: string;
  kind: 'image' | 'model' | 'audio' | 'video' | 'script' | 'other';
  objectKey: string; hash: string; sizeBytes: number; contentType: string;
  visibility: 'private' | 'unlisted' | 'public'; accessId: string;
  status: 'ready' | 'blocked' | 'pending'; bytes: Uint8Array; createdAt: string; updatedAt: string;
}

export interface RecordedR2Call { method: string; url: string; headers: Record<string, string>; bodyText?: string; }

function normMime(filename: string, ct: string): string {
  if (ct && ct !== 'application/octet-stream') return ct;
  const l = filename.toLowerCase();
  if (l.endsWith('.exr')) return 'image/x-exr';
  if (l.endsWith('.hdr')) return 'image/vnd.radiance';
  if (l.endsWith('.png')) return 'image/png';
  if (/\.(jpe?g)$/.test(l)) return 'image/jpeg';
  if (l.endsWith('.webp')) return 'image/webp';
  return ct || 'application/octet-stream';
}

export function createFakeR2CloudSimulator(ownerId = 'creator_1') {
  const filesById = new Map<string, SimulatedR2File>();
  const filesByKey = new Map<string, SimulatedR2File>();
  const filesByAccessId = new Map<string, SimulatedR2File>();
  const sessions = new Map<string, { assetKey: string; filename: string; contentType: string; sizeBytes: number; sha256: string; parts: Map<number, Uint8Array> }>();
  const calls: RecordedR2Call[] = [];
  let seq = 0;
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(rawUrl, 'https://api.tonnam.online');
    const method = (init?.method || 'GET').toUpperCase();
    const hdrs: Record<string, string> = {};
    if (init?.headers) new Headers(init.headers).forEach((v, k) => { hdrs[k.toLowerCase()] = v; });
    const bodyText = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ method, url: u.pathname + u.search, headers: hdrs, bodyText });

    if (u.pathname === '/api/v1/assets/multipart/create' && method === 'POST') {
      const p = JSON.parse(bodyText || '{}') as { filename: string; contentType: string; sizeBytes: number; sha256?: string };
      const sha = (p.sha256 || `${++seq}`).toLowerCase();
      const key = `assets/sha256/${sha}`;
      const pub = `https://access-assets.tonnam.online/api/v1/assets/file/${key}`;
      if (filesByKey.has(key)) return json({ existing: true, assetKey: key, publicUrl: pub, sizeBytes: p.sizeBytes, registered: true });
      const uploadId = `upl_${++seq}`;
      sessions.set(uploadId, { assetKey: key, filename: p.filename, contentType: normMime(p.filename, p.contentType), sizeBytes: p.sizeBytes, sha256: sha, parts: new Map() });
      return json({ existing: false, assetKey: key, publicUrl: pub, uploadId, uploadToken: `utok_${uploadId}`, partSize: 64 * 1024 * 1024, totalParts: 1, sizeBytes: p.sizeBytes });
    }
    if (u.pathname === '/api/v1/assets/multipart/part' && method === 'PUT') {
      const uploadId = u.searchParams.get('uploadId') || '';
      const sess = sessions.get(uploadId);
      if (!sess || hdrs['x-upload-token'] !== `utok_${uploadId}`) return json({ error: 'Unauthorized' }, 401);
      const buf = init?.body instanceof Blob ? new Uint8Array(await init.body.arrayBuffer()) : new Uint8Array(0);
      sess.parts.set(Number(u.searchParams.get('partNumber') || '1'), buf);
      return json({ partNumber: Number(u.searchParams.get('partNumber') || '1'), etag: 'etag_1' });
    }
    if (u.pathname === '/api/v1/assets/multipart/complete' && method === 'POST') {
      const uploadId = u.searchParams.get('uploadId') || '';
      const sess = sessions.get(uploadId);
      if (!sess || hdrs['x-upload-token'] !== `utok_${uploadId}`) return json({ error: 'Unauthorized' }, 401);
      const id = `file_${++seq}`;
      const accessId = `acc_${seq.toString(16).padStart(20, '0')}`;
      const now = new Date().toISOString();
      const rec: SimulatedR2File = {
        id, ownerId, folderId: null, name: sess.filename, kind: sess.contentType.startsWith('image/') ? 'image' : 'other',
        objectKey: sess.assetKey, hash: sess.sha256, sizeBytes: sess.sizeBytes, contentType: sess.contentType,
        visibility: 'private', accessId, status: 'ready', bytes: sess.parts.get(1) ?? new Uint8Array(sess.sizeBytes), createdAt: now, updatedAt: now
      };
      filesById.set(id, rec); filesByKey.set(rec.objectKey, rec); filesByAccessId.set(accessId, rec);
      return json({ assetKey: rec.objectKey, publicUrl: `https://access-assets.tonnam.online/api/v1/assets/file/${rec.objectKey}`, sizeBytes: rec.sizeBytes, contentType: rec.contentType, etag: 'etag_final', registered: true });
    }
    if (u.pathname === '/api/v1/files' && method === 'GET') return json({ files: [...filesById.values()] });
    if (u.pathname.startsWith('/api/v1/files/') && method === 'PATCH') {
      const rec = filesById.get(decodeURIComponent(u.pathname.slice('/api/v1/files/'.length)));
      if (!rec) return json({ error: 'Not found' }, 404);
      const patch = JSON.parse(bodyText || '{}') as Partial<SimulatedR2File>;
      if (patch.visibility) rec.visibility = patch.visibility;
      if (patch.name) rec.name = patch.name;
      return json({ file: rec });
    }
    if (u.pathname === '/api/v1/access/keys' && method === 'GET') {
      const keys = [...filesByAccessId.values()].map((f) => ({
        accessId: f.accessId, fileId: f.id, ownerId: f.ownerId, status: f.status, createdAt: f.createdAt,
        name: f.name, kind: f.kind, objectKey: f.objectKey, visibility: f.visibility, contentType: f.contentType,
        url: `https://access-assets.tonnam.online/api/v1/assets/file/${f.objectKey}`
      }));
      return json({ keys, total: keys.length });
    }
    if (u.pathname.startsWith('/api/v1/access/assets/') && method === 'GET') {
      const rec = filesByAccessId.get(decodeURIComponent(u.pathname.slice('/api/v1/access/assets/'.length)));
      if (!rec) return json({ error: 'Not found' }, 404);
      if (rec.status !== 'ready') return json({ error: 'Blocked' }, 409);
      return json({ accessId: rec.accessId, fileId: rec.id, name: rec.name, kind: rec.kind, contentType: rec.contentType, sizeBytes: rec.sizeBytes, visibility: rec.visibility, status: 'ready', url: `https://access-assets.tonnam.online/api/v1/assets/file/${rec.objectKey}` });
    }
    if (u.pathname.startsWith('/api/v1/assets/file/') && method === 'GET') {
      const rec = filesByKey.get(decodeURIComponent(u.pathname.slice('/api/v1/assets/file/'.length)));
      if (!rec) return json({ error: 'Not found' }, 404);
      if (rec.visibility === 'private' && !hdrs.authorization && !hdrs['x-access-token']) return json({ error: 'Unauthorized' }, 401);
      const h: Record<string, string> = { 'Content-Type': rec.contentType, 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };
      if (rec.contentType === 'application/octet-stream') h['Content-Disposition'] = 'attachment';
      return new Response(new Uint8Array(rec.bytes), { status: 200, headers: h });
    }
    if (u.pathname === '/api/v1/games/drafts' && method === 'POST') {
      const body = JSON.parse(bodyText || '{}') as { title: string; manifestJson: string };
      const parsed = JSON.parse(body.manifestJson || '{}') as { environment?: { customSkyboxAccessId?: string }; objects?: Array<Record<string, unknown>> };
      const refs: string[] = [];
      if (parsed.environment?.customSkyboxAccessId) refs.push(parsed.environment.customSkyboxAccessId);
      for (const o of parsed.objects || []) {
        for (const k of ['textureAccessId', 'normalTextureAccessId', 'roughnessTextureAccessId', 'metalnessTextureAccessId', 'aoTextureAccessId', 'assetAccessId']) {
          if (typeof o[k] === 'string' && o[k]) refs.push(o[k] as string);
        }
      }
      const bad = refs.filter((id) => !filesByAccessId.has(id) || filesByAccessId.get(id)!.status !== 'ready');
      if (bad.length > 0) return json({ error: 'Assets must be uploaded before they can be used', details: bad }, 400);
      return json({ draft: { id: `draft_${++seq}`, creatorId: ownerId, gameId: null, title: body.title, description: null, slug: null, manifestJson: body.manifestJson, versionNumber: '0.1.0', isAutosave: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } });
    }
    return json({ error: `Unhandled ${method} ${u.pathname}` }, 404);
  }) as typeof fetch;

  return { fetch: fakeFetch, calls, filesById, filesByAccessId };
}
