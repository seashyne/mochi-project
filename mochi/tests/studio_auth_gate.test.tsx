// Studio uses the same AuthModal as the Player portal: an unauthenticated
// visitor is locked behind that shared MOCHI ID surface, and the hub /
// editor never mount until a user session exists.

import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const SRC = readFileSync(
  join(__dirname, '..', 'src', 'apps', 'studio', 'StudioApp.tsx'),
  'utf8'
);

describe('Studio sign-in agreement', () => {
  it('opens the shared AuthModal instead of a custom gate when there is no user', () => {
    expect(SRC).toContain('<AuthModal');
    expect(SRC).not.toContain('StudioAuthGate');
    expect(SRC).toContain('needsSignIn || isAuthOpen');
    expect(SRC).toContain('isInitialized && !user');
  });

  it('does not mount StudioHub or StudioPage while signed out', () => {
    expect(SRC).toContain('needsSignIn ? (');
    expect(SRC).toContain(
      "onRequireAuth={() => { setAuthMode('signin'); setIsAuthOpen(true); }}"
    );
  });

  it('keeps the shared AuthModal props identical to the portal', () => {
    expect(SRC).toContain('onSuccess={handleAuthSuccess}');
    expect(SRC).toContain('initialMode={authMode}');
    expect(SRC).toContain("useAppBootstrap('studio')");
  });

  it('ignores modal close while still signed out, so the workbench stays locked', () => {
    expect(SRC).toMatch(/const handleCloseAuth = \(\) => \{\s*if \(!user && !useAuthStore\.getState\(\)\.user\) return;\s*setIsAuthOpen\(false\);/);
  });

  it('shows the sign-in subtitle on the native window bar while signed out', () => {
    expect(SRC).toContain("needsSignIn ? 'Sign In' : 'Project Workbench'");
  });
});
