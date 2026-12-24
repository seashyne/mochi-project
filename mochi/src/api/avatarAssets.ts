// Client for registry-backed avatar descriptors and appearance manifests.

import { ApiClient, defaultApiClient } from './client';
import type { AvatarAppearanceManifest, AvatarAssetDescriptor } from './avatarAssetsTypes';

export class AvatarAssetsApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  /** Resolves up to 32 wearable asset ids into render descriptors. */
  public async resolveAssets(ids: string[]): Promise<AvatarAssetDescriptor[]> {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) return [];
    const res = await this.client.get<{ descriptors?: AvatarAssetDescriptor[] }>(
      `/api/v1/avatars/assets/resolve?ids=${encodeURIComponent(unique.join(','))}`
    );
    return Array.isArray(res?.descriptors) ? res.descriptors : [];
  }

  /** Fetches a public, server-authoritative appearance manifest. */
  public async getAppearance(userId: string): Promise<AvatarAppearanceManifest | null> {
    try {
      const res = await this.client.get<AvatarAppearanceManifest>(
        `/api/v1/avatars/${encodeURIComponent(userId)}/appearance`
      );
      return res && typeof res.userId === 'string' ? res : null;
    } catch {
      return null;
    }
  }
}

export const avatarAssetsApi = new AvatarAssetsApi();
