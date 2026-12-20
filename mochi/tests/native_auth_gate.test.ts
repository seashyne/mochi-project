// APK startup contract: branded splash for 2s, then one sign-in prompt.

import { describe, expect, it } from 'vitest';
import config from '../capacitor.config';
import { shouldOpenNativeLogin } from '../src/hooks/usePortalAuthModal';

describe('native startup gate', () => {
  it('opens sign-in only on native, initialized, anonymous sessions', () => {
    expect(shouldOpenNativeLogin(true, false, true)).toBe(true);
    expect(shouldOpenNativeLogin(false, false, true)).toBe(false);
    expect(shouldOpenNativeLogin(true, true, true)).toBe(false);
    expect(shouldOpenNativeLogin(true, false, false)).toBe(false);
  });

  it('keeps the splash at two seconds with the Mochi dark background', () => {
    const plugins = config.plugins as Record<string, Record<string, unknown>>;
    expect(plugins.SplashScreen.launchShowDuration).toBe(2000);
    expect(plugins.SplashScreen.launchAutoHide).toBe(true);
    expect(plugins.SplashScreen.backgroundColor).toBe('#090b10');
    expect(plugins.SplashScreen.androidSplashResourceName).toBe('splash');
  });
});
