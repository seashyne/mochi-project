// Avatars API client module for Mochi Web Platform

import { ApiClient, defaultApiClient } from './client';
import {
  UserAvatar,
  UpdateAvatarRequest,
  AvatarApiResponse,
  AvatarCatalogItem,
  AvatarCatalogResponse,
  AccessoryKind,
  ResolvedAccessories
} from './types';

export class AvatarsApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  // Retrieves the public accessory catalog of equippable hats and shirts
  public async getCatalog(): Promise<AvatarCatalogItem[]> {
    const res = await this.client.get<AvatarCatalogResponse>('/api/v1/avatars/catalog');
    return Array.isArray(res?.items) ? res.items : [];
  }

  // Retrieves the current authenticated user's 3D avatar
  public async getMyAvatar(token?: string): Promise<UserAvatar> {
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await this.client.get<AvatarApiResponse>('/api/v1/avatars/me', { headers });
    return res.avatar;
  }

  // Updates customization attributes for the current user's 3D avatar
  public async updateMyAvatar(
    updates: UpdateAvatarRequest,
    token?: string
  ): Promise<UserAvatar> {
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await this.client.put<AvatarApiResponse>(
      '/api/v1/avatars/me',
      updates,
      { headers }
    );
    return res.avatar;
  }

  // Fetches a public 3D avatar configuration by user ID
  public async getAvatarByUserId(userId: string): Promise<UserAvatar | null> {
    try {
      const endpoint = `/api/v1/avatars/${encodeURIComponent(userId)}`;
      const res = await this.client.get<AvatarApiResponse>(endpoint);
      return res.avatar;
    } catch {
      return null;
    }
  }
}

export const avatarsApi = new AvatarsApi();

const WEARABLE_SLOTS: { field: keyof Pick<UserAvatar, 'hatId' | 'shirtId' | 'hairId' | 'faceId' | 'backId' | 'pantsId' | 'skinId' | 'headDecalId' | 'wristId' | 'waistId'>; kind: AccessoryKind }[] = [
  { field: 'hatId', kind: 'hat' },
  { field: 'shirtId', kind: 'shirt' },
  { field: 'hairId', kind: 'hair' },
  { field: 'faceId', kind: 'face' },
  { field: 'backId', kind: 'back' },
  { field: 'pantsId', kind: 'pants' },
  { field: 'skinId', kind: 'skin' },
  { field: 'headDecalId', kind: 'headDecal' },
  { field: 'wristId', kind: 'wrist' },
  { field: 'waistId', kind: 'waist' }
];

// Resolves equipped accessory ids across all 6 wearable slots into renderable definitions
export function resolveAvatarAccessories(
  avatar: Partial<Pick<UserAvatar, 'hatId' | 'shirtId' | 'hairId' | 'faceId' | 'backId' | 'pantsId' | 'skinId' | 'headDecalId' | 'wristId' | 'waistId'>> | null | undefined,
  catalog: AvatarCatalogItem[]
): ResolvedAccessories {
  const resolved: ResolvedAccessories = {};
  if (!avatar) return resolved;

  for (const { field, kind } of WEARABLE_SLOTS) {
    const id = avatar[field];
    if (!id) continue;
    const match = catalog.find((item) => item.id === id && item.kind === kind);
    if (match) resolved[kind] = { style: match.style, color: match.color };
  }
  return resolved;
}
