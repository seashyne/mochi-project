// Maps recovery API failures to short, user-facing messages. Raw server
// strings (stack fragments, provider names, DB errors) never reach the UI.

/** Keeps short human-readable server messages, hides stack/provider internals. */
export function safeAuthMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : '';
  if (!raw || raw.length > 120) return fallback;
  if (/error|exception|failed:|d1_|sql|fetch|timeout|undefined|null/i.test(raw)) return fallback;
  return raw;
}

export function friendlyRecoveryError(
  error: unknown,
  copy: { invalidCode: string; retryLater: string; generic: string }
): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 429) return copy.retryLater;
  if (status === 400) return copy.invalidCode;
  return copy.generic;
}
