// Dedicated Publish & Version Manager page (inline Studio surface, not a modal overlay):
// separates Studio Save Versions (draft checkpoints), Game Semantic Version, and Published Live Releases.

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Rocket, History, Save, Layers } from 'lucide-react';
import type { StudioObject } from '../../engine/studio/types';
import {
  deleteProjectSnapshot,
  getLocalProject,
  type StudioProjectSnapshot,
  type StudioPublishedRelease
} from '../../engine/studio/projectFileStore';
import type { StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import { StudioPublishForm } from './StudioPublishForm';
import {
  bumpSemanticVersion,
  StudioPublishedReleasesTab,
  StudioSaveVersionsTab
} from './StudioVersionHistoryPanels';

export interface StudioPublishPageProps {
  projectId?: string | null;
  title: string;
  slug: string;
  versionNumber: string;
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
  onSubmit: (event: React.FormEvent) => void;
  onSaveDraftNow?: () => Promise<void>;
  onSaveSnapshot?: (label?: string) => Promise<void>;
  onRestoreArchive?: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onExportMochi?: () => void;
  onClose?: () => void;
}

type PublishManagerTab = 'publish' | 'save_versions' | 'published_versions';

export const StudioPublishPage: React.FC<StudioPublishPageProps> = ({
  projectId,
  title,
  slug,
  versionNumber,
  description,
  objects,
  notice,
  error,
  isPublishing,
  progress,
  onTitleChange,
  onSlugChange,
  onVersionChange,
  onDescriptionChange,
  onSubmit,
  onSaveDraftNow,
  onSaveSnapshot,
  onRestoreArchive,
  onExportMochi,
  onClose
}) => {
  const [tab, setTab] = useState<PublishManagerTab>('publish');
  const [snapshots, setSnapshots] = useState<StudioProjectSnapshot[]>([]);
  const [releases, setReleases] = useState<StudioPublishedRelease[]>([]);
  const [draftSaving, setDraftSaving] = useState(false);

  const reloadRecords = useCallback(async () => {
    if (!projectId) return;
    const proj = await getLocalProject(projectId);
    setSnapshots(proj?.snapshots ?? []);
    setReleases(proj?.publishedReleases ?? []);
  }, [projectId]);

  useEffect(() => {
    void reloadRecords();
  }, [reloadRecords, notice, tab]);

  const latestLive = releases[0] ?? null;

  const handleSaveDraftOnly = async () => {
    if (!onSaveDraftNow) return;
    setDraftSaving(true);
    try {
      await onSaveDraftNow();
      await reloadRecords();
    } finally {
      setDraftSaving(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Publish and Version Manager"
      data-testid="studio-publish-page"
      className="flex-1 flex flex-col min-h-0 min-w-0 w-full h-full overflow-y-auto studio-scroll bg-studio-bg"
    >
      <div className="w-full max-w-3xl mx-auto rounded-2xl bg-studio-panel border border-studio-border shadow-2xl overflow-hidden flex flex-col my-4">
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-studio-border bg-studio-surface flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 rounded-lg bg-studio-card hover:bg-studio-card/80 border border-studio-border text-xs font-semibold text-studio-text flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Studio</span>
              </button>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-studio-text truncate">
                Publish &amp; Version Manager
              </div>
              <div className="text-[11px] text-studio-muted truncate">
                Save Studio work privately or publish a live Game Version to players
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-studio-card border border-studio-border text-[11px] font-mono text-studio-muted">
              Game v{versionNumber || '1.0.0'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                latestLive
                  ? 'bg-studio-success/15 border-studio-success/40 text-studio-success'
                  : 'bg-studio-card border-studio-border text-studio-muted'
              }`}
            >
              {latestLive ? `Live: v${latestLive.versionNumber}` : 'Unpublished Draft'}
            </span>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 border-b border-studio-border bg-studio-bg/50 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('publish')}
              className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                tab === 'publish'
                  ? 'border-studio-accent text-studio-accent bg-studio-panel'
                  : 'border-transparent text-studio-muted hover:text-studio-text'
              }`}
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Publish Release</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('save_versions')}
              className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                tab === 'save_versions'
                  ? 'border-studio-accent text-studio-accent bg-studio-panel'
                  : 'border-transparent text-studio-muted hover:text-studio-text'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Save Versions ({snapshots.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('published_versions')}
              className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                tab === 'published_versions'
                  ? 'border-studio-accent text-studio-accent bg-studio-panel'
                  : 'border-transparent text-studio-muted hover:text-studio-text'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Published Versions ({releases.length})</span>
            </button>
          </div>

          {onSaveDraftNow && (
            <button
              type="button"
              disabled={draftSaving}
              onClick={() => void handleSaveDraftOnly()}
              className="mb-1.5 px-3 py-1 rounded-lg bg-studio-card hover:bg-studio-accent/15 border border-studio-border text-xs font-semibold text-studio-text flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-studio-info" />
              <span>{draftSaving ? 'Saving Draft...' : 'Save World Draft Only'}</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto studio-scroll space-y-4 flex-1 min-h-0">
          {error && (
            <div className="p-3 bg-studio-danger/10 border border-studio-danger/30 rounded-xl text-xs text-studio-danger">
              {error}
            </div>
          )}

          {tab === 'publish' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-studio-card/60 border border-studio-border flex-wrap">
                <span className="text-xs text-studio-muted">
                  Quick bump Game Semantic Version before publishing:
                </span>
                <div className="flex items-center gap-1.5">
                  {(['patch', 'minor', 'major'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onVersionChange(bumpSemanticVersion(versionNumber, kind))}
                      className="px-2.5 py-1 rounded-lg bg-studio-bg hover:bg-studio-accent/20 border border-studio-border text-[11px] font-mono font-semibold text-studio-text hover:text-studio-accent transition-colors"
                    >
                      +{kind} ({bumpSemanticVersion(versionNumber, kind)})
                    </button>
                  ))}
                </div>
              </div>

              <StudioPublishForm
                title={title}
                slug={slug}
                versionNumber={versionNumber}
                description={description}
                objects={objects}
                publishNotice={notice}
                isPublishing={isPublishing}
                publishProgress={progress}
                onTitleChange={onTitleChange}
                onSlugChange={onSlugChange}
                onVersionChange={onVersionChange}
                onDescChange={onDescriptionChange}
                onSubmit={onSubmit}
                onExportMochi={onExportMochi}
              />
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
              onLoadReleaseIntoStudio={(rel) => {
                onRestoreArchive?.(rel.archive);
                onVersionChange(rel.versionNumber);
                onClose?.();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
