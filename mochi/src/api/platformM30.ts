// Client API wrappers for M30 Creator Economy (GamePasses/DevProducts),
// Global OrderedDataStore, Cross-Shard MessagingService, and TeleportService.

import { defaultApiClient } from './client';

function authHeaders(token?: string | null): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export type GameProductType = 'gamepass' | 'devproduct';

export interface GameProduct {
  id: string;
  gameId: string;
  creatorId: string;
  productType: GameProductType;
  name: string;
  description: string;
  priceCoins: number;
  icon: string;
  active: boolean;
  salesCount: number;
  owned?: boolean;
  createdAt: string;
}

export interface ProductPurchaseResult {
  success: boolean;
  receipt: {
    id: string;
    productId: string;
    gameId: string;
    priceCoins: number;
    creatorPayout: number;
    platformFee: number;
    createdAt: string;
  };
  balance: number;
  ownedPassIds: string[];
}

export interface CreatorRevenueSummary {
  totalGrossCoins: number;
  totalCreatorPayout: number;
  totalSales: number;
  byGame: Array<{ gameId: string; salesCount: number; grossCoins: number; creatorPayout: number }>;
}

export interface CreatorGameAnalytics {
  gameId: string;
  slug: string;
  title: string;
  status: string;
  playCount: number;
  productCount: number;
  salesCount: number;
  grossCoins: number;
  creatorPayout: number;
  sessions: number;
  avgFps: number;
  avgSessionSeconds: number;
  crashes: number;
}

export interface CreatorDailyPoint {
  date: string;
  grossCoins: number;
  creatorPayout: number;
  salesCount: number;
}

export interface CreatorRecentSale {
  id: string;
  productId: string;
  productName: string;
  gameId: string;
  gameTitle: string;
  productType: GameProductType;
  priceCoins: number;
  creatorPayout: number;
  platformFee: number;
  createdAt: string;
}

export interface CreatorAnalyticsDashboard {
  creatorSharePercent: number;
  wallet: {
    balance: number;
    earnedBalance: number;
    earnedPending: number;
  };
  totals: {
    publishedGames: number;
    totalPlays: number;
    totalSessions: number;
    avgFps: number;
    avgSessionSeconds: number;
    totalCrashes: number;
    totalGrossCoins: number;
    totalCreatorPayout: number;
    totalPlatformFee: number;
    totalSales: number;
    gamePassSales: number;
    devProductSales: number;
  };
  dailySeries: CreatorDailyPoint[];
  games: CreatorGameAnalytics[];
  recentSales: CreatorRecentSale[];
}

export interface OrderedDataEntry {
  key: string;
  value: number;
  updatedAt: string;
}

export interface PrivateServerInfo {
  id: string;
  gameId: string;
  ownerId: string;
  accessCode: string;
  name: string;
  maxPlayers: number;
  roomId: string;
  createdAt: string;
}

export interface TeleportTicketResult {
  ticket: string;
  targetGameId: string;
  targetSlug: string;
  targetTitle: string;
  shard: number | null;
  accessCode: string | null;
  roomId: string;
  teleportData: unknown;
}

