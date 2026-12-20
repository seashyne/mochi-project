// Pure helper managing per-user post-signup avatar & language onboarding state.

const PREFIX = 'mochi_avatar_onboarding_done_';

export function hasCompletedAvatarOnboarding(userId?: string | null): boolean {
  if (!userId || typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(`${PREFIX}${userId}`) === '1';
  } catch {
    return true;
  }
}

export function markAvatarOnboardingDone(userId?: string | null): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PREFIX}${userId}`, '1');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function shouldPromptAvatarSetup(
  userId: string | null | undefined,
  authMode: 'signin' | 'signup' | 'verify_otp' | 'forgot' | 'email_code' | 'qr'
): boolean {
  if (!userId) return false;
  if (authMode === 'signup') return !hasCompletedAvatarOnboarding(userId);
  return false;
}
