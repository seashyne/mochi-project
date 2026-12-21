// Games API client module for Mochi Web Platform

import { ApiClient, defaultApiClient } from './client';
import {
  CreateGameRequest,
  GameDetail,
  GameDetailResponse,
  GameListResponse,
  GameVersion,
  PublishVersionRequest,
  UpdateGameRequest
} from './types';

export interface GameEngagementResponse {
  gameId: string;
  likesCount: number;
  dislikesCount: number;
  favoritesCount: number;
  userVote: -1 | 0 | 1;
  isFavorite: boolean;
}

export interface GameServerShard {
  roomId: string;
  shard: number;
  activePlayers: number;
  capacity: number;
  players: Array<{ id: string; username: string }>;
}

export class GamesApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  public async getEngagement(gameId: string, token?: string | null): Promise<GameEngagementResponse> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.get<GameEngagementResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/engagement`,
      token ? { headers } : undefined
    );
  }

  public async vote(gameId: string, vote: -1 | 0 | 1, token: string): Promise<GameEngagementResponse> {
    return this.client.post<GameEngagementResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/vote`,
      { vote },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  }

  public async favorite(gameId: string, favorite: boolean | undefined, token: string): Promise<GameEngagementResponse> {
    return this.client.post<GameEngagementResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/favorite`,
      favorite === undefined ? {} : { favorite },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  }

  public async serverSnapshot(gameId: string, summary = false) {
    const res = await this.client.get<{ servers?: GameServerShard[]; activePlayers?: number | null }>(
      `/api/v1/games/${encodeURIComponent(gameId)}/servers${summary ? '?summary=1' : ''}`
    );
    const count = res.activePlayers;
    const activePlayers = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : null;
    // Legacy responses could manufacture an empty shard 0 when all probes failed.
    // Keep reported occupied rooms without treating a partial list as a global total.
    // New responses always include the total, with null denoting incomplete coverage.
    const hasSnapshot = activePlayers !== null || count === null;
    const servers = Array.isArray(res.servers)
      ? res.servers.filter(s => s?.roomId && Number.isSafeInteger(s.shard) && s.shard >= 0 &&
        Number.isSafeInteger(s.activePlayers) && s.activePlayers >= 0 && Number.isSafeInteger(s.capacity) &&
        s.capacity > 0 && Array.isArray(s.players) && (hasSnapshot || s.activePlayers > 0))
      : [];
    return { servers, activePlayers };
  }

  public async listServers(gameId: string): Promise<GameServerShard[]> {
    return (await this.serverSnapshot(gameId)).servers;
  }

  public async list(params?: {
    search?: string;
    page?: number;
    limit?: number;
    creatorId?: string;
    status?: string;
    token?: string | null;
  }): Promise<GameListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.search) {
      searchParams.set('search', params.search);
    }
    if (params?.page) {
      searchParams.set('page', String(params.page));
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.creatorId) {
      searchParams.set('creatorId', params.creatorId);
    }
    if (params?.status) {
      searchParams.set('status', params.status);
    }
    const query = searchParams.toString();
    const endpoint = query ? `/api/v1/games?${query}` : '/api/v1/games';
    const headers: Record<string, string> = {};
    if (params?.token) headers['Authorization'] = `Bearer ${params.token}`;
    return this.client.get<GameListResponse>(endpoint, params?.token ? { headers } : undefined);
  }

  public async get(id: string, token?: string | null): Promise<GameDetailResponse> {
    const endpoint = `/api/v1/games/${encodeURIComponent(id)}`;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.get<GameDetailResponse>(endpoint, token ? { headers } : undefined);
  }

  public async create(
    data: CreateGameRequest,
    token?: string
  ): Promise<{ game: GameDetail }> {
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return this.client.post<{ game: GameDetail }>('/api/v1/games', data, { headers });
  }

  public async update(
    gameId: string,
    data: UpdateGameRequest,
    token?: string | null
  ): Promise<{ game: GameDetail }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.patch<{ game: GameDetail }>(
      `/api/v1/games/${encodeURIComponent(gameId)}`,
      data,
      token ? { headers } : undefined
    );
  }

  public async publish(
    gameId: string,
    data: PublishVersionRequest,
    token?: string
  ): Promise<{ version: GameVersion; game?: GameDetail | null }> {
    const endpoint = `/api/v1/games/${encodeURIComponent(gameId)}/publish`;
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return this.client.post<{ version: GameVersion; game?: GameDetail | null }>(endpoint, data, { headers });
  }

  public async recordPlay(
    gameId: string,
    token?: string | null
  ): Promise<{ success: boolean; playCount: number }> {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return this.client.post<{ success: boolean; playCount: number }>(
      `/api/v1/games/${encodeURIComponent(gameId)}/play`,
      {},
      token ? { headers } : undefined
    );
  }
}

export const gamesApi = new GamesApi();
