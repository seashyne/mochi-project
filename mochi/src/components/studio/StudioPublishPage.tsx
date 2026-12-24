// Dedicated Publish & Version Manager page (inline Studio surface, not a modal overlay):
// separates Studio Save Versions (draft checkpoints), Game Semantic Version, and Published Live Releases.

import React, { useCallback, useEffect, useState } from 'react';
import { gamesApi } from '../../api/games';
import type { StudioObject } from '../../engine/studio/types';
import {
  deleteProjectSnapshot,
  getLocalProject,
  type StudioProjectSnapshot,
  type StudioPublishedRelease
} from '../../engine/studio/projectFileStore';
import type { StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import { useOptionalI18n } from '../../i18n/context';
import { enStudio } from '../../i18n/locales/enStudio';
import { StudioPublishForm } from './StudioPublishForm';
import { StudioPublishMediaSection } from './StudioPublishMediaSection';
import { StudioPublishSidebar } from './StudioPublishSidebar';
import {
  type PublishManagerTab,
  StudioPublishHeader,
  StudioPublishStatusBar
} from './StudioPublishStatusBar';
import { mergeCloudAndLocalReleases } from './studioPublishHelpers';
import {
  bumpSemanticVersion,
  type MergedPublishedRelease,
  StudioPublishedReleasesTab,
  StudioSaveVersionsTab
} from './StudioVersionHistoryPanels';

export interface StudioPublishPageProps {
  projectId?: string | null;
  token?: string | null;
  title: string;
  slug: string;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  changelog?: string;
  isDirty?: boolean;
  description: string;
  objects: StudioObject[];
  notice: string | null;
  error: string | null;
  isPublishing: boolean;
  progress: string | null;
  onTitleChange: (val: string) => void;
  onSlugChange: (val: string) => void;
  onVersionChange: (val: string) => void;
  onDescriptionChange: (val: string) => void;
  onChangelogChange?: (val: string) => void;
  onSubmit: (event: React.FormEvent, media?: { thumbnailUrl?: string | null; previewVideoUrl?: string | null }) => void;
  onCaptureThumbnail?: () => string | null;
  onSaveDraftNow?: () => Promise<void>;
  onSaveSnapshot?: (label?: string) => Promise<void>;
  onRestoreArchive?: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onExportMochi?: () => void;
  onImportMochi?: () => void;
  onClose?: () => void;
}

type PublishManagerTabType = PublishManagerTab;

export const StudioPublishPage: React.FC<StudioPublishPageProps> = ({
  projectId, token, title, slug, versionNumber, saveVersion, gameVersion, publishVersion,
  publishedVersionId, gameId, changelog, isDirty = false, description, objects, notice, error,
  isPublishing, progress, onTitleChange, onSlugChange, onVersionChange, onDescriptionChange,
  onChangelogChange, onSubmit, onCaptureThumbnail, onSaveDraftNow, onSaveSnapshot, onRestoreArchive, onExportMochi,
  onImportMochi, onClose
}) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const [tab, setTab] = useState<PublishManagerTabType>('publish');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [linkedNumericId, setLinkedNumericId] = useState<number | null>(null);
  const mediaTouchedRef = React.useRef({ cover: false, video: false });
  const [snapshots, setSnapshots] = useState<StudioProjectSnapshot[]>([]);
  const [releases, setReleases] = useState<MergedPublishedRelease[]>([]);
  const [localMeta, setLocalMeta] = useState<{
    saveVersion?: number;
    publishVersion?: string | null;
    publishedVersionId?: string | null;
    gameId?: string | null;
  }>({});
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);
  const metaRef = React.useRef({ title, slug });
  metaRef.current = { title, slug };
  const reloadSeqRef = React.useRef(0);

  const reloadRecords = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    const proj = projectId ? await getLocalProject(projectId).catch(() => null) : null;
    if (seq !== reloadSeqRef.current) return;
    setSnapshots(proj?.snapshots ?? []);
    if (proj) {
      setLocalMeta({
        saveVersion: proj.saveVersion,
        publishVersion: proj.publishVersion ?? null,
        publishedVersionId: proj.publishedVersionId ?? null,
        gameId: proj.gameId ?? null
      });
    }
    const effectiveGameId = gameId ?? proj?.gameId ?? null;
    const localList = proj?.publishedReleases ?? [];
    const { title: fallbackTitle, slug: fallbackSlug } = metaRef.current;
    if (!effectiveGameId) {
      setReleases(mergeCloudAndLocalReleases([], null, localList, fallbackTitle, fallbackSlug));
      setLoadingReleases(false);
      return;
    }
    setLoadingReleases(true);
    try {
      const detail = await gamesApi.get(effectiveGameId, token).catch(() => null);
      if (seq !== reloadSeqRef.current) return;
      if (typeof detail?.game?.numericId === 'number' && detail.game.numericId > 0) setLinkedNumericId(detail.game.numericId);
      if (!mediaTouchedRef.current.cover && detail?.game?.thumbnailUrl) setCoverUrl(detail.game.thumbnailUrl);
      if (!mediaTouchedRef.current.video && detail?.game?.previewVideoUrl) setPreviewVideoUrl(detail.game.previewVideoUrl);
      setReleases(
        mergeCloudAndLocalReleases(
          detail?.versions ?? [],
          detail?.game?.currentVersionId ?? null,
          localList,
          fallbackTitle,
          fallbackSlug
        )
      );
    } finally {
      if (seq === reloadSeqRef.current) setLoadingReleases(false);
    }
  }, [projectId, gameId, token]);

  useEffect(() => {
    void reloadRecords();
    return () => {
      reloadSeqRef.current += 1;
    };
  }, [reloadRecords, notice, tab]);

  const effectiveSaveVersion = saveVersion ?? localMeta.saveVersion ?? 1;
  const effectiveGameVersion = gameVersion ?? versionNumber ?? '1.0.0';
  const effectiveGameId = gameId !== undefined ? gameId : (localMeta.gameId ?? null);
  const effectiveNumericId =
    linkedNumericId ?? (effectiveGameId && /^\d+$/.test(effectiveGameId) ? Number(effectiveGameId) : null);
  const effectivePublishVersion =
    publishVersion !== undefined
      ? publishVersion
      : (releases.find((r) => r.isLive)?.versionNumber ?? localMeta.publishVersion ?? null);
  const effectivePublishedVersionId =
    publishedVersionId !== undefined ? publishedVersionId : (localMeta.publishedVersionId ?? null);

  const handleSaveDraftOnly = async () => {
    if (!onSaveDraftNow) return;
    setDraftSaving(true);
    setDraftSavedNotice(null);
    try {
      await onSaveDraftNow();
      setDraftSavedNotice(studioT.publishSavedDraftNotice);
      await reloadRecords();
    } finally {
      setDraftSaving(false);
    }
  };

  const handleLoadRelease = (rel: StudioPublishedRelease | MergedPublishedRelease) => {
    if (rel.archive) {
      onRestoreArchive?.(rel.archive);
    }
    onVersionChange(rel.versionNumber);
    onClose?.();
  };

  return (
    <div
      role="region"
      aria-label={studioT.publishPageTitle}
      data-testid="studio-publish-page"
      className="relative z-10 flex-1 flex flex-col min-h-0 min-w-0 w-full h-full overflow-hidden bg-studio-bg"
    >
      <StudioPublishHeader
        t={studioT} title={title} tab={tab} onTabChange={setTab}
        saveVersion={effectiveSaveVersion} publishVersion={effectivePublishVersion}
        snapshotCount={snapshots.length} releaseCount={releases.length}
        draftSaving={draftSaving} isPublishing={isPublishing} isRepublish={Boolean(effectiveGameId)}
        onSaveDraftOnly={onSaveDraftNow ? () => void handleSaveDraftOnly() : undefined}
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <StudioPublishSidebar
          t={studioT} tab={tab} onTabChange={setTab} title={title} slug={slug} coverUrl={coverUrl}
          gameVersion={effectiveGameVersion} publishVersion={effectivePublishVersion}
          gameId={effectiveGameId} gameNumericId={effectiveNumericId}
          snapshotCount={snapshots.length} releaseCount={releases.length} objects={objects}
        />

        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-6 py-6 lg:px-10 lg:py-8">
          <div className="w-full max-w-6xl mx-auto space-y-6">
            {error && (
              <div className="p-3.5 bg-studio-danger/10 border border-studio-danger/30 rounded-2xl text-xs text-studio-danger">
                {studioT.publishErrorPrefix} {error}
              </div>
            )}
            {draftSavedNotice && (
              <div className="p-3.5 bg-studio-info/10 border border-studio-info/30 rounded-2xl text-xs text-studio-info">
                {draftSavedNotice}
              </div>
            )}

            <StudioPublishStatusBar
              t={studioT} saveVersion={effectiveSaveVersion} gameVersion={effectiveGameVersion}
              publishVersion={effectivePublishVersion} publishedVersionId={effectivePublishedVersionId}
              gameId={effectiveGameId} gameNumericId={effectiveNumericId} isDirty={isDirty}
            />

            {tab === 'publish' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-7 space-y-4">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-studio-panel border border-studio-border/55 flex-wrap">
                    <span className="text-xs font-medium text-studio-muted">{studioT.gameVersionQuickBump}</span>
                    <div className="flex items-center gap-2">
                      {(['patch', 'minor', 'major'] as const).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => onVersionChange(bumpSemanticVersion(effectiveGameVersion, kind))}
                          className="px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-accent/20 border border-studio-border/60 text-xs font-mono font-semibold text-studio-text hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out"
                        >
                          +{kind} ({bumpSemanticVersion(effectiveGameVersion, kind)})
                        </button>
                      ))}
                    </div>
                  </div>

                  <StudioPublishForm externalSubmit
                    title={title} slug={slug} versionNumber={effectiveGameVersion}
                    description={description} changelog={changelog}
                    isRepublish={Boolean(effectiveGameId)}
                    publishedGameId={effectiveNumericId ? String(effectiveNumericId) : effectiveGameId}
                    objects={objects} publishNotice={notice} isPublishing={isPublishing}
                    publishProgress={progress} onTitleChange={onTitleChange} onSlugChange={onSlugChange}
                    onVersionChange={onVersionChange} onDescChange={onDescriptionChange}
                    onChangelogChange={onChangelogChange}
                    onSubmit={(e) => onSubmit(e, { thumbnailUrl: mediaTouchedRef.current.cover ? coverUrl : (coverUrl ?? undefined), previewVideoUrl: mediaTouchedRef.current.video ? previewVideoUrl : (previewVideoUrl ?? undefined) })}
                    onExportMochi={onExportMochi} onImportMochiClick={onImportMochi}
                  />
                </div>

                <div className="xl:col-span-5 space-y-4">
                  <StudioPublishMediaSection
                    token={token} slug={slug} coverUrl={coverUrl} previewVideoUrl={previewVideoUrl}
                    onCoverChange={(url) => { mediaTouchedRef.current.cover = true; setCoverUrl(url); }}
                    onPreviewVideoChange={(url) => { mediaTouchedRef.current.video = true; setPreviewVideoUrl(url); }}
                    onCaptureThumbnail={onCaptureThumbnail}
                  />
                </div>
              </div>
            )}

            {tab === 'save_versions' && (
              <StudioSaveVersionsTab
                snapshots={snapshots}
                onCreateCheckpoint={async (label) => {
                  await onSaveSnapshot?.(label);
                  await reloadRecords();
                }}
                onRestoreArchive={(arch) => {
                  onRestoreArchive?.(arch);
                  onClose?.();
                }}
                onDeleteCheckpoint={async (snapId) => {
                  if (!projectId) return;
                  await deleteProjectSnapshot(projectId, snapId);
                  await reloadRecords();
                }}
              />
            )}

            {tab === 'published_versions' && (
              <StudioPublishedReleasesTab
                releases={releases}
                isLoading={loadingReleases}
                onLoadReleaseIntoStudio={handleLoadRelease}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
