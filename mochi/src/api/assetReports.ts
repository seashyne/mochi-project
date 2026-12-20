// Player-facing report client for wearable assets (shop items).
// The server stores reports in the moderation queue rendered by AdminPortal.

import { ApiClient, defaultApiClient } from './client';
import { getStoredToken } from './auth';

export type AssetReportWhy = 'inappropriate' | 'stolen_art' | 'spam' | 'bug' | 'other';

export interface SubmitAssetReportPayload {
  assetId: string;
  why: AssetReportWhy;
  description: string;
}

export interface SubmittedAssetReport {
  id: string;
  status: string;
  createdAt: string;
}

export const ASSET_REPORT_WHYS: ReadonlyArray<AssetReportWhy> = [
  'inappropriate',
  'stolen_art',
  'spam',
  'bug',
  'other'
];

export const ASSET_REPORT_MIN_DESCRIPTION = 5;
export const ASSET_REPORT_MAX_DESCRIPTION = 1000;

export class AssetReportApi {
  constructor(private client: ApiClient = defaultApiClient) {}

  private authHeaders(): Record<string, string> {
    if (this.client.getToken()) return {};
    const stored = getStoredToken();
    return stored ? { Authorization: `Bearer ${stored}` } : {};
  }

  public async submit(payload: SubmitAssetReportPayload): Promise<SubmittedAssetReport> {
    const record = (await this.client.post<{
      success?: boolean;
      report?: Partial<SubmittedAssetReport>;
    }>('/api/v1/avatar-assets/reports', payload, { headers: this.authHeaders() })) ?? {};
    const report = record.report ?? {};
    return {
      id: String(report.id ?? ''),
      status: String(report.status ?? 'open'),
      createdAt: String(report.createdAt ?? '')
    };
  }
}

export const assetReportApi = new AssetReportApi();
