// Studio Save Versions (draft checkpoints) and Published Game Versions (live player releases)
// history tabs inside StudioPublishPage.

import React, { useState } from 'react';
import { History, RotateCcw, Save, Trash2, Rocket, CheckCircle2, Cloud, HardDrive } from 'lucide-react';
import type {
  StudioProjectSnapshot,
  StudioPublishedRelease
} from '../../engine/studio/projectFileStore';
import type { StudioArchivePayload } from '../../pages/studio/studioArchiveIo';
import { useOptionalI18n } from '../../i18n/context';
import { enStudio } from '../../i18n/locales/enStudio';

export interface MergedPublishedRelease {
  id: string;
  versionNumber: string;
  releaseNotes: string;
  publishedAt: string;
  objectCount: number;
  source: 'cloud' | 'local';
  isLive?: boolean;
  publishedVersionId?: string | null;
  gameId?: string | null;
  archive?: StudioArchivePayload;
  manifestJson?: string;
}

export function bumpSemanticVersion(current: string, kind: 'patch' | 'minor' | 'major'): string {
  const parts = current
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10));
  const major = Number.isFinite(parts[0]) && parts[0] >= 0 ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) && parts[1] >= 0 ? parts[1] : 0;
  const patch = Number.isFinite(parts[2]) && parts[2] >= 0 ? parts[2] : 0;

  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export const StudioSaveVersionsTab: React.FC<{
  snapshots: StudioProjectSnapshot[];
  onCreateCheckpoint: (label: string) => Promise<void>;
  onRestoreArchive: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onDeleteCheckpoint: (snapshotId: string) => Promise<void>;
}> = ({ snapshots, onCreateCheckpoint, onRestoreArchive, onDeleteCheckpoint }) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onCreateCheckpoint(label.trim() || `${studioT.saveVersionPrefix}${snapshots.length + 1}`);
      setLabel('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-studio-card/70 border border-studio-border space-y-2.5">
        <div className="text-xs font-semibold text-studio-text">{studioT.saveVersionsCreateTitle}</div>
        <p className="text-[11px] text-studio-muted leading-relaxed">{studioT.saveVersionsCreateHint}</p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={studioT.saveVersionsNotePlaceholder}
            className="flex-1 px-3 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 rounded-lg bg-studio-accent/20 hover:bg-studio-accent/30 border border-studio-accent/50 text-xs font-semibold text-studio-accent flex items-center gap-1.5 shrink-0 transition-studio-transform duration-fast ease-studio-out"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? studioT.saveVersionsSavingBtn : studioT.saveVersionsSaveBtn}</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-studio-muted">
          <span className="flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            <span>{studioT.saveVersionsListTitle} ({snapshots.length})</span>
          </span>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-studio-border text-xs text-studio-muted">
            {studioT.saveVersionsEmpty}
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto studio-scroll pe-1">
            {snapshots.map((snap, idx) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-studio-card/60 border border-studio-border hover:border-studio-accent/40 transition-studio-transform duration-fast ease-studio-out"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-studio-bg text-[10px] font-mono text-studio-muted">
                      {snap.saveVersion
                        ? `${studioT.saveVersionPrefix}${snap.saveVersion}`
                        : `${studioT.saveVersionPrefix}${snapshots.length - idx}`}
                    </span>
                    <span className="text-xs font-semibold text-studio-text truncate">{snap.label}</span>
                  </div>
                  <div className="text-[11px] text-studio-muted">
                    {new Date(snap.createdAt).toLocaleString()} - {snap.objectCount} {studioT.saveVersionsObjectsSuffix}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreArchive(snap.archive)}
                    className="px-2.5 py-1 rounded-lg bg-studio-accent/15 hover:bg-studio-accent/25 text-[11px] font-semibold text-studio-accent flex items-center gap-1 transition-studio-transform duration-fast ease-studio-out"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{studioT.saveVersionsRestoreBtn}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={studioT.saveVersionsDeleteAria}
                    onClick={() => void onDeleteCheckpoint(snap.id)}
                    className="p-1.5 rounded-lg bg-studio-bg hover:bg-studio-danger/15 text-studio-muted hover:text-studio-danger transition-studio-transform duration-fast ease-studio-out"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const StudioPublishedReleasesTab: React.FC<{
  releases: Array<StudioPublishedRelease | MergedPublishedRelease>;
  isLoading?: boolean;
  onLoadReleaseIntoStudio: (release: StudioPublishedRelease | MergedPublishedRelease) => void;
}> = ({ releases, isLoading = false, onLoadReleaseIntoStudio }) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-studio-card/60 border border-studio-border text-[11px] text-studio-muted leading-relaxed">
        {studioT.publishedReleasesDesc}
      </div>

      {isLoading ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-studio-border text-xs text-studio-muted">
          {studioT.publishedReleasesLoading}
        </div>
      ) : releases.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-studio-border text-xs text-studio-muted">
          {studioT.publishedReleasesEmpty}
        </div>
      ) : (
        <div className="space-y-2 max-h-[340px] overflow-y-auto studio-scroll pe-1">
          {releases.map((rel, idx) => {
            const merged = rel as MergedPublishedRelease;
            const isLive = merged.isLive ?? idx === 0;
            const source = merged.source ?? 'local';
            const canLoad = Boolean(rel.archive);
            return (
              <div
                key={rel.id}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-studio-transform duration-fast ease-studio-out ${
                  isLive ? 'bg-studio-success/10 border-studio-success/40' : 'bg-studio-card/60 border-studio-border'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-studio-bg text-xs font-mono font-bold text-studio-text flex items-center gap-1">
                      <Rocket className="w-3 h-3 text-studio-accent" />
                      <span>v{rel.versionNumber}</span>
                    </span>
                    {isLive && (
                      <span className="px-1.5 py-0.5 rounded bg-studio-success/20 text-[10px] font-bold text-studio-success flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{studioT.publishLiveBadge}</span>
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border text-[10px] font-medium text-studio-muted inline-flex items-center gap-1">
                      {source === 'cloud' ? <Cloud className="w-2.5 h-2.5 text-studio-info" /> : <HardDrive className="w-2.5 h-2.5" />}
                      <span>{source === 'cloud' ? studioT.publishedReleasesSourceCloud : studioT.publishedReleasesSourceLocal}</span>
                    </span>
                    <span className="text-xs text-studio-text truncate">{rel.releaseNotes}</span>
                  </div>
                  <div className="text-[11px] text-studio-muted">
                    {studioT.publishedReleasesPublishedPrefix} {new Date(rel.publishedAt).toLocaleString()} - {rel.objectCount} {studioT.saveVersionsObjectsSuffix}
                  </div>
                </div>
                {canLoad && (
                  <button
                    type="button"
                    onClick={() => onLoadReleaseIntoStudio(rel)}
                    className="px-2.5 py-1.5 rounded-lg bg-studio-card hover:bg-studio-accent/20 border border-studio-border text-[11px] font-semibold text-studio-text hover:text-studio-accent flex items-center gap-1 shrink-0 transition-studio-transform duration-fast ease-studio-out"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{studioT.publishedReleasesLoadBtn}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
