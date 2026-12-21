// Navigation rail for the full-screen Mochi Studio Publish page:
// live storefront preview card, section navigation, quick player launch, and launch readiness checklist.

import React, { useState } from 'react';
import {
  CheckCircle2, Circle, Copy, ExternalLink, History, Image as ImageIcon, Layers, Rocket
} from 'lucide-react';
import type { StudioObject } from '../../engine/studio/types';
import type { StudioTranslations } from '../../i18n/studioTypes';
import { resolvePlayerExternalUrl } from '../../routes/studioRouting';
import type { PublishManagerTab } from './StudioPublishStatusBar';

export interface StudioPublishSidebarProps {
  t: StudioTranslations;
  tab: PublishManagerTab;
  onTabChange: (tab: PublishManagerTab) => void;
  title: string;
  slug: string;
  coverUrl: string | null;
  gameVersion: string;
  publishVersion: string | null;
  gameId: string | null;
  gameNumericId?: number | null;
  snapshotCount: number;
  releaseCount: number;
  objects: StudioObject[];
}

export const StudioPublishSidebar: React.FC<StudioPublishSidebarProps> = ({
  t, tab, onTabChange, title, slug, coverUrl, gameVersion, publishVersion, gameId, gameNumericId = null,
  snapshotCount, releaseCount, objects
}) => {
  const [copied, setCopied] = useState(false);
  const hasSpawn = objects.some((o) => o.type === 'spawn');
  const shareTarget = gameNumericId ? String(gameNumericId) : gameId;
  const rawPlayUrl = shareTarget ? resolvePlayerExternalUrl(shareTarget) : null;
  const playUrl = rawPlayUrl
    ? rawPlayUrl.startsWith('http')
      ? rawPlayUrl
      : typeof window !== 'undefined'
        ? `${window.location.origin}${rawPlayUrl}`
        : `https://tonnam.online${rawPlayUrl}`
    : null;

  const handleCopy = async () => {
    if (!playUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(playUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const navItems: { id: PublishManagerTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'publish', label: t.publishTabRelease, icon: <Rocket className="w-4 h-4 shrink-0" /> },
    { id: 'save_versions', label: t.publishTabSaveVersions, count: snapshotCount, icon: <History className="w-4 h-4 shrink-0" /> },
    { id: 'published_versions', label: t.publishTabPublishedReleases, count: releaseCount, icon: <Layers className="w-4 h-4 shrink-0" /> }
  ];

  const checks = [
    { ok: title.trim().length > 0, label: t.worldTitle },
    { ok: hasSpawn, label: 'SpawnLocation' },
    { ok: objects.length > 0, label: `${objects.length} parts` },
    { ok: Boolean(coverUrl), label: t.publishCoverLabel }
  ];

  return (
    <aside className="studio-publish-rail hidden lg:flex w-72 shrink-0 flex-col border-e border-studio-border/60 bg-studio-panel/60 p-4 gap-5 overflow-y-auto studio-scroll">
      {/* Live Player Storefront Card Preview */}
      <div className="rounded-2xl bg-studio-card border border-studio-border/60 overflow-hidden">
        <div className="relative aspect-video w-full bg-studio-bg flex items-center justify-center overflow-hidden">
          {coverUrl ? (
            <img src={coverUrl} alt={title || t.publishCoverLabel} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-7 h-7 text-studio-muted opacity-60" />
          )}
          <span
            className={`absolute top-2.5 start-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-sm ${
              publishVersion
                ? 'bg-studio-success/20 text-studio-success border border-studio-success/40'
                : 'bg-studio-panel/85 text-studio-muted border border-studio-border/60'
            }`}
          >
            {publishVersion ? `${t.publishLivePrefix} v${publishVersion}` : t.publishUnpublishedDraft}
          </span>
        </div>
        <div className="p-3.5 space-y-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-studio-text truncate">{title.trim() || 'Untitled Experience'}</h2>
            <p className="text-[11px] font-mono text-studio-muted truncate">
              {gameNumericId ? `ID #${gameNumericId}` : `/${slug.trim() || 'experience'}`} · v{gameVersion || '1.0.0'}
            </p>
          </div>
          {playUrl && (
            <div className="flex items-center gap-1.5 pt-1">
              <a
                href={playUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-studio-success/15 hover:bg-studio-success/25 text-studio-success text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-studio-transform duration-fast ease-studio-out"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{t.publishOpenPlayer}</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                title={copied ? t.publishCopiedPlayUrl : t.publishCopyPlayUrl}
                className="p-1.5 rounded-lg bg-studio-bg hover:bg-studio-panel border border-studio-border/60 text-studio-text transition-studio-transform duration-fast ease-studio-out"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Creator Hub Section Navigation */}
      <nav aria-label={t.publishPageTitle} className="space-y-1">
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onTabChange(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-studio-transform duration-fast ease-studio-out ${
                active
                  ? 'bg-studio-accent text-studio-on-accent shadow-sm'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active ? 'bg-studio-on-accent/20 text-studio-on-accent' : 'bg-studio-bg text-studio-muted'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Pre-Flight Launch Readiness */}
      <div className="mt-auto rounded-2xl bg-studio-card/70 border border-studio-border/55 p-3.5 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-studio-muted">
          Launch Readiness
        </div>
        <div className="space-y-1.5">
          {checks.map((item) => (
            <div key={item.label} className="flex items-center gap-2 text-xs">
              {item.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-studio-muted shrink-0" />
              )}
              <span className={item.ok ? 'text-studio-text truncate' : 'text-studio-muted truncate'}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
