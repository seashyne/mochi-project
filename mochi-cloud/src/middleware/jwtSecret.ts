// Resolves the HMAC signing secret for session and teleport tokens.
// Production fails closed when no secret is configured instead of silently
// signing with the public development fallback.

import type { MochiEnv } from '../types/env';

export const DEV_JWT_FALLBACK_SECRET = 'mochi-dev-secret-key-change-in-production';

export function resolveJwtSecret(env: Pick<MochiEnv, 'JWT_SECRET' | 'ENVIRONMENT'> | undefined): string {
  const configured = typeof env?.JWT_SECRET === 'string' ? env.JWT_SECRET.trim() : '';
  if (configured) return configured;
  if (env?.ENVIRONMENT === 'production') {
    throw new Error('JWT_SECRET is not configured for production');
  }
  return DEV_JWT_FALLBACK_SECRET;
}
