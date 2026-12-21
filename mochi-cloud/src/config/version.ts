// Single source of truth for Mochi Cloud API and advertised platform versions.
export const CLOUD_PLATFORM_VERSION = '26.2.23';
export const CLOUD_PLATFORM_SEMVER = '0.2.24';

export const CLOUD_APP_VERSIONS = {
  studio: '26.1.18-creator',
  web: '26.2.23',
  mobile: '26.2.6-mobile',
  engine: '26.2.22-engine',
  cloud: '26.2.14-cloud',
  semver: '0.2.24'
} as const;
