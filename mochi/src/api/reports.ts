// Frontend client for submitting & reviewing safety/bug reports

import { defaultApiClient } from './client';

export type ReportTargetType = 'player' | 'world';
export type ReportCategory = 'cheating' | 'harassment' | 'inappropriate' | 'bug' | 'other';

export interface SubmittedReport {
  id: string;
  targetType: ReportTargetType;
  targetUserId: string | null;
  targetUsername: string | null;
  gameId: string | null;
  roomId: string | null;
  category: ReportCategory;
  description: string;
  status: string;
  createdAt: string;
}

export interface SubmitReportPayload {
  targetType: ReportTargetType;
  targetUserId?: string;
  targetUsername?: string;
  gameId?: string;
  roomId?: string;
  category: ReportCategory;
  description: string;
}

export const reportsApi = {
  async submitReport(payload: SubmitReportPayload): Promise<SubmittedReport> {
    const res = await defaultApiClient.post<{ success: boolean; report: SubmittedReport }>(
      '/api/v1/reports',
      payload
    );
    return res.report;
  },

  async listMyReports(): Promise<SubmittedReport[]> {
    const res = await defaultApiClient.get<{ success: boolean; reports: SubmittedReport[] }>('/api/v1/reports/mine');
    return res.reports ?? [];
  }
};
