// API client for the creator marketplace: browse, list, buy, use.

import { ApiClient, defaultApiClient } from './client';

export interface MarketplaceListing {
  id: string;
  fileId: string;
  sellerId: string;
  title: string;
  description: string;
  tags: string;
  kind: string;
  license: 'cc0' | 'mochi-free' | 'paid';
  priceCoins: number;
  pinnedVersionId: string | null;
  status: 'pending' | 'active' | 'rejected' | 'delisted';
  usesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateListingInput {
  fileId: string;
  title: string;
  description?: string;
  tags?: string;
  license: 'cc0' | 'mochi-free' | 'paid';
  priceCoins?: number;
}

export interface MarketplaceQuota {
  userId: string;
  storageBytesLimit: number;
  uploadsPerDay: number;
  storageBytesUsed: number;
  uploadsToday: number;
}

interface RawResponse {
  success?: boolean;
  items?: MarketplaceListing[];
  listing?: MarketplaceListing;
}

export class MarketplaceApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  async list(filter: { kind?: string; q?: string } = {}): Promise<MarketplaceListing[]> {
    const qs = new URLSearchParams();
    if (filter.kind) qs.set('kind', filter.kind);
    if (filter.q) qs.set('q', filter.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const body = await this.client.get<RawResponse>(`/api/v1/marketplace${suffix}`);
    return Array.isArray(body.items) ? body.items : [];
  }

  async createListing(input: CreateListingInput, authToken: string): Promise<MarketplaceListing | null> {
    const body = await this.client.post<RawResponse>('/api/v1/marketplace', {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(input)
    });
    return body.listing ?? null;
  }

  async buy(listingId: string, authToken: string): Promise<boolean> {
    try {
      await this.client.post<RawResponse>(`/api/v1/marketplace/${encodeURIComponent(listingId)}/buy`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      return true;
    } catch {
      return false;
    }
  }

  async recordUse(listingId: string): Promise<void> {
    await this.client
      .post<RawResponse>(`/api/v1/marketplace/${encodeURIComponent(listingId)}/use`, {})
      .catch(() => {});
  }

  async delist(listingId: string, authToken: string): Promise<boolean> {
    try {
      await this.client.request(`/api/v1/marketplace/${encodeURIComponent(listingId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      return true;
    } catch {
      return false;
    }
  }

  async quota(authToken: string): Promise<MarketplaceQuota | null> {
    try {
      return await this.client.get<MarketplaceQuota>('/api/v1/assets/quota', {
        headers: { Authorization: `Bearer ${authToken}` }
      });
    } catch {
      return null;
    }
  }
}

export const marketplaceApi = new MarketplaceApi();
