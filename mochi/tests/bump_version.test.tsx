// Tests for scripts/bump-version.mjs pure transforms and BetaBillingBanner 5-locale rendering.

import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  bumpCloudVersionTs,
  bumpManifestDefaults,
  bumpPackageJson,
  bumpWebVersionTs
} from '../../scripts/bump-version.mjs';
import { BetaBillingBanner } from '../src/components/shop/BetaBillingBanner';
import { bundledCatalog } from '../src/i18n/registry';
import { SUPPORTED_LANGUAGES } from '../src/i18n/types';

describe('scripts/bump-version.mjs transforms', () => {
  it('updates package.json, cloud version.ts, web version.ts, and manifest defaults consistently', () => {
    expect(bumpPackageJson('{\n  "version": "0.2.3"\n}', '0.2.4')).toContain('"version": "0.2.4"');

    const cloudSample = `export const CLOUD_PLATFORM_VERSION = '26.2.3';
export const CLOUD_PLATFORM_SEMVER = '0.2.3';
export const CLOUD_APP_VERSIONS = {
  studio: '26.1.2-creator',
  web: '26.2.3',
  mobile: '26.2.2-mobile',
  engine: '26.2.3-engine',
  cloud: '26.2.3-cloud',
  semver: '0.2.3'
} as const;`;
    const nextCloud = bumpCloudVersionTs(cloudSample, { semver: '0.2.4', web: '26.2.4', studio: null, mobile: null });
    expect(nextCloud).toContain("CLOUD_PLATFORM_VERSION = '26.2.4'");
    expect(nextCloud).toContain("CLOUD_PLATFORM_SEMVER = '0.2.4'");
    expect(nextCloud).toContain("studio: '26.1.2-creator'");

    const webSample = `export const PLATFORM_VERSION = '26.2.3';
export const PLATFORM_SEMVER = '0.2.3';
export const MOCHI_VERSIONS = {
  web: { version: '26.2.3', semver: '0.2.3', buildTag: 'web-26.2.3-0.2.3' },
  studio: { version: '26.1.2-creator', semver: '0.2.3', buildTag: 'studio-26.1.2-0.2.3' },
  engine: { version: '26.2.3-engine', semver: '0.2.3', buildTag: 'engine-wasm-0.2.3' },
  cloud: { version: '26.2.3-cloud', semver: '0.2.3', buildTag: 'cf-worker-0.2.3' },
  mobile: { version: '26.2.2-mobile', semver: '0.2.3', buildTag: 'tauri-cap-26.2.2' }
};`;
    const nextWeb = bumpWebVersionTs(webSample, { semver: '0.2.4', web: '26.2.4', studio: null, mobile: null });
    expect(nextWeb).toContain("web: { version: '26.2.4', semver: '0.2.4', buildTag: 'web-26.2.4-0.2.4' }");
    expect(nextWeb).toContain("studio: { version: '26.1.2-creator', semver: '0.2.4'");

    const manifestSample = "playerVersion = '26.2.2',\nsemver = '0.2.2',\nconst playerVersion = parseArg('--player-version', '26.2.2');\nconst semver = parseArg('--semver', '0.2.2');";
    const nextManifest = bumpManifestDefaults(manifestSample, { semver: '0.2.4', web: '26.2.4', studio: null });
    expect(nextManifest).toContain("playerVersion = '26.2.4'");
    expect(nextManifest).toContain("parseArg('--semver', '0.2.4')");
  });
});

describe('BetaBillingBanner 5-locale copy', () => {
  it('renders honest BETA payment notice across all 5 languages without the BATA typo', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      const html = renderToStaticMarkup(<BetaBillingBanner labels={bundledCatalog(code).wallet} />);
      expect(html).toContain('data-testid="beta-billing-banner"');
      expect(html.toUpperCase()).toContain('BETA');
      expect(html.toUpperCase()).not.toContain('BATA');
    }
  });
});
