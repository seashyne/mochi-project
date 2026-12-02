// Composable in-memory D1 stand-in supporting asset_files, asset_access_keys,
// asset_access_grants, and studio_project_drafts for M39 integration tests.

import { createFileMockDb } from './mockFileDb';
import type { StudioDraftRow } from './mockDraftDb';

interface KeyRow {
  access_id: string;
  file_id: string;
  owner_id: string;
  status: string;
  created_at: string;
}

interface GrantRow {
  id: string;
  file_id: string;
  owner_id: string;
  grantee_type: string;
  grantee_id: string | null;
  permission: string;
  token_hash: string | null;
  label: string | null;
  expires_at: string | null;
  created_at: string;
}

interface FileJoinedRow {
  name: string;
  kind: string;
  object_key: string;
  visibility: string;
  content_type: string;
}

function ok<T>(rows: T[], changes = 0): D1Result<T> {
  return { results: rows, success: true, meta: { changes } as D1Result<T>['meta'] };
}

export function createAccessMockDb(): D1Database {
  const base = createFileMockDb();
  const basePrepare = base.prepare.bind(base);
  const keys = new Map<string, KeyRow>();
  const grants = new Map<string, GrantRow>();
  const drafts = new Map<string, StudioDraftRow>();

  base.prepare = (query: string) => {
    const q = query.trim().replace(/\s+/g, ' ');
    const isKeys = q.includes('asset_access_keys');
    const isGrants = q.includes('asset_access_grants');
    const isDrafts = q.includes('studio_project_drafts');
    if (!isKeys && !isGrants && !isDrafts) return basePrepare(query);

    let bound: unknown[] = [];
    const stmt = {
      bind(...params: unknown[]) {
        bound = params;
        return stmt;
      },
      async first<T>(): Promise<T | null> {
        const res = await stmt.all<T>();
        return res.results?.length ? res.results[0] : null;
      },
      async all<T>(): Promise<D1Result<T>> {
        if (isKeys && q.includes('JOIN asset_files')) {
          const ownerId = String(bound[0]);
          const owned = [...keys.values()]
            .filter((k) => k.owner_id === ownerId)
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
          const joined: Array<KeyRow & Record<string, string>> = [];
          for (const k of owned) {
            const file = await basePrepare('SELECT * FROM asset_files WHERE id = ? LIMIT 1')
              .bind(k.file_id)
              .first<FileJoinedRow>();
            if (!file) continue;
            joined.push({
              ...k,
              file_name: file.name,
              file_kind: file.kind,
              object_key: file.object_key,
              visibility: file.visibility,
              content_type: file.content_type
            });
          }
          return ok(joined as unknown as T[]);
        }
        if (isKeys && q.includes('WHERE access_id = ?')) {
          const row = keys.get(String(bound[0]));
          return ok((row ? [row] : []) as unknown as T[]);
        }
        if (isKeys && q.includes('WHERE file_id = ?')) {
          const row = [...keys.values()].find((k) => k.file_id === String(bound[0]));
          return ok((row ? [row] : []) as unknown as T[]);
        }
        if (isKeys && q.includes('WHERE owner_id = ?')) {
          const list = [...keys.values()]
            .filter((k) => k.owner_id === String(bound[0]))
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
          return ok(list as unknown as T[]);
        }
        if (isGrants && q.includes('WHERE file_id = ?')) {
          const list = [...grants.values()].filter((g) => g.file_id === String(bound[0]));
          return ok(list as unknown as T[]);
        }
        if (isGrants && q.includes('WHERE token_hash = ?')) {
          const row = [...grants.values()].find((g) => g.token_hash === String(bound[0]));
          return ok((row ? [row] : []) as unknown as T[]);
        }
        if (isGrants && q.includes('WHERE id = ?')) {
          const row = grants.get(String(bound[0]));
          return ok((row ? [row] : []) as unknown as T[]);
        }
        if (isDrafts && q.includes('WHERE id = ?')) {
          const row = drafts.get(String(bound[0]));
          return ok((row ? [row] : []) as unknown as T[]);
        }
        if (isDrafts && q.includes('WHERE creator_id = ?')) {
          const list = [...drafts.values()].filter((d) => d.creator_id === String(bound[0]));
          return ok(list as unknown as T[]);
        }
        return ok([] as unknown as T[]);
      },
      async run(): Promise<D1Result<unknown>> {
        if (q.startsWith('INSERT INTO asset_access_keys')) {
          const [access_id, file_id, owner_id, status, created_at] = bound;
          keys.set(String(access_id), {
            access_id: String(access_id),
            file_id: String(file_id),
            owner_id: String(owner_id),
            status: String(status),
            created_at: String(created_at)
          });
          return ok([], 1);
        }
        if (q.startsWith('UPDATE asset_access_keys')) {
          const [status, access_id, owner_id] = bound;
          const row = keys.get(String(access_id));
          if (!row || row.owner_id !== String(owner_id)) return ok([], 0);
          row.status = String(status);
          return ok([], 1);
        }
        if (q.startsWith('DELETE FROM asset_access_keys')) {
          const fileId = String(bound[0]);
          let changes = 0;
          for (const [id, k] of keys.entries()) {
            if (k.file_id === fileId) {
              keys.delete(id);
              changes += 1;
            }
          }
          return ok([], changes);
        }
        if (q.startsWith('INSERT INTO asset_access_grants')) {
          const [id, file_id, owner_id, grantee_type, grantee_id, permission, token_hash, label, expires_at, created_at] = bound;
          grants.set(String(id), {
            id: String(id),
            file_id: String(file_id),
            owner_id: String(owner_id),
            grantee_type: String(grantee_type),
            grantee_id: grantee_id ? String(grantee_id) : null,
            permission: String(permission),
            token_hash: token_hash ? String(token_hash) : null,
            label: label ? String(label) : null,
            expires_at: expires_at ? String(expires_at) : null,
            created_at: String(created_at)
          });
          return ok([], 1);
        }
        if (q.startsWith('INSERT INTO studio_project_drafts')) {
          const [
            id, creator_id, game_id, title, description, slug, manifest_json,
            manifest_key, manifest_hash, manifest_size, version_number,
            save_version, game_version, publish_version, published_version_id,
            is_autosave, created_at, updated_at
          ] = bound;
          const existing = drafts.get(String(id));
          const incomingSave = Number(save_version) || 1;
          drafts.set(String(id), {
            id: String(id),
            creator_id: String(creator_id),
            game_id: game_id ? String(game_id) : (existing?.game_id ?? null),
            title: String(title),
            description: description ? String(description) : null,
            slug: slug ? String(slug) : null,
            manifest_json: String(manifest_json),
            manifest_key: manifest_key ? String(manifest_key) : null,
            manifest_hash: manifest_hash ? String(manifest_hash) : null,
            manifest_size: manifest_size == null ? null : Number(manifest_size),
            version_number: String(version_number),
            save_version: existing ? Math.max(existing.save_version + 1, incomingSave) : incomingSave,
            game_version: String(game_version || version_number || '0.1.0'),
            publish_version: publish_version ? String(publish_version) : (existing?.publish_version ?? null),
            published_version_id: published_version_id
              ? String(published_version_id)
              : (existing?.published_version_id ?? null),
            is_autosave: Number(is_autosave),
            created_at: existing ? existing.created_at : String(created_at),
            updated_at: String(updated_at)
          });
          return ok([], 1);
        }
        return ok([], 0);
      }
    };
    return stmt as unknown as D1PreparedStatement;
  };

  return base;
}

