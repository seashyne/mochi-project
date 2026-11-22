// Durable Object message handlers for M28 leaderstats replication and WebRTC spatial voice signaling.

import { validateScoreValue } from './scoreGuard';
import type { RoomMessageContext, RoomSession } from './roomMessages';

const MAX_STAT_KEYS = 8;

function sanitizeStats(
  context: RoomMessageContext,
  playerId: string,
  raw: Record<string, unknown>,
  existing?: Record<string, number | string>
): Record<string, number | string> {
  const next: Record<string, number | string> = { ...(existing ?? {}) };
  for (const [rawKey, rawValue] of Object.entries(raw)) {
    const key = String(rawKey).trim().slice(0, 24);
    if (!key) continue;
    if (!(key in next) && Object.keys(next).length >= MAX_STAT_KEYS) continue;

    if (typeof rawValue === 'number') {
      const rateVerdict = context.scoreGuard.check(`${playerId}:${key}`, 'leaderstats', rawValue);
      const shape = validateScoreValue(rateVerdict ? rateVerdict.value : rawValue);
      next[key] = shape.value;
    } else if (typeof rawValue === 'string') {
      next[key] = rawValue.trim().slice(0, 24);
    }
  }
  return next;
}

export function handleLeaderstatsMessage(
  context: RoomMessageContext,
  session: RoomSession,
  rawData: unknown
): void {
  const payload = rawData as { stats?: unknown } | undefined;
  if (!payload || !payload.stats || typeof payload.stats !== 'object' || Array.isArray(payload.stats)) {
    return;
  }
  const presence = context.players.get(session.playerId);
  if (!presence) return;

  const merged = sanitizeStats(
    context,
    session.playerId,
    payload.stats as Record<string, unknown>,
    presence.stats
  );
  presence.stats = merged;
  context.broadcast({
    type: 'leaderstats',
    senderId: session.playerId,
    timestamp: Date.now(),
    data: { playerId: session.playerId, stats: merged }
  });
}

export function handleVoiceSignalMessage(
  context: RoomMessageContext,
  session: RoomSession,
  rawData: unknown
): void {
  const payload = rawData as {
    targetPlayerId?: unknown;
    signalType?: unknown;
    sdp?: unknown;
    candidate?: unknown;
  } | undefined;
  if (!payload || typeof payload.targetPlayerId !== 'string') return;
  const targetId = payload.targetPlayerId;
  if (targetId === session.playerId || !context.players.has(targetId)) return;

  context.sendToPlayer(targetId, {
    type: 'voice_signal',
    senderId: session.playerId,
    timestamp: Date.now(),
    data: {
      fromPlayerId: session.playerId,
      signalType: payload.signalType,
      sdp: payload.sdp,
      candidate: payload.candidate
    }
  });
}

export function handleVoiceStateMessage(
  context: RoomMessageContext,
  session: RoomSession,
  rawData: unknown
): void {
  const payload = rawData as { muted?: unknown; speaking?: unknown; enabled?: unknown } | undefined;
  const presence = context.players.get(session.playerId);
  if (!presence) return;

  presence.voiceMuted = Boolean(payload?.muted);
  presence.voiceActive = payload?.enabled !== false && !presence.voiceMuted;

  context.broadcast({
    type: 'voice_state',
    senderId: session.playerId,
    timestamp: Date.now(),
    data: {
      playerId: session.playerId,
      muted: presence.voiceMuted,
      speaking: Boolean(payload?.speaking) && !presence.voiceMuted,
      enabled: presence.voiceActive
    }
  });
}
