// M36 consecutive out-of-envelope movement audit & Trust Queue telemetry emitter.
// Consumes verdicts from validateMovement() (CPU-bound parity lives in mochi-kernel)
// and flags sustained teleport/speed abuse once per session without spamming D1.

import type { MovementRejection, MovementResult } from './roomMovement';

export interface MovementAuditConfig {
  streakThreshold: number;
  windowMs: number;
}

export const DEFAULT_MOVEMENT_AUDIT_CONFIG: MovementAuditConfig = {
  streakThreshold: 5,
  windowMs: 10_000
};

export interface PlayerAuditEntry {
  streak: number;
  totalViolations: number;
  windowStartedAt: number;
  lastViolationAt: number;
  lastReason: MovementRejection | null;
  flagged: boolean;
}

export interface MovementAuditAlert {
  playerId: string;
  username: string;
  streak: number;
  totalViolations: number;
  reason: MovementRejection;
  reportedAt: string;
}

export class MovementAuditGuard {
  private readonly entries = new Map<string, PlayerAuditEntry>();

  constructor(private readonly config: MovementAuditConfig = DEFAULT_MOVEMENT_AUDIT_CONFIG) {}

  record(
    playerId: string,
    username: string,
    verdict: MovementResult,
    nowMs = Date.now()
  ): MovementAuditAlert | null {
    let entry = this.entries.get(playerId);
    if (!entry) {
      entry = {
        streak: 0,
        totalViolations: 0,
        windowStartedAt: 0,
        lastViolationAt: 0,
        lastReason: null,
        flagged: false
      };
      this.entries.set(playerId, entry);
    }

    if (verdict.accepted) {
      entry.streak = 0;
      return null;
    }

    const reason = verdict.reason ?? 'speed';
    if (entry.streak === 0 || nowMs - entry.windowStartedAt > this.config.windowMs) {
      entry.windowStartedAt = nowMs;
      entry.streak = 1;
    } else {
      entry.streak += 1;
    }
    entry.totalViolations += 1;
    entry.lastViolationAt = nowMs;
    entry.lastReason = reason;

    if (entry.streak >= this.config.streakThreshold && !entry.flagged) {
      entry.flagged = true;
      return {
        playerId,
        username,
        streak: entry.streak,
        totalViolations: entry.totalViolations,
        reason,
        reportedAt: new Date(nowMs).toISOString()
      };
    }

    return null;
  }

  getPlayerStats(playerId: string): PlayerAuditEntry | null {
    return this.entries.get(playerId) ?? null;
  }

  summary(): { totalViolations: number; flaggedPlayers: number } {
    let totalViolations = 0;
    let flaggedPlayers = 0;
    for (const entry of this.entries.values()) {
      totalViolations += entry.totalViolations;
      if (entry.flagged) flaggedPlayers += 1;
    }
    return { totalViolations, flaggedPlayers };
  }

  release(playerId: string): void {
    this.entries.delete(playerId);
  }
}

export async function persistMovementAnomaly(
  db: D1Database | undefined,
  alert: MovementAuditAlert,
  meta: { gameId: string | null; roomId: string | null }
): Promise<void> {
  if (!db) return;
  try {
    const id = `rep_guard_${crypto.randomUUID()}`;
    const desc = `Automated movement audit: ${alert.streak} consecutive ${alert.reason} violations (${alert.totalViolations} total)`;
    await db
      .prepare(
        `INSERT INTO player_reports
           (id, reporter_id, reporter_username, target_type, target_user_id, target_username,
            game_id, room_id, category, description, status, created_at)
         VALUES (?, ?, ?, 'player', ?, ?, ?, ?, 'cheating', ?, 'open', ?)`
      )
      .bind(
        id,
        'system_anti_cheat',
        'Mochi Guard',
        alert.playerId,
        alert.username,
        meta.gameId,
        meta.roomId,
        desc,
        alert.reportedAt
      )
      .run();
  } catch {
    // Telemetry failure must never disrupt live room sessions.
  }
}

export function scheduleMovementAnomalyReport(
  state: DurableObjectState | undefined,
  db: D1Database | undefined,
  alert: MovementAuditAlert,
  gameId: string | null
): void {
  const roomId = typeof state?.id?.toString === 'function' ? state.id.toString() : null;
  const task = persistMovementAnomaly(db, alert, { gameId, roomId });
  try {
    state?.waitUntil?.(task);
  } catch {
    void task;
  }
}
