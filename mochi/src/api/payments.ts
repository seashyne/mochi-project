// M34 Client SDK for Real-Money Coin Top-Up Packs & Creator DevEx Payouts.

import { defaultApiClient } from './client';
import { getStoredToken } from './auth';

export interface CoinPack {
  id: string;
  label: string;
  coins: number;
  bonusCoins: number;
  usdCents: number;
  thbSatang: number;
}

export interface TopupOrder {
  id: string;
  packId: string;
  coinsAmount: number;
  amountUsdCents: number;
  amountThbSatang: number;
  currency: 'USD' | 'THB';
  provider: 'stripe' | 'promptpay' | 'sandbox';
  providerRef: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  createdAt: string;
  paidAt: string | null;
}

export interface PayoutRequest {
  id: string;
  creatorId: string;
  coinsRequested: number;
  payoutUsdCents: number;
  destinationMethod: 'promptpay' | 'bank' | 'paypal';
  destinationMasked: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  reviewNote: string | null;
  createdAt: string;
}

function authOpts(token?: string | null) {
  const jwt = token || getStoredToken();
  return jwt ? { headers: { Authorization: `Bearer ${jwt}` } } : undefined;
}

export const paymentsApi = {
  async getPacks(): Promise<{
    packs: CoinPack[];
    minPayoutCoins: number;
    providers: { stripe: boolean; promptpay: boolean; sandbox: boolean };
  }> {
    return defaultApiClient.get('/api/v1/payments/packs');
  },

  async listOrders(token?: string | null): Promise<TopupOrder[]> {
    const res = await defaultApiClient.get<{ orders: TopupOrder[] }>('/api/v1/payments/orders', authOpts(token));
    return res.orders ?? [];
  },

  async createCheckout(
    payload: { packId: string; provider: 'stripe' | 'promptpay' | 'sandbox'; currency: 'USD' | 'THB' },
    token?: string | null
  ): Promise<TopupOrder> {
    const res = await defaultApiClient.post<{ order: TopupOrder }>('/api/v1/payments/checkout', payload, authOpts(token));
    return res.order;
  },

  async completeSandboxOrder(orderId: string, token?: string | null): Promise<{ balance: number; order: TopupOrder }> {
    return defaultApiClient.post(`/api/v1/payments/sandbox/${encodeURIComponent(orderId)}/complete`, {}, authOpts(token));
  },

  async listMyPayouts(token?: string | null): Promise<PayoutRequest[]> {
    const res = await defaultApiClient.get<{ payouts: PayoutRequest[] }>('/api/v1/payments/payouts', authOpts(token));
    return res.payouts ?? [];
  },

  async requestPayout(
    payload: { coinsRequested: number; method: 'promptpay' | 'bank' | 'paypal'; destination: string },
    token?: string | null
  ): Promise<{ payout: PayoutRequest; balance: number; earnedBalance: number }> {
    return defaultApiClient.post('/api/v1/payments/payouts', payload, authOpts(token));
  },

  async listAdminPayouts(status = 'pending', token?: string | null): Promise<PayoutRequest[]> {
    const res = await defaultApiClient.get<{ payouts: PayoutRequest[] }>(
      `/api/v1/admin/payouts?status=${encodeURIComponent(status)}`,
      authOpts(token)
    );
    return res.payouts ?? [];
  },

  async reviewAdminPayout(
    id: string,
    action: 'approve' | 'reject' | 'mark_paid',
    note?: string,
    token?: string | null
  ): Promise<PayoutRequest> {
    const res = await defaultApiClient.post<{ payout: PayoutRequest }>(
      `/api/v1/admin/payouts/${encodeURIComponent(id)}/review`,
      { action, note },
      authOpts(token)
    );
    return res.payout;
  },

  async getAdminEconomySummary(token?: string | null): Promise<{
    totals: Record<string, number>;
    pendingEscrow: { pending_coins: number; pending_count: number };
    pendingPayouts: { pending_coins: number; pending_count: number };
  }> {
    return defaultApiClient.get('/api/v1/admin/economy/summary', authOpts(token));
  },

  async releaseAdminEscrow(token?: string | null): Promise<{ releasedCount?: number; releasedCoins?: number }> {
    return defaultApiClient.post('/api/v1/admin/economy/escrow/release', {}, authOpts(token));
  },

  async listAdminKyc(status = 'pending', token?: string | null): Promise<Array<{
    userId: string;
    legalName?: string;
    country?: string;
    status: string;
  }>> {
    const res = await defaultApiClient.get<{ profiles: Array<Record<string, unknown>> }>(
      `/api/v1/admin/economy/kyc?status=${encodeURIComponent(status)}`,
      authOpts(token)
    );
    return (res.profiles ?? []).map((p) => ({
      userId: String(p.userId ?? p.user_id ?? ''),
      legalName: typeof p.legalName === 'string' ? p.legalName : typeof p.legal_name === 'string' ? p.legal_name : undefined,
      country: typeof p.country === 'string' ? p.country : undefined,
      status: String(p.status ?? 'pending')
    }));
  },

  async reviewAdminKyc(
    userId: string,
    action: 'verify' | 'reject',
    note?: string,
    token?: string | null
  ): Promise<void> {
    await defaultApiClient.post(
      `/api/v1/admin/economy/kyc/${encodeURIComponent(userId)}/review`,
      { action, note },
      authOpts(token)
    );
  },

  async getPlusPlan(): Promise<{
    plan: {
      id: string;
      monthlyCoinsGrant: number;
      priceThbSatang: number;
      priceUsdCents: number;
      allThemesFree: boolean;
    };
    providers: { stripe: boolean; promptpay: boolean; sandbox: boolean };
  }> {
    return defaultApiClient.get('/api/v1/payments/plus/plan');
  },

  async createPlusCheckout(
    payload: { provider: 'stripe' | 'promptpay' | 'sandbox'; currency: 'USD' | 'THB' },
    token?: string | null
  ): Promise<TopupOrder> {
    const res = await defaultApiClient.post<{ order: TopupOrder }>('/api/v1/payments/plus/checkout', payload, authOpts(token));
    return res.order;
  },

  async completePlusSandbox(orderId: string, token?: string | null): Promise<{ order: TopupOrder; grantedCoins: number; balance: number }> {
    return defaultApiClient.post(`/api/v1/payments/plus/sandbox/${encodeURIComponent(orderId)}/complete`, {}, authOpts(token));
  },

  async cancelPlus(token?: string | null): Promise<{ membership: { active: boolean } }> {
    return defaultApiClient.post('/api/v1/payments/plus/cancel', {}, authOpts(token));
  }
};
