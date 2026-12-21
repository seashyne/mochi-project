// Compact header and single-row release status strip for StudioPublishPage.

import React from 'react';
import { ArrowLeft, CheckCircle2, History, Layers, Link2, Rocket, Save } from 'lucide-react';
import type { StudioPublishTranslations } from '../../i18n/studioPublishTypes';

export type PublishManagerTab = 'publish' | 'save_versions' | 'published_versions';

export interface StudioPublishHeaderProps {
  t: StudioPublishTranslations;
  tab: PublishManagerTab;
  onTabChange: (tab: PublishManagerTab) => void;
  saveVersion: number;
  publishVersion: string | null;
  snapshotCount: number;
  releaseCount: number;
  draftSaving: boolean;
  onSaveDraftOnly?: () => void;
  onClose?: () => void;
}

export const StudioPublishHeader: React.FC<StudioPublishHeaderProps> = ({
  t, tab, onTabChange, saveVersion, publishVersion, snapshotCount, releaseCount,
  draftSaving, onSaveDraftOnly, onClose
}) => (
  <div className="px-5 py-3 border-b border-studio-border/60 bg-studio-ribbon/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div className="flex items-center gap-3 min-w-0">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1.5 rounded-lg bg-studio-card/80 hover:bg-studio-card border border-studio-border/60 text-xs font-semibold text-studio-text inline-flex items-center gap-1.5 shrink-0 transition-studio-transform duration-fast ease-studio-out"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.publishBackToEditor}</span>
        </button>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-bold text-studio-text truncate">{t.publishPageTitle}</h1>
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${
              publishVersion
                ? 'bg-studio-success/15 text-studio-success'
                : 'bg-studio-card text-studio-muted'
            }`}
          >
            {publishVersion ? `${t.publishLivePrefix} v${publishVersion}` : t.publishUnpublishedDraft}
          </span>
        </div>
      </div>
    </div>

    <div className="flex items-center gap-2 flex-wrap">
      <div className="inline-flex items-center p-0.5 rounded-lg bg-studio-bg border border-studio-border/60">
        <button
          type="button"
          onClick={() => onTabChange('publish')}
          className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'publish'
              ? 'bg-studio-accent text-studio-on-accent shadow-sm'
              : 'text-studio-muted hover:text-studio-text'
          }`}
        >
          <Rocket className="w-3.5 h-3.5" />
          <span>{t.publishTabRelease}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('save_versions')}
          className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'save_versions'
              ? 'bg-studio-accent text-studio-on-accent shadow-sm'
              : 'text-studio-muted hover:text-studio-text'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>{t.publishTabSaveVersions} ({snapshotCount})</span>
        </button>
        <button
          type="button"
          title="Published Versions"
          onClick={() => onTabChange('published_versions')}
          className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'published_versions'
              ? 'bg-studio-accent text-studio-on-accent shadow-sm'
              : 'text-studio-muted hover:text-studio-text'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{t.publishTabPublishedReleases} ({releaseCount})</span>
        </button>
      </div>

      {onSaveDraftOnly && (
        <button
          type="button"
          disabled={draftSaving}
          onClick={onSaveDraftOnly}
          className="px-3 py-1.5 rounded-lg bg-studio-card hover:bg-studio-accent/15 border border-studio-border/60 text-xs font-semibold text-studio-text inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
        >
          <Save className="w-3.5 h-3.5 text-studio-info" />
          <span>{draftSaving ? t.publishSavingDraft : t.publishSaveDraftOnly}</span>
          <span className="font-mono text-[10px] text-studio-muted">{t.saveVersionPrefix}{saveVersion}</span>
        </button>
      )}
    </div>
  </div>
);

export interface StudioPublishStatusBarProps {
  t: StudioPublishTranslations;
  saveVersion: number;
  gameVersion: string;
  publishVersion: string | null;
  publishedVersionId?: string | null;
  gameId: string | null;
  isDirty?: boolean;
}

export const StudioPublishStatusBar: React.FC<StudioPublishStatusBarProps> = ({
  t,
  saveVersion,
  gameVersion,
  publishVersion,
  publishedVersionId,
  gameId,
  isDirty = false
}) => {
  const hasPendingChanges = Boolean(
    publishVersion && (isDirty || gameVersion.trim() !== publishVersion.trim())
  );

  return (
    <div
      data-testid="studio-publish-status-bar"
      className="px-3.5 py-2 rounded-xl bg-studio-panel/80 border border-studio-border/55 flex flex-wrap items-center justify-between gap-2 text-[11px]"
    >
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1.5 text-studio-muted">
          <Save className="w-3.5 h-3.5 text-studio-info" />
          <span>{t.saveVersionLabel}:</span>
          <strong className="font-mono text-studio-text">{t.saveVersionPrefix}{saveVersion}</strong>
        </span>

        <span className="text-studio-border/80">|</span>

        <span className="inline-flex items-center gap-1.5 text-studio-muted">
          <Layers className="w-3.5 h-3.5 text-studio-accent" />
          <span>{t.gameVersionLabel}:</span>
          <strong className="font-mono text-studio-accent">v{gameVersion || '1.0.0'}</strong>
        </span>

        <span className="text-studio-border/80">|</span>

        <span className="inline-flex items-center gap-1.5">
          {publishVersion ? (
            <span className="inline-flex items-center gap-1 text-studio-success font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {t.publishLiveBadge} v{publishVersion}
                {publishedVersionId ? ` (${publishedVersionId.slice(0, 8)})` : ''}
                {hasPendingChanges ? ` · ${t.publishUnpublishedDraft}` : ''}
              </span>
            </span>
          ) : (
            <span className="text-studio-muted">{t.publishNeverPublished}</span>
          )}
        </span>
      </div>

      <div className="flex items-center gap-1.5 min-w-0 text-studio-muted">
        <Link2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
        <code
          data-testid="publish-linked-game-id"
          className="px-2 py-0.5 rounded bg-studio-bg/80 border border-studio-border/50 text-[10.5px] text-studio-text font-mono truncate max-w-[220px]"
        >
          {gameId || t.publishGameIdUnlinked}
        </code>
      </div>
    </div>
  );
};
