// Unit tests for release manifest generation (R2 latest.json) and Android LMKD WebView patching.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildReleaseManifest, classifyArtifact } from '../../scripts/gen-release-manifest.mjs';
import { patchKotlinActivitySource } from '../../scripts/patch-android-recovery.mjs';

describe('Native Release Manifest & Android LMKD Recovery Tools', () => {
  it('classifies Windows, Linux, and Android bundles for Player and Studio', () => {
    expect(classifyArtifact('MochiPlayer_26.1.0-setup.exe')).toEqual({ os: 'windows', app: 'player', priority: 2 });
    expect(classifyArtifact('MochiStudio_26.0.0.msi')).toEqual({ os: 'windows', app: 'studio', priority: 1 });
    expect(classifyArtifact('Mochi_Player_26.1.0.AppImage')).toEqual({ os: 'linux', app: 'player', priority: 3 });
    expect(classifyArtifact('Mochi Player_26.1.0_amd64.deb')).toEqual({ os: 'linux', app: 'player', priority: 2 });
    expect(classifyArtifact('mochi-player-universal.apk')).toEqual({ os: 'android', app: 'player', priority: 2 });
    expect(classifyArtifact('SHA256SUMS.txt')).toBeNull();
  });

  it('builds R2 latest.json with real SHA-256 digests and priority selection', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mochi-rel-'));
    try {
      fs.writeFileSync(path.join(tmp, 'Mochi Player_26.1.0_amd64.deb'), 'deb-bytes');
      fs.writeFileSync(path.join(tmp, 'Mochi Player_26.1.0.AppImage'), 'appimage-bytes');
      fs.writeFileSync(path.join(tmp, 'Mochi Studio_26.0.0_amd64.deb'), 'studio-deb-bytes');
      fs.writeFileSync(path.join(tmp, 'MochiPlayer-setup.exe'), 'win-exe-bytes');
      fs.writeFileSync(path.join(tmp, 'mochi-player.apk'), 'apk-bytes');

      const { manifest, checksumsText } = buildReleaseManifest({
        dir: tmp,
        playerVersion: '26.1.0',
        studioVersion: '26.0.0-creator'
      });

      expect(manifest.playerVersion).toBe('26.1.0');
      expect(manifest.studioVersion).toBe('26.0.0-creator');
      expect(manifest.artifacts.linux.playerUrl).toContain('Mochi%20Player_26.1.0.AppImage');
      expect(manifest.artifacts.linux.studioUrl).toContain('Mochi%20Studio_26.0.0_amd64.deb');
      expect(manifest.artifacts.linux.playerSha256).toHaveLength(64);
      expect(manifest.artifacts.windows.playerUrl).toContain('MochiPlayer-setup.exe');
      expect(manifest.artifacts.android.playerUrl).toContain('mochi-player.apk');
      expect(checksumsText).toContain('MochiPlayer-setup.exe');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('idempotently injects WebViewClient.onRenderProcessGone and preserves base interception in MainActivity.kt', () => {
    const sampleKt = `package com.mochi.game\n\nclass MainActivity : TauriActivity() {\n}\n`;
    const first = patchKotlinActivitySource(sampleKt);
    expect(first.changed).toBe(true);
    expect(first.source).toContain('override fun onRenderProcessGone');
    expect(first.source).toContain('baseClient.shouldInterceptRequest(view, request)');

    const second = patchKotlinActivitySource(first.source);
    expect(second.changed).toBe(false);
    expect(second.source).toBe(first.source);
  });
});
