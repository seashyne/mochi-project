// Creator clothing publishing: uploads a painted PNG on the Mochi clothing
// template and registers it as a wearable that can be equipped like any other.

import { defaultApiClient } from './client';
import type { ShopItem } from './shopTypes';
import type { StudioSlot } from '../engine/avatar/clothingStarters';

export interface PublishClothingInput {
  slot: StudioSlot;
  name: string;
  /** Price in Mochi Coins. 0 makes the garment free for everyone. */
  price: number;
  png: Blob;
  token: string | null;
}

export interface PublishClothingResult {
  item: ShopItem;
  assetId: string;
  /** Server content-scan verdict: 'flagged' means held for a moderator. */
  scan?: { verdict: string; code: string | null };
}

/** Stable scan refusal code from the server, when the publish was refused. */
export function clothingScanErrorCode(err: unknown): string | null {
  const details = (err as { details?: unknown } | null)?.details;
  if (!details || typeof details !== 'object') return null;
  const code = (details as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

const CLOTHING_ENDPOINT = '/api/v1/avatars/clothing';

export async function publishClothing(input: PublishClothingInput): Promise<PublishClothingResult> {
  const query = new URLSearchParams({
    slot: input.slot,
    name: input.name,
    price: String(Math.max(0, Math.trunc(input.price) || 0))
  });
  const headers: Record<string, string> = { 'Content-Type': 'image/png' };
  if (input.token) headers.Authorization = `Bearer ${input.token}`;
  const res = await defaultApiClient.request<{
    success: boolean;
    item: ShopItem;
    assetId: string;
    scan?: { verdict: string; code: string | null };
  }>(
    `${CLOTHING_ENDPOINT}?${query.toString()}`,
    { method: 'POST', body: input.png, headers }
  );
  return { item: res.item, assetId: res.assetId, scan: res.scan };
}
