// Single source of truth for Mochi Cloud API and advertised platform versions.
export const CLOUD_PLATFORM_VERSION = '26.2.27';
export const CLOUD_PLATFORM_SEMVER = '0.2.29';

export const CLOUD_APP_VERSIONS = {
  studio: '26.1.21-creator',
  web: '26.2.27',
  mobile: '26.2.10-mobile',
  engine: '26.2.27-engine',
  cloud: '26.2.18-cloud',
  semver: '0.2.29'
} as const;
