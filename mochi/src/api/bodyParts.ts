// Publishes a creator GLB for one R6 body part as a versioned wearable asset.

import { defaultApiClient } from './client';
import type { ShopItem } from './shopTypes';
import type { BodyPartId } from './types';

export interface PublishBodyPartInput {
  part: BodyPartId;
  name: string;
  price: number;
  glb: Blob;
  token: string | null;
}

export interface PublishBodyPartResult {
  item: ShopItem;
  assetId: string;
}

export async function publishBodyPart(input: PublishBodyPartInput): Promise<PublishBodyPartResult> {
  const query = new URLSearchParams({
    part: input.part,
    name: input.name,
    price: String(Math.max(0, Math.trunc(input.price) || 0))
  });
  const headers: Record<string, string> = { 'Content-Type': 'model/gltf-binary' };
  if (input.token) headers.Authorization = `Bearer ${input.token}`;
  const res = await defaultApiClient.request<{ success: boolean; item: ShopItem; assetId: string }>(
    `/api/v1/avatars/body-part?${query.toString()}`,
    { method: 'POST', body: input.glb, headers }
  );
  return { item: res.item, assetId: res.assetId };
}
