// Client for creator animation packs and their equipped state.

import { defaultApiClient } from './client';

export interface EmotePack {
  id: string;
  creatorId: string;
  name: string;
  description: string | null;
  emoteIds: string[];
  price: number;
  status: string;
  owned: boolean;
  createdAt: string;
  updatedAt: string;
}

async function unwrap(raw: unknown): Promise<EmotePack> {
  const record = (raw ?? {}) as Partial<EmotePack>;
  return {
    id: String(record.id ?? ''),
    creatorId: String(record.creatorId ?? ''),
    name: String(record.name ?? ''),
    description: record.description ?? null,
    emoteIds: Array.isArray(record.emoteIds) ? record.emoteIds : [],
    price: Number(record.price ?? 0),
    status: String(record.status ?? 'approved'),
    owned: Boolean(record.owned),
    createdAt: String(record.createdAt ?? ''),
    updatedAt: String(record.updatedAt ?? '')
  };
}

export interface PublishableEmote {
  id: string;
  name: string;
}

export const emotePacksApi = {
  /** Emotes the signed-in creator already owns and may group into a pack. */
  async myEmotes(): Promise<PublishableEmote[]> {
    const res = await defaultApiClient.get<{ success: boolean; emotes: PublishableEmote[] }>(
      '/api/v1/avatars/emote-packs/available-emotes'
    );
    return (res.emotes ?? []).map((emote) => ({ id: String(emote.id ?? ''), name: String(emote.name ?? '') }));
  },

  async list(): Promise<EmotePack[]> {
    const res = await defaultApiClient.get<{ success: boolean; packs: unknown[] }>('/api/v1/avatars/emote-packs');
    return Promise.all((res.packs ?? []).map(unwrap));
  },

  async publish(input: { name: string; description: string; emoteIds: string[]; price: number }): Promise<EmotePack> {
    const res = await defaultApiClient.post<{ success: boolean; pack: unknown }>('/api/v1/avatars/emote-packs', input);
    return unwrap(res.pack);
  }
};
