// Single source of truth for Mochi Cloud API and advertised platform versions.
export const CLOUD_PLATFORM_VERSION = '26.2.6';
export const CLOUD_PLATFORM_SEMVER = '0.2.6';

export const CLOUD_APP_VERSIONS = {
  studio: '26.1.2-creator',
  web: '26.2.6',
  mobile: '26.2.2-mobile',
  engine: '26.2.6-engine',
  cloud: '26.2.6-cloud',
  semver: '0.2.6'
} as const;
