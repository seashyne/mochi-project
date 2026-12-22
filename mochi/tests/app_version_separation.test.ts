// Multi-App Version Separation and Lifecycle Independence Test Suite
// Verifies explicit semver boundaries across Mochi Web, Studio, Engine, Mobile, and Cloud API

import { describe, it, expect } from 'vitest';
import {
  MOCHI_VERSIONS,
  getAppVersionInfo,
  getActiveAppVersion,
  formatVersionBadge
} from '../src/config/version';

describe('App Version Separation: Independent Release Cycles', () => {
  it('defines distinct, isolated app IDs and semantic version numbers', () => {
    expect(MOCHI_VERSIONS.web.appId).toBe('mochi-web');
    expect(MOCHI_VERSIONS.studio.appId).toBe('mochi-studio');
    expect(MOCHI_VERSIONS.engine.appId).toBe('mochi-engine');
    expect(MOCHI_VERSIONS.cloud.appId).toBe('mochi-cloud');
    expect(MOCHI_VERSIONS.mobile.appId).toBe('mochi-mobile');

    // Invariant: Studio and Web versions must not be conflated as a single generic version
    expect(MOCHI_VERSIONS.studio.version).not.toBe(MOCHI_VERSIONS.web.version);
    expect(MOCHI_VERSIONS.studio.appId).not.toBe(MOCHI_VERSIONS.web.appId);
  });

  it('provides comprehensive Option-B CalVer + standard SemVer information via getAppVersionInfo', () => {
    const studioInfo = getAppVersionInfo('studio');
    expect(studioInfo.name).toBe('Mochi Studio');
    expect(studioInfo.version).toBe('26.1.30-creator');
    expect(studioInfo.semver).toBe('0.2.41');
    expect(studioInfo.channel).toBe('beta');

    const webInfo = getAppVersionInfo('web');
    expect(webInfo.name).toBe('Mochi Web Portal');
    expect(webInfo.version).toBe('26.2.33');
    expect(webInfo.semver).toBe('0.2.39');
    expect(webInfo.channel).toBe('stable');

    const engineInfo = getAppVersionInfo('engine');
    expect(engineInfo.name).toBe('Mochi 3D Engine');
    expect(engineInfo.version).toBe('26.2.33-engine');

    const mobileInfo = getAppVersionInfo('mobile');
    expect(mobileInfo.name).toBe('Mochi Native App');
    expect(mobileInfo.version).toBe('26.2.6-mobile');

    const semvers = {
      web: '0.2.39', studio: '0.2.41', engine: '0.2.39', cloud: '0.2.16', mobile: '0.2.13'
    };
    (Object.keys(MOCHI_VERSIONS) as Array<keyof typeof MOCHI_VERSIONS>).forEach((target) => {
      const entry = MOCHI_VERSIONS[target];
      expect(entry.version.startsWith('26.')).toBe(true);
      expect(entry.semver).toBe(semvers[target]);
    });
  });

  it('resolves active application version based on environment and explicit flags', () => {
    expect(getActiveAppVersion(true).appId).toBe('mochi-studio');
    expect(getActiveAppVersion(false).appId).toBe('mochi-web');
  });

  it('formats standardized user-facing version badges', () => {
    expect(formatVersionBadge(MOCHI_VERSIONS.studio)).toBe('Mochi Studio v26.1.30-creator (0.2.41)');
    expect(formatVersionBadge(MOCHI_VERSIONS.web)).toBe('Mochi Web Portal v26.2.33 (0.2.39)');
    expect(formatVersionBadge(MOCHI_VERSIONS.engine)).toBe('Mochi 3D Engine v26.2.33-engine (0.2.39)');
  });
});