async function toBytes(value: unknown): Promise<Uint8Array> {
  if (value instanceof Uint8Array) return value;
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value instanceof ReadableStream) return new Uint8Array(await new Response(value).arrayBuffer());
  throw new Error('Unsupported body');
}

export class PipelineBucket {
  objects = new Map<string, { data: Uint8Array; contentType: string }>();
  private uploads = new Map<string, { key: string; contentType: string; parts: Map<number, Uint8Array> }>();

  async head(key: string) {
    const obj = this.objects.get(key);
    return obj ? ({ key, size: obj.data.length, etag: 'e1' } as unknown as R2Object) : null;
  }
  async get(key: string) {
    const obj = this.objects.get(key);
    if (!obj) return null;
    return {
      body: new Response(obj.data).body,
      size: obj.data.length,
      etag: 'e1',
      httpEtag: '"e1"',
      httpMetadata: { contentType: obj.contentType }
    } as unknown as R2ObjectBody;
  }
  async put(key: string, value: unknown, options?: R2PutOptions) {
    const data = await toBytes(value);
    const ct = (options?.httpMetadata as { contentType?: string } | undefined)?.contentType || 'application/octet-stream';
    this.objects.set(key, { data, contentType: ct });
    return { key, size: data.length } as unknown as R2Object;
  }
  async delete(key: string) { this.objects.delete(key); }
  async createMultipartUpload(key: string, options?: R2MultipartOptions) {
    const uploadId = crypto.randomUUID();
    const ct = (options?.httpMetadata as { contentType?: string } | undefined)?.contentType || 'application/octet-stream';
    this.uploads.set(uploadId, { key, contentType: ct, parts: new Map() });
    return this.resumeMultipartUpload(key, uploadId);
  }
  resumeMultipartUpload(key: string, uploadId: string): R2MultipartUpload {
    const rec = this.uploads.get(uploadId)!;
    return {
      key,
      uploadId,
      uploadPart: async (partNumber: number, value: unknown) => {
        rec.parts.set(partNumber, await toBytes(value));
        return { partNumber, etag: `etag-${partNumber}` };
      },
      complete: async (parts: R2UploadedPart[]) => {
        const chunks = parts.map((p) => rec.parts.get(p.partNumber)!);
        const merged = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
        let off = 0;
        for (const c of chunks) { merged.set(c, off); off += c.length; }
        this.objects.set(key, { data: merged, contentType: rec.contentType });
        this.uploads.delete(uploadId);
        return { key, size: merged.length, etag: 'etag-done' } as unknown as R2Object;
      },
      abort: async () => { this.uploads.delete(uploadId); }
    } as R2MultipartUpload;
  }
}
