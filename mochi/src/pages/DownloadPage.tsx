// M33 OS-detecting native client download portal (/download) linking R2 release builds & instant Web play.

import React, { useEffect, useState } from 'react';
import { Download, Globe, Monitor, Smartphone, Wrench } from 'lucide-react';
import { MOCHI_VERSIONS } from '../config/version';
import { useI18n } from '../i18n/context';

export type DetectedOs = 'windows' | 'linux' | 'android' | 'macos';

export interface DownloadPageProps {
  onPlayWeb?: () => void;
}

export function detectClientOs(userAgent?: string): DetectedOs {
  const ua = (userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

interface ReleaseManifest {
  playerVersion?: string;
  studioVersion?: string;
  artifacts?: Partial<Record<'windows' | 'linux' | 'android', {
    playerUrl?: string;
    studioUrl?: string;
    sha256?: string;
    playerSha256?: string;
    studioSha256?: string;
  }>>;
}

export const DownloadPage: React.FC<DownloadPageProps> = ({ onPlayWeb }) => {
  const { t } = useI18n();
  const p = t.pages;
  const [os, setOs] = useState<DetectedOs>(() => detectClientOs());
  const [manifest, setManifest] = useState<ReleaseManifest | null>(null);

  useEffect(() => {
    fetch('https://assets-game.lenout.com/releases/latest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: ReleaseManifest | null) => { if (json) setManifest(json); })
      .catch(() => {});
  }, []);

  const currentArtifact = os === 'windows' || os === 'linux' || os === 'android' ? manifest?.artifacts?.[os] : undefined;
  const playerSha = currentArtifact?.playerSha256 ?? currentArtifact?.sha256;
  const studioSha = currentArtifact?.studioSha256 ?? currentArtifact?.sha256;

  return (
    <div className="mochi-page max-w-5xl mx-auto space-y-6">
      <div className="mochi-glass-panel rounded-3xl p-6 sm:p-8 border border-[color:var(--mochi-border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[color:var(--mochi-text)]">{p.downloadTitle}</h1>
            <p className="text-sm text-[color:var(--mochi-text-sub)]">{p.downloadSubtitle}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {(['windows', 'linux', 'android'] as const).map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => setOs(target)}
                data-active={os === target}
                className="mochi-tab capitalize text-xs"
              >
                {target}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="mochi-card-soft space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-bold text-sm text-[color:var(--mochi-text)]">
                {os === 'android' ? <Smartphone className="w-4 h-4 text-[#00a2ff]" /> : <Monitor className="w-4 h-4 text-[#00a2ff]" />}
                Mochi Player
              </span>
              <span className="font-mono text-xs text-[color:var(--mochi-text-muted)]">
                v{MOCHI_VERSIONS.web.version} ({MOCHI_VERSIONS.web.semver})
              </span>
            </div>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">
              {os === 'windows' ? 'Windows 10/11 (.msi / .exe)' : os === 'android' ? 'Android 10+ (.apk / .aab)' : os === 'macos' ? 'Play directly via WebGL2' : 'Linux x64 (.AppImage / .deb)'}
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              {currentArtifact?.playerUrl ? (
                <a href={currentArtifact.playerUrl} className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Download className="w-3.5 h-3.5" /> {p.downloadPlayerBtn}
                </a>
              ) : (
                <button type="button" onClick={onPlayWeb} className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Globe className="w-3.5 h-3.5" /> {p.downloadWebFallback}
                </button>
              )}
              {playerSha && (
                <span className="font-mono text-[10px] text-[color:var(--mochi-text-muted)]" title={playerSha}>
                  SHA256: {playerSha.slice(0, 12)}...
                </span>
              )}
            </div>
          </div>

          <div className="mochi-card-soft space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-bold text-sm text-[color:var(--mochi-text)]">
                <Wrench className="w-4 h-4 text-amber-400" /> Mochi Studio
              </span>
              <span className="font-mono text-xs text-[color:var(--mochi-text-muted)]">
                v{MOCHI_VERSIONS.studio.version} ({MOCHI_VERSIONS.studio.semver})
              </span>
            </div>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">
              {os === 'windows' ? 'Windows Desktop (.msi / .exe)' : os === 'android' ? 'Desktop Creator Required' : 'Linux Desktop (.AppImage / .deb)'}
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              {currentArtifact?.studioUrl ? (
                <a href={currentArtifact.studioUrl} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Download className="w-3.5 h-3.5" /> {p.downloadStudioBtn}
                </a>
              ) : (
                <a href="https://studio-game.lenout.com" target="_blank" rel="noopener noreferrer" className="mochi-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Globe className="w-3.5 h-3.5" /> {p.downloadStudioBtn}
                </a>
              )}
              {studioSha && (
                <span className="font-mono text-[10px] text-[color:var(--mochi-text-muted)]" title={studioSha}>
                  SHA256: {studioSha.slice(0, 12)}...
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DownloadPage;
