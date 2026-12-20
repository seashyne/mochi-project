// 3-track versioning status cards and linked Game ID summary for StudioPublishPage.

import React from 'react';
import { ArrowLeft, CheckCircle2, History, Info, Layers, Link2, Rocket, Save } from 'lucide-react';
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
  <>
    <div className="px-5 py-3.5 border-b border-studio-border bg-studio-surface flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-studio-card hover:bg-studio-card/80 border border-studio-border text-xs font-semibold text-studio-text flex items-center gap-1.5 shrink-0 transition-studio-transform duration-fast ease-studio-out"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.publishBackToEditor}</span>
          </button>
        )}
        <div className="min-w-0">
          <div className="text-sm font-bold text-studio-text truncate">{t.publishPageTitle}</div>
          <div className="text-[11px] text-studio-muted truncate">{t.publishPageSubtitle}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="px-2.5 py-1 rounded-lg bg-studio-card border border-studio-border text-[11px] font-mono text-studio-muted">
          {t.saveVersionPrefix}{saveVersion}
        </span>
        <span
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
            publishVersion
              ? 'bg-studio-success/15 border-studio-success/40 text-studio-success'
              : 'bg-studio-card border-studio-border text-studio-muted'
          }`}
        >
          {publishVersion ? `${t.publishLivePrefix} v${publishVersion}` : t.publishUnpublishedDraft}
        </span>
      </div>
    </div>

    <div className="px-5 pt-3 border-b border-studio-border bg-studio-bg/50 flex items-center justify-between gap-2 flex-wrap shrink-0">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onTabChange('publish')}
          className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'publish'
              ? 'border-studio-accent text-studio-accent bg-studio-panel'
              : 'border-transparent text-studio-muted hover:text-studio-text'
          }`}
        >
          <Rocket className="w-3.5 h-3.5" />
          <span>{t.publishTabRelease}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('save_versions')}
          className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'save_versions'
              ? 'border-studio-accent text-studio-accent bg-studio-panel'
              : 'border-transparent text-studio-muted hover:text-studio-text'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>{t.publishTabSaveVersions} ({snapshotCount})</span>
        </button>
        <button
          type="button"
          title="Published Versions"
          onClick={() => onTabChange('published_versions')}
          className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-studio-transform duration-fast ease-studio-out ${
            tab === 'published_versions'
              ? 'border-studio-accent text-studio-accent bg-studio-panel'
              : 'border-transparent text-studio-muted hover:text-studio-text'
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
          className="mb-1.5 px-3 py-1 rounded-lg bg-studio-card hover:bg-studio-accent/15 border border-studio-border text-xs font-semibold text-studio-text flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
        >
          <Save className="w-3.5 h-3.5 text-studio-info" />
          <span>{draftSaving ? t.publishSavingDraft : t.publishSaveDraftOnly}</span>
        </button>
      )}
    </div>
  </>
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
    <div className="space-y-2.5" data-testid="studio-publish-status-bar">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-studio-card/70 border border-studio-border space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-studio-muted">
            <span className="flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5 text-studio-info" />
              <span>{t.saveVersionLabel}</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border font-mono text-studio-text tabular-nums">
              {t.saveVersionPrefix}{saveVersion}
            </span>
          </div>
          <p className="text-[11px] text-studio-muted leading-snug">{t.saveVersionDesc}</p>
        </div>

        <div className="p-3 rounded-xl bg-studio-card/70 border border-studio-border space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-studio-muted">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-studio-accent" />
              <span>{t.gameVersionLabel}</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border font-mono text-studio-accent tabular-nums">
              v{gameVersion || '1.0.0'}
            </span>
          </div>
          <p className="text-[11px] text-studio-muted leading-snug">{t.gameVersionHint}</p>
        </div>

        <div
          className={`p-3 rounded-xl border space-y-1 ${
            publishVersion
              ? 'bg-studio-success/10 border-studio-success/40'
              : 'bg-studio-card/70 border-studio-border'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
            <span className="flex items-center gap-1.5 text-studio-text">
              <Rocket className="w-3.5 h-3.5 text-studio-success" />
              <span>{t.publishedVersionLabel}</span>
            </span>
            {publishVersion ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-studio-success/20 text-studio-success font-mono">
                <CheckCircle2 className="w-3 h-3" />
                <span>{t.publishLiveBadge} v{publishVersion}</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border text-studio-muted font-mono">
                {t.publishNeverPublished}
              </span>
            )}
          </div>
          <p className="text-[11px] text-studio-muted leading-snug">
            {publishVersion
              ? hasPendingChanges
                ? t.publishUnpublishedDraft
                : `${t.publishedVersionLiveLabel}${publishedVersionId ? ` (${publishedVersionId.slice(0, 8)})` : ''}`
              : t.publishedVersionNone}
          </p>
        </div>
      </div>

      <div className="px-3.5 py-2.5 rounded-xl bg-studio-surface/70 border border-studio-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <Link2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
          <span className="font-semibold text-studio-muted shrink-0">{t.publishGameIdLabel}:</span>
          <code
            data-testid="publish-linked-game-id"
            className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border text-studio-text font-mono truncate"
          >
            {gameId || t.publishGameIdUnlinked}
          </code>
        </div>
        <span className="text-studio-muted">
          {gameId ? t.publishRepublishNotice : t.publishFirstTimeNotice}
        </span>
      </div>

      <div className="px-3.5 py-2 rounded-xl bg-studio-info/10 border border-studio-info/30 flex items-center gap-2 text-[11px] text-studio-muted">
        <Info className="w-3.5 h-3.5 text-studio-info shrink-0" />
        <span>{t.versioningSeparationNotice}</span>
      </div>
    </div>
  );
};
