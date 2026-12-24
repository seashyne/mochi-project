// Lightweight fire-and-forget telemetry client for real-time Player sessions.
// Reports FPS samples, session durations, and script errors to /api/v1/telemetry
// so Studio Creator Analytics reflects live player data.

import { defaultApiClient } from './client';

export type TelemetryEventKind = 'fps' | 'session_end' | 'crash';

export interface GameTelemetrySummary {
  ok?: boolean;
  gameId?: string;
  totalEvents: number;
  fpsAverage: number;
  crashes: number;
  sessions: number;
  avgSessionSeconds: number;
}

export interface SessionTelemetryTracker {
  recordFps: (fps: number) => void;
  recordCrash: (message: string) => void;
  flushSessionEnd: () => void;
}

const FPS_WARMUP_MS = 8_000;
const FPS_INTERVAL_MS = 45_000;
const MIN_SESSION_SEC = 2;

export function sendTelemetryEvent(
  gameId: string,
  kind: TelemetryEventKind,
  payload: Record<string, unknown>,
  userId?: string | null,
  preferBeacon = false
): void {
  if (!gameId) return;
  const body = JSON.stringify({ gameId, userId: userId ?? null, kind, payload });
  const baseUrl = defaultApiClient.getBaseUrl();
  const url = `${baseUrl}/api/v1/telemetry`;

  if (preferBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) return;
    } catch {
      // Fall through to keepalive fetch
    }
  }

  if (typeof fetch === 'function') {
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: preferBeacon
    }).catch(() => {});
  }
}

export function fetchGameTelemetrySummary(gameId: string): Promise<GameTelemetrySummary> {
  return defaultApiClient.get<GameTelemetrySummary>(
    `/api/v1/telemetry/${encodeURIComponent(gameId)}/summary`
  );
}

export function createSessionTelemetryTracker(
  gameId: string | undefined | null,
  userId?: string | null
): SessionTelemetryTracker {
  const startedAt = Date.now();
  let lastFpsSentAt = 0;
  let fpsSum = 0;
  let fpsCount = 0;
  let crashCount = 0;
  let ended = false;

  return {
    recordFps(fps: number) {
      if (!gameId || !Number.isFinite(fps) || fps <= 0) return;
      fpsSum += fps;
      fpsCount += 1;
      const now = Date.now();
      const elapsed = now - startedAt;
      if (elapsed < FPS_WARMUP_MS) return;
      if (lastFpsSentAt !== 0 && now - lastFpsSentAt < FPS_INTERVAL_MS) return;
      const avg = Math.round(fpsSum / Math.max(1, fpsCount));
      lastFpsSentAt = now;
      fpsSum = 0;
      fpsCount = 0;
      sendTelemetryEvent(gameId, 'fps', { fps: avg }, userId);
    },

    recordCrash(message: string) {
      if (!gameId || crashCount >= 5) return;
      crashCount += 1;
      sendTelemetryEvent(gameId, 'crash', { message: String(message).slice(0, 240) }, userId);
    },

    flushSessionEnd() {
      if (!gameId || ended) return;
      ended = true;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      if (seconds < MIN_SESSION_SEC) return;
      sendTelemetryEvent(gameId, 'session_end', { seconds }, userId, true);
    }
  };
}
