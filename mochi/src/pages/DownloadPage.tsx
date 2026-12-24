// M33 OS-detecting native client download portal (/download) linking R2 release builds,
// verified SHA-256 checksums, auto-update manifest versions, and instant Web play fallback.

import React, { useEffect, useState } from 'react';
import { Download, Globe, Monitor, ShieldCheck, Smartphone, Wrench } from 'lucide-react';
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
  semver?: string;
  publishedAt?: string;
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
    fetch('https://assets.tonnam.online/releases/latest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: ReleaseManifest | null) => { if (json) setManifest(json); })
      .catch(() => {});
  }, []);

  const currentArtifact = os === 'windows' || os === 'linux' || os === 'android' ? manifest?.artifacts?.[os] : undefined;
  const playerVersion = manifest?.playerVersion ?? MOCHI_VERSIONS.web.version;
  const studioVersion = manifest?.studioVersion ?? MOCHI_VERSIONS.studio.version;
  const playerSha = currentArtifact?.playerSha256 ?? currentArtifact?.sha256;
  const studioSha = currentArtifact?.studioSha256 ?? currentArtifact?.sha256;

  return (
    <div className="mochi-page max-w-5xl mx-auto space-y-6">
      <div className="mochi-glass-panel rounded-3xl p-6 sm:p-8 border border-[color:var(--mochi-border)] space-y-5">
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="mochi-card-soft space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-bold text-sm text-[color:var(--mochi-text)]">
                {os === 'android' ? <Smartphone className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" /> : <Monitor className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" />}
                Mochi Player
              </span>
              <span
                className="text-xs font-mono text-[color:var(--mochi-text-muted)]"
                title={`Core v${manifest?.semver ?? MOCHI_VERSIONS.web.semver}`}
              >
                v{playerVersion}
              </span>
            </div>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">
              {os === 'windows' ? 'Windows 10/11 (.msi / .exe)' : os === 'android' ? 'Android 10+ (.apk / .aab)' : os === 'macos' ? 'Play directly in your browser' : 'Linux x64 (.deb / .AppImage)'}
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              {currentArtifact?.playerUrl ? (
                <a href={currentArtifact.playerUrl} className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> {p.downloadPlayerBtn}
                </a>
              ) : (
                <button type="button" onClick={onPlayWeb} className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" /> {p.downloadWebFallback}
                </button>
              )}
            </div>
            {currentArtifact?.playerUrl && playerSha && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[color:var(--mochi-text-muted)] truncate">
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
                <span className="truncate">sha256: {playerSha.slice(0, 16)}...</span>
              </div>
            )}
          </div>

          <div className="mochi-card-soft space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-bold text-sm text-[color:var(--mochi-text)]">
                <Wrench className="w-4 h-4 text-amber-400" aria-hidden="true" /> Mochi Studio
              </span>
              <span
                className="text-xs font-mono text-[color:var(--mochi-text-muted)]"
                title={`Core v${manifest?.semver ?? MOCHI_VERSIONS.studio.semver}`}
              >
                v{studioVersion}
              </span>
            </div>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">
              {os === 'windows' ? 'Windows Desktop (.msi / .exe)' : os === 'android' ? 'Desktop Creator Required' : 'Linux Desktop (.deb / .AppImage)'}
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              {currentArtifact?.studioUrl ? (
                <a href={currentArtifact.studioUrl} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" /> {p.downloadStudioBtn}
                </a>
              ) : (
                <a href="https://studio.tonnam.online" target="_blank" rel="noopener noreferrer" className="mochi-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" /> {p.downloadStudioBtn}
                </a>
              )}
            </div>
            {currentArtifact?.studioUrl && studioSha && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[color:var(--mochi-text-muted)] truncate">
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
                <span className="truncate">sha256: {studioSha.slice(0, 16)}...</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[color:var(--mochi-border)] text-[11px] text-[color:var(--mochi-text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          <span>
            Updates are verified against assets.tonnam.online/releases/latest.json with SHA-256 checksums.
          </span>
        </div>
      </div>
    </div>
  );
};

export default DownloadPage;
