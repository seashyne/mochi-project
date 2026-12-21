// Single source of truth for Mochi Cloud API and advertised platform versions.
export const CLOUD_PLATFORM_VERSION = '26.2.25';
export const CLOUD_PLATFORM_SEMVER = '0.2.26';

export const CLOUD_APP_VERSIONS = {
  studio: '26.1.19-creator',
  web: '26.2.25',
  mobile: '26.2.6-mobile',
  engine: '26.2.25-engine',
  cloud: '26.2.15-cloud',
  semver: '0.2.26'
} as const;
