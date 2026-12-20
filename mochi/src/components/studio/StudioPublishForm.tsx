// Publishing form component for exporting and deploying games to Mochi Cloud

import React, { useMemo, useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, Download, Package, ExternalLink, Copy } from 'lucide-react';
import { useOptionalI18n } from '../../i18n/context';
import { enStudio } from '../../i18n/locales/enStudio';
import { StudioObject } from '../../engine/studio/types';
import { resolvePlayerExternalUrl } from '../../routes/studioRouting';
import { computeDownloadBudget, formatByteSize } from './packageHelpers';

export interface StudioPublishFormProps {
  title: string;
  slug: string;
  versionNumber: string;
  description: string;
  changelog?: string;
  isRepublish?: boolean;
  publishedGameId?: string | null;
  objects?: StudioObject[];
  publishNotice: string | null;
  isPublishing?: boolean;
  publishProgress?: string | null;
  onTitleChange: (val: string) => void;
  onSlugChange: (val: string) => void;
  onVersionChange: (val: string) => void;
  onDescChange: (val: string) => void;
  onChangelogChange?: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onExportMochi?: () => void;
  onImportMochi?: (file: File) => void;
  onImportMochiClick?: () => void;
}

export const StudioPublishForm: React.FC<StudioPublishFormProps> = ({
  title,
  slug,
  versionNumber,
  description,
  changelog = '',
  isRepublish = false,
  publishedGameId,
  objects,
  publishNotice,
  isPublishing = false,
  publishProgress,
  onTitleChange,
  onSlugChange,
  onVersionChange,
  onDescChange,
  onChangelogChange,
  onSubmit,
  onExportMochi,
  onImportMochi,
  onImportMochiClick
}) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const budget = useMemo(() => (objects ? computeDownloadBudget(objects) : null), [objects]);
  const semverValid = /^\d+\.\d+\.\d+$/.test(versionNumber.trim());
  const rawPlayUrl = publishedGameId ? resolvePlayerExternalUrl(publishedGameId) : null;
  const playUrl = rawPlayUrl
    ? rawPlayUrl.startsWith('http')
      ? rawPlayUrl
      : typeof window !== 'undefined'
        ? `${window.location.origin}${rawPlayUrl}`
        : `https://tonnam.online${rawPlayUrl}`
    : null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onImportMochi) {
      onImportMochi(file);
    }
  };

  const handleCopyPlayUrl = async () => {
    if (!playUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(playUrl).catch(() => undefined);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="bg-studio-panel border border-studio-border rounded-2xl p-5 space-y-4 shadow-sm transition-studio-transform duration-fast ease-studio-out">
      <div className="flex items-center gap-x-2 border-b border-studio-border pb-3">
        <UploadCloud className="w-4 h-4 text-studio-accent" />
        <h2 className="text-sm font-bold text-studio-text">{studioT.publishTitle}</h2>
      </div>

      {publishNotice && (
        <div className="p-3 bg-studio-success/10 dark:bg-studio-success/15 border border-studio-success/40 rounded-xl space-y-2 text-xs text-studio-success">
          <div className="flex items-center gap-x-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{publishNotice}</span>
          </div>
          {playUrl && (
            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap text-studio-text">
              <span className="text-[11px] text-studio-muted">{studioT.publishSuccessHint}</span>
              <div className="flex items-center gap-1.5">
                <a
                  href={playUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-studio-success/20 hover:bg-studio-success/30 text-studio-success text-[11px] font-semibold inline-flex items-center gap-1 transition-studio-transform duration-fast ease-studio-out"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{studioT.publishOpenPlayer}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyPlayUrl()}
                  className="px-2.5 py-1 rounded-lg bg-studio-card border border-studio-border text-studio-text text-[11px] font-semibold inline-flex items-center gap-1 transition-studio-transform duration-fast ease-studio-out"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedUrl ? studioT.publishCopiedPlayUrl : studioT.publishCopyPlayUrl}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-3.5">
        <div>
          <label className="block text-[11px] font-mono text-studio-muted mb-1">{studioT.worldTitle}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            required
            className="studio-input w-full px-3 py-2 text-xs rounded-xl"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono text-studio-muted mb-1">{studioT.urlSlug}</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => onSlugChange(e.target.value)}
              className="studio-input w-full px-3 py-2 text-xs rounded-xl font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-studio-muted mb-1">{studioT.gameVersionTargetLabel}</label>
            <input
              type="text"
              value={versionNumber}
              onChange={(e) => onVersionChange(e.target.value)}
              className="studio-input w-full px-3 py-2 text-xs rounded-xl font-mono tabular-nums"
            />
            {!semverValid && (
              <p className="mt-1 text-[11px] text-studio-warning">{studioT.gameVersionInvalidHint}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-studio-muted mb-1">{studioT.description}</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => onDescChange(e.target.value)}
            className="studio-input w-full px-3 py-2 text-xs rounded-xl resize-none"
          />
        </div>

        {onChangelogChange && (
          <div>
            <label className="block text-[11px] font-mono text-studio-muted mb-1">{studioT.publishChangelogLabel}</label>
            <textarea
              rows={2}
              value={changelog}
              onChange={(e) => onChangelogChange(e.target.value)}
              placeholder={studioT.publishChangelogPlaceholder}
              className="studio-input w-full px-3 py-2 text-xs rounded-xl resize-none"
            />
          </div>
        )}

        {budget && (
          <div className="p-3 bg-studio-card border border-studio-border rounded-xl flex items-center justify-between gap-3 text-xs">
            <span className="text-studio-muted">{studioT.downloadBudget}</span>
            <span className="font-mono font-semibold text-studio-text">
              {budget.uniqueAssetCount === 0
                ? studioT.downloadBudgetEmpty
                : `${formatByteSize(budget.assetBytes)} / ${budget.uniqueAssetCount} ${studioT.assetsUnit}`}
            </span>
          </div>
        )}

        {publishProgress && (
          <div className="p-3 bg-studio-info/10 dark:bg-studio-info/15 border border-studio-info/40 rounded-xl text-xs text-studio-info">
            {publishProgress}
          </div>
        )}

        <button
          type="submit"
          disabled={isPublishing}
          className="w-full py-2.5 rounded-xl bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent text-xs font-bold transition-studio-transform duration-fast ease-studio-out shadow-sm disabled:opacity-60 disabled:cursor-wait"
        >
          {isPublishing
            ? studioT.publishing
            : isRepublish
              ? studioT.publishUpdateBtn
              : studioT.publishCreateBtn}
        </button>

        {(onExportMochi || onImportMochi || onImportMochiClick) && (
          <div className="pt-3 border-t border-studio-border flex items-center gap-2">
            {onExportMochi && (
              <button
                type="button"
                onClick={onExportMochi}
                className="flex-1 py-2 px-3 rounded-xl bg-studio-card hover:bg-studio-card/80 text-studio-text text-xs font-semibold flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out border border-studio-border"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{studioT.publishExportMochi}</span>
              </button>
            )}

            {(onImportMochi || onImportMochiClick) && (
              <>
                {onImportMochi && (
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".mochi,application/json"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                )}
                <button
                  type="button"
                  onClick={() => (onImportMochiClick ? onImportMochiClick() : fileInputRef.current?.click())}
                  className="flex-1 py-2 px-3 rounded-xl bg-studio-card hover:bg-studio-card/80 text-studio-text text-xs font-semibold flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out border border-studio-border"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>{studioT.publishImportMochi}</span>
                </button>
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
};
