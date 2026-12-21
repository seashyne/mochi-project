// Single source of truth for Mochi Cloud API and advertised platform versions.
export const CLOUD_PLATFORM_VERSION = '26.2.20';
export const CLOUD_PLATFORM_SEMVER = '0.2.21';

export const CLOUD_APP_VERSIONS = {
  studio: '26.1.16-creator',
  web: '26.2.20',
  mobile: '26.2.6-mobile',
  engine: '26.2.19-engine',
  cloud: '26.2.14-cloud',
  semver: '0.2.21'
} as const;
