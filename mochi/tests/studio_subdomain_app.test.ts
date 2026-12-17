// Studio Subdomain App Architecture & Multi-Tenant Routing Test Suite
// Verifies studio.tonnam.online detection (legacy lenout studio hosts stay recognised), root Hub routing, and cross-subdomain auth

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  isStudioSubdomain,
  isStudioPathname,
  parseStudioRoute,
  resolveStudioExternalUrl,
  resolveWebPortalUrl
} from '../src/routes/studioRouting';
import {
  saveStoredToken,
  clearStoredToken,
  getStoredToken,
  TOKEN_STORAGE_KEY
} from '../src/api/auth';

class MockStorage implements Storage {
  private store: Record<string, string> = {};
  get length(): number { return Object.keys(this.store).length; }
  getItem(k: string): string | null { return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null; }
  setItem(k: string, v: string): void { this.store[k] = String(v); }
  removeItem(k: string): void { delete this.store[k]; }
  clear(): void { this.store = {}; }
  key(i: number): string | null { return Object.keys(this.store)[i] || null; }
}

describe('Studio Subdomain: Architecture & Host Detection', () => {
  it('correctly identifies studio subdomains vs main portal hosts', () => {
    expect(isStudioSubdomain('studio.tonnam.online')).toBe(true);
    expect(isStudioSubdomain('studio-preview.tonnam.online')).toBe(true);
    expect(isStudioSubdomain('studio-staging.tonnam.online')).toBe(true);
    expect(isStudioSubdomain('studio.localhost')).toBe(true);

    expect(isStudioSubdomain('tonnam.online')).toBe(false);
    expect(isStudioSubdomain('api.tonnam.online')).toBe(false);
    expect(isStudioSubdomain('assets.tonnam.online')).toBe(false);
    expect(isStudioSubdomain('www.tonnam.online')).toBe(false);
    expect(isStudioSubdomain('localhost')).toBe(false);
  });

  it('treats root path as studio on studio subdomain without requiring /studio prefix', () => {
    const hubRoute = parseStudioRoute('/', '', 'studio.tonnam.online');
    expect(hubRoute.isStudio).toBe(true);
    expect(hubRoute.mapId).toBeNull();

    const normalRoot = parseStudioRoute('/', '', 'tonnam.online');
    expect(normalRoot.isStudio).toBe(false);
    expect(normalRoot.mapId).toBeNull();
  });

  it('parses direct UUID path on studio subdomain without /studio prefix', () => {
    const targetUuid = 'c686b8f3-31a5-44cd-b06c-5fc89e53f9d0';
    const directRoute = parseStudioRoute(`/${targetUuid}`, '', 'studio.tonnam.online');
    expect(directRoute.isStudio).toBe(true);
    expect(directRoute.mapId).toBe(targetUuid);

    const prefixedRoute = parseStudioRoute(`/studio/${targetUuid}`, '', 'studio.tonnam.online');
    expect(prefixedRoute.isStudio).toBe(true);
    expect(prefixedRoute.mapId).toBe(targetUuid);
  });

  it('isStudioPathname returns true for any path when on studio subdomain', () => {
    expect(isStudioPathname('/', 'studio.tonnam.online')).toBe(true);
    expect(isStudioPathname('/c686b8f3-31a5-44cd-b06c-5fc89e53f9d0', 'studio.tonnam.online')).toBe(true);
    expect(isStudioPathname('/', 'tonnam.online')).toBe(false);
  });
});

describe('Studio Subdomain: Cross-Site Link Resolution', () => {
  let mockWindow: { location: { hostname: string; protocol: string } };

  beforeEach(() => {
    mockWindow = {
      location: { hostname: 'tonnam.online', protocol: 'https:' }
    };
    (globalThis as unknown as { window?: unknown }).window = mockWindow;
  });

  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('resolves external studio subdomain URLs when on tonnam.online', () => {
    mockWindow.location.hostname = 'tonnam.online';
    expect(resolveStudioExternalUrl()).toBe('https://studio.tonnam.online');
    expect(resolveStudioExternalUrl(null)).toBe('https://studio.tonnam.online');
    expect(resolveStudioExternalUrl('c686b8f3-31a5-44cd-b06c-5fc89e53f9d0')).toBe(
      'https://studio.tonnam.online/c686b8f3-31a5-44cd-b06c-5fc89e53f9d0'
    );
  });

  it('resolves main web portal URL from studio subdomain', () => {
    mockWindow.location.hostname = 'studio.tonnam.online';
    expect(resolveWebPortalUrl()).toBe('https://tonnam.online');
  });

  it('still recognises the legacy lenout.com studio hosts', () => {
    expect(isStudioSubdomain('studio-game.lenout.com')).toBe(true);
    expect(isStudioSubdomain('studio.lenout.com')).toBe(true);
  });
});

describe('Studio Subdomain: Cross-Subdomain Auth Handoff & Cookie Sync', () => {
  let mockStorage: MockStorage;
  let mockDoc: { cookie: string };

  beforeEach(() => {
    mockStorage = new MockStorage();
    mockDoc = { cookie: '' };
    (globalThis as unknown as { localStorage?: unknown }).localStorage = mockStorage;
    (globalThis as unknown as { document?: unknown }).document = mockDoc;
    (globalThis as unknown as { window?: unknown }).window = {
      location: { hostname: 'studio-game.lenout.com', protocol: 'https:', search: '', pathname: '/', hash: '' }
    };
    clearStoredToken();
  });

  afterEach(() => {
    clearStoredToken();
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    delete (globalThis as unknown as { document?: unknown }).document;
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('reads from cookie when localStorage is empty', () => {
    const testToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test-payload';
    mockDoc.cookie = `mochi_auth_token=${testToken}`;

    expect(mockStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    const retrieved = getStoredToken();
    expect(retrieved).toBe(testToken);
    expect(mockStorage.getItem(TOKEN_STORAGE_KEY)).toBe(testToken);
  });

  it('clears token cleanly from in-memory, localStorage, and cookie', () => {
    saveStoredToken('test-token-to-clear');
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
    expect(mockStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });
});
