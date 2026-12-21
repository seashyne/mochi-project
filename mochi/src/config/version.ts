// Centralized Mochi Multi-Application Version Registry
// Distinguishes independent release cycles across Web Portal, Studio App, 3D Engine, Mobile, and Cloud API

export interface AppVersionInfo {
  name: string;
  appId: string;
  version: string;
  semver: string;
  buildTag: string;
  channel: 'stable' | 'beta' | 'preview';
  description: string;
}

export const PLATFORM_VERSION = '26.2.23';
export const PLATFORM_SEMVER = '0.2.24';

export const MOCHI_VERSIONS = {
  // Web Portal Application (tonnam.online)
  web: {
    name: 'Mochi Web Portal',
    appId: 'mochi-web',
    version: '26.2.23',
    semver: '0.2.24',
    buildTag: 'web-26.2.23-0.2.24',
    channel: 'stable' as const,
    description: 'Player discovery, game catalog, avatar shop, and social hub'
  },

  // Dedicated Creator Studio Application (studio.tonnam.online)
  studio: {
    name: 'Mochi Studio',
    appId: 'mochi-studio',
    version: '26.1.18-creator',
    semver: '0.2.23',
    buildTag: 'studio-26.1.18-0.2.23',
    channel: 'beta' as const,
    description: 'Full-screen 3D world builder, Lua 5.4 editor, and physics simulator'
  },

  // 3D Runtime & Game Player Engine
  engine: {
    name: 'Mochi 3D Engine',
    appId: 'mochi-engine',
    version: '26.2.22-engine',
    semver: '0.2.23',
    buildTag: 'engine-wasm-0.2.23',
    channel: 'stable' as const,
    description: 'Three.js WebGL & WebAssembly physics simulation engine'
  },

  // Cloudflare Workers Backend Services (api.tonnam.online)
  cloud: {
    name: 'Mochi Cloud API',
    appId: 'mochi-cloud',
    version: '26.2.14-cloud',
    semver: '0.2.14',
    buildTag: 'cf-worker-0.2.14',
    channel: 'stable' as const,
    description: 'Cloudflare Workers, D1 database, and R2 asset storage backend'
  },

  // Native Mobile & Desktop App Clients (Windows / Linux / Android / iOS)
  mobile: {
    name: 'Mochi Native App',
    appId: 'mochi-mobile',
    version: '26.2.6-mobile',
    semver: '0.2.13',
    buildTag: 'tauri-cap-26.2.6',
    channel: 'beta' as const,
    description: 'Cross-platform native & mobile player client container'
  }
} as const;

export type AppTargetKey = keyof typeof MOCHI_VERSIONS;

export function getAppVersionInfo(target: AppTargetKey): AppVersionInfo {
  return MOCHI_VERSIONS[target];
}

export function getActiveAppVersion(isStudio?: boolean): AppVersionInfo {
  if (isStudio !== undefined) {
    return isStudio ? MOCHI_VERSIONS.studio : MOCHI_VERSIONS.web;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.startsWith('studio') || host.includes('studio-game')) {
      return MOCHI_VERSIONS.studio;
    }
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith('/studio')) {
      return MOCHI_VERSIONS.studio;
    }
  }
  return MOCHI_VERSIONS.web;
}

export function formatVersionBadge(info: AppVersionInfo): string {
  return `${info.name} v${info.version} (${info.semver})`;
}
