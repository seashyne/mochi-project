// Admin moderation client for the avatar asset registry.
// Lives outside admin.ts, which sits at the 300-line ceiling.

import { ApiClient, defaultApiClient } from './client';
import { getStoredToken } from './auth';

export type AdminAssetStatus = 'active' | 'delisted' | 'blocked';

export interface AdminAvatarAsset {
  assetId: string;
  accessId: string | null;
  slot: string;
  kind: string;
  displayName: string | null;
  renderType: 'primitive' | 'glb' | 'texture';
  primitiveStyle: string | null;
  color: string | null;
  status: AdminAssetStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAvatarAssetList {
  ok: boolean;
  items: AdminAvatarAsset[];
  total: number;
  page: number;
  limit: number;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toStatus(value: unknown): AdminAssetStatus {
  return value === 'delisted' || value === 'blocked' ? value : 'active';
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function normalizeAdminAvatarAsset(raw: unknown): AdminAvatarAsset {
  const a = asRecord(raw);
  const renderType = a.renderType ?? a.render_type;
  return {
    assetId: String(a.assetId ?? a.asset_id ?? ''),
    accessId: toStringOrNull(a.accessId ?? a.access_id),
    slot: String(a.slot ?? ''),
    kind: String(a.kind ?? ''),
    displayName: toStringOrNull(a.displayName ?? a.display_name),
    renderType: renderType === 'glb' || renderType === 'texture' ? renderType : 'primitive',
    primitiveStyle: toStringOrNull(a.primitiveStyle ?? a.primitive_style),
    color: toStringOrNull(a.color),
    status: toStatus(a.status),
    createdAt: String(a.createdAt ?? a.created_at ?? ''),
    updatedAt: String(a.updatedAt ?? a.updated_at ?? '')
  };
}

export class AdminAvatarAssetsApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  private authHeaders(): Record<string, string> {
    if (this.client.getToken()) return {};
    const stored = getStoredToken();
    return stored ? { Authorization: `Bearer ${stored}` } : {};
  }

  public async list(params?: {
    status?: AdminAssetStatus | 'all';
    slot?: string;
    query?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminAvatarAssetList> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.slot) qs.set('slot', params.slot);
    if (params?.query) qs.set('query', params.query);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    const endpoint = `/api/v1/admin/avatar-assets${query ? `?${query}` : ''}`;
    const record = asRecord(await this.client.get<unknown>(endpoint, { headers: this.authHeaders() }));
    const items = (Array.isArray(record.items) ? record.items : []).map(normalizeAdminAvatarAsset);
    const limit = toNumber(record.limit ?? params?.limit, 20) || 20;
    const total = toNumber(record.total, items.length);
    const page = toNumber(record.page ?? params?.page, 1);
    return { ok: typeof record.ok === 'boolean' ? record.ok : true, items, total, page, limit };
  }

  public async setStatus(
    assetId: string,
    status: AdminAssetStatus,
    reason?: string
  ): Promise<{ ok: boolean; asset: AdminAvatarAsset }> {
    const endpoint = `/api/v1/admin/avatar-assets/${encodeURIComponent(assetId)}`;
    const record = asRecord(
      await this.client.request<unknown>(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
        headers: this.authHeaders()
      })
    );
    return {
      ok: typeof record.ok === 'boolean' ? record.ok : true,
      asset: normalizeAdminAvatarAsset(record.asset ?? record)
    };
  }
}

export const adminAvatarAssetsApi = new AdminAvatarAssetsApi();
