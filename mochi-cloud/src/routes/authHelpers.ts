// Authentication route helpers: user sanitization and D1 account flag lookups

import { User, UserPublic } from '../types/api';
import { signToken } from '../middleware/auth';
import { resolveJwtSecret } from '../middleware/jwtSecret';
import { buildSessionCookie, resolveSessionCookieDomain } from '../services/sessionCookie';
import {
  maskIpHint,
  normalizeSurface,
  parseDeviceLabel,
  upsertAccountSession,
  type SessionSurface
} from '../services/sessionDb';
import type { MochiEnv } from '../types/env';

export interface UserAccountFlags {
  is_verified?: number;
  is_banned?: number;
  coins?: number;
  avatar_url?: string | null;
}

// Defensively loads verification, suspension, avatar photo, and coin columns from D1 or legacy mocks
export async function fetchUserFlags(db: D1Database, userId: string): Promise<UserAccountFlags | null> {
  try {
    return await db
      .prepare('SELECT is_verified, is_banned, coins, avatar_url FROM users WHERE id = ?')
      .bind(userId)
      .first<UserAccountFlags>();
  } catch {
    try {
      return await db
        .prepare('SELECT is_verified, is_banned, coins FROM users WHERE id = ?')
        .bind(userId)
        .first<UserAccountFlags>();
    } catch {
      return await db
        .prepare('SELECT is_verified FROM users WHERE id = ?')
        .bind(userId)
        .first<UserAccountFlags>();
    }
  }
}

// Strips sensitive password fields and attaches verification, coin, avatar, and ban metadata
export function sanitizeUser(user: User, isVerified = true, flags?: UserAccountFlags | null): UserPublic {
  const result: UserPublic = {
    id: user.id,
    numericId: user.numericId,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: flags?.avatar_url !== undefined ? flags.avatar_url : (user.avatarUrl ?? null),
    role: user.role,
    isVerified,
    birthday: user.birthday,
    gender: user.gender
  };
  const resolvedCoins = typeof flags?.coins === 'number' ? flags.coins : user.coins;
  if (typeof resolvedCoins === 'number') {
    result.coins = resolvedCoins;
  }
  if (typeof flags?.is_banned === 'number') {
    result.isBanned = flags.is_banned === 1;
  } else if (typeof user.isBanned === 'boolean') {
    result.isBanned = user.isBanned;
  }
  return result;
}

export interface IssueSessionInput {
  userAgent?: string;
  deviceLabel?: string;
  surface?: SessionSurface | string;
  ip?: string;
  originOrHost?: string;
}

/**
 * Signs a 7-day session token, records the device session, and builds the
 * HttpOnly session cookie shared across the tonnam.online surfaces.
 */
export async function issueSessionForUser(
  env: MochiEnv,
  user: Pick<User, 'id' | 'numericId' | 'username' | 'email' | 'role'>,
  input: IssueSessionInput = {}
): Promise<{ token: string; sessionId: string; setCookie: string }> {
  const sessionId = `ses_${crypto.randomUUID().slice(0, 20)}`;
  const surface = normalizeSurface(input.surface);
  const deviceLabel = parseDeviceLabel(input.userAgent, input.deviceLabel);
  const ipHint = maskIpHint(input.ip);
  if (env.DB) {
    await upsertAccountSession(env.DB, {
      id: sessionId,
      userId: user.id,
      deviceLabel,
      surface,
      ipHint
    }).catch(() => null);
  }
  const token = await signToken(
    {
      id: user.id,
      numericId: user.numericId,
      username: user.username,
      email: user.email,
      role: user.role,
      sid: sessionId
    },
    resolveJwtSecret(env),
    7 * 24 * 3600
  );
  const domain = resolveSessionCookieDomain(input.originOrHost);
  const setCookie = buildSessionCookie(token, { domain });
  return { token, sessionId, setCookie };
}