export const billingApi = {
  listProducts(gameId: string, token?: string | null) {
    return defaultApiClient.get<{ success: boolean; products: GameProduct[] }>(
      `/api/v1/billing/games/${encodeURIComponent(gameId)}/products`,
      authHeaders(token)
    );
  },

  createProduct(
    gameId: string,
    token: string,
    payload: { productType: GameProductType; name: string; description?: string; priceCoins: number; icon?: string }
  ) {
    return defaultApiClient.post<{ success: boolean; product: GameProduct }>(
      `/api/v1/billing/games/${encodeURIComponent(gameId)}/products`,
      payload,
      authHeaders(token)
    );
  },

  buyProduct(productId: string, token: string) {
    return defaultApiClient.post<ProductPurchaseResult>(
      `/api/v1/billing/products/${encodeURIComponent(productId)}/buy`,
      undefined,
      authHeaders(token)
    );
  },

  getEntitlements(gameId: string, token: string) {
    return defaultApiClient.get<{ success: boolean; gameId: string; ownedPassIds: string[] }>(
      `/api/v1/billing/games/${encodeURIComponent(gameId)}/entitlements`,
      authHeaders(token)
    );
  },

  manageProducts(gameId: string, token: string) {
    return defaultApiClient.get<{ success: boolean; gameId: string; products: GameProduct[] }>(
      `/api/v1/billing/games/${encodeURIComponent(gameId)}/products/manage`,
      authHeaders(token)
    );
  },

  updateProduct(
    productId: string,
    token: string,
    patch: { name?: string; description?: string; priceCoins?: number; icon?: string; active?: boolean }
  ) {
    return defaultApiClient.patch<{ success: boolean; product: GameProduct }>(
      `/api/v1/billing/products/${encodeURIComponent(productId)}`,
      patch,
      authHeaders(token)
    );
  },

  getCreatorRevenue(token: string) {
    return defaultApiClient.get<{ success: boolean; summary: CreatorRevenueSummary }>(
      '/api/v1/billing/creator/revenue',
      authHeaders(token)
    );
  },

  getCreatorAnalytics(token: string, days = 14) {
    return defaultApiClient.get<{ success: boolean; analytics: CreatorAnalyticsDashboard }>(
      `/api/v1/billing/creator/analytics?days=${encodeURIComponent(String(days))}`,
      authHeaders(token)
    );
  }
};

export const globalStoreApi = {
  getOrderedSorted(gameId: string, storeName: string, limit = 10, asc = false) {
    return defaultApiClient.get<{ success: boolean; entries: OrderedDataEntry[] }>(
      `/api/v1/stores/${encodeURIComponent(gameId)}/ordered/${encodeURIComponent(storeName)}?limit=${limit}&asc=${asc ? '1' : '0'}`
    );
  },

  setOrderedScore(gameId: string, storeName: string, key: string, value: number, token: string) {
    return defaultApiClient.post<{ success: boolean; entry: OrderedDataEntry }>(
      `/api/v1/stores/${encodeURIComponent(gameId)}/ordered/${encodeURIComponent(storeName)}`,
      { key, value },
      authHeaders(token)
    );
  },

  incrementOrderedScore(gameId: string, storeName: string, key: string, increment: number, token: string) {
    return defaultApiClient.post<{ success: boolean; entry: OrderedDataEntry }>(
      `/api/v1/stores/${encodeURIComponent(gameId)}/ordered/${encodeURIComponent(storeName)}`,
      { key, increment },
      authHeaders(token)
    );
  },

  publishMessage(gameId: string, topic: string, payload: unknown, token: string) {
    return defaultApiClient.post<{ success: boolean }>(
      `/api/v1/stores/${encodeURIComponent(gameId)}/messaging/${encodeURIComponent(topic)}`,
      { payload },
      authHeaders(token)
    );
  },

  pollMessages(gameId: string, topic: string, since?: string) {
    const query = since ? `?since=${encodeURIComponent(since)}` : '';
    return defaultApiClient.get<{ success: boolean; messages: Array<{ id: string; payload: unknown; createdAt: string }> }>(
      `/api/v1/stores/${encodeURIComponent(gameId)}/messaging/${encodeURIComponent(topic)}${query}`
    );
  }
};

export const teleportApi = {
  reservePrivateServer(gameId: string, token: string, name?: string, maxPlayers?: number) {
    return defaultApiClient.post<{ success: boolean; server: PrivateServerInfo }>(
      '/api/v1/teleport/reserve',
      { gameId, name, maxPlayers },
      authHeaders(token)
    );
  },

  listPrivateServers(gameId: string, token: string) {
    return defaultApiClient.get<{ success: boolean; servers: PrivateServerInfo[] }>(
      `/api/v1/teleport/games/${encodeURIComponent(gameId)}/private-servers`,
      authHeaders(token)
    );
  },

  createTicket(
    token: string,
    payload: { targetGameId: string; shard?: number | null; accessCode?: string | null; teleportData?: unknown }
  ) {
    return defaultApiClient.post<TeleportTicketResult & { success: boolean }>(
      '/api/v1/teleport/ticket',
      payload,
      authHeaders(token)
    );
  }
};
