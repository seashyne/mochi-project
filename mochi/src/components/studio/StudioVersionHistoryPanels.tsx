// Studio Save Versions (draft checkpoints) and Published Game Versions (live player releases)
// history tabs inside StudioPublishPage.

import React, { useState } from 'react';
import { History, RotateCcw, Save, Trash2, Rocket, CheckCircle2 } from 'lucide-react';
import type {
  StudioProjectSnapshot,
  StudioPublishedRelease
} from '../../engine/studio/projectFileStore';
import type { StudioArchivePayload } from '../../pages/studio/studioArchiveIo';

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
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onCreateCheckpoint(label.trim() || `Save v${snapshots.length + 1}`);
      setLabel('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-studio-card/70 border border-studio-border space-y-2.5">
        <div className="text-xs font-semibold text-studio-text">
          Create Studio Save Version (Private Draft Checkpoint)
        </div>
        <p className="text-[11px] text-studio-muted leading-relaxed">
          Saves your current Studio workspace state without changing what live players see in the published game.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Checkpoint note (e.g. Added Stage 2 obstacles)"
            className="flex-1 px-3 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-xs text-studio-text focus:outline-none focus:border-studio-accent"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 rounded-lg bg-studio-accent/20 hover:bg-studio-accent/30 border border-studio-accent/50 text-xs font-semibold text-studio-accent flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Version'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-studio-muted">
          <span className="flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            <span>Saved Studio Checkpoints ({snapshots.length})</span>
          </span>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-studio-border text-xs text-studio-muted">
            No Studio checkpoints saved yet. Save a version above before experimenting with big map edits.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto studio-scroll pe-1">
            {snapshots.map((snap, idx) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-studio-card/60 border border-studio-border hover:border-studio-accent/40 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-studio-bg text-[10px] font-mono text-studio-muted">
                      Draft #{snapshots.length - idx}
                    </span>
                    <span className="text-xs font-semibold text-studio-text truncate">{snap.label}</span>
                  </div>
                  <div className="text-[11px] text-studio-muted">
                    {new Date(snap.createdAt).toLocaleString()} - {snap.objectCount} objects
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreArchive(snap.archive)}
                    className="px-2.5 py-1 rounded-lg bg-studio-accent/15 hover:bg-studio-accent/25 text-[11px] font-semibold text-studio-accent flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete checkpoint"
                    onClick={() => void onDeleteCheckpoint(snap.id)}
                    className="p-1.5 rounded-lg bg-studio-bg hover:bg-studio-danger/15 text-studio-muted hover:text-studio-danger transition-colors"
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
  releases: StudioPublishedRelease[];
  onLoadReleaseIntoStudio: (release: StudioPublishedRelease) => void;
}> = ({ releases, onLoadReleaseIntoStudio }) => (
  <div className="space-y-3">
    <div className="p-3 rounded-xl bg-studio-card/60 border border-studio-border text-[11px] text-studio-muted leading-relaxed">
      Published Game Versions represent live player releases. Loading a release brings its world and version into Studio so you can inspect or re-publish a rollback.
    </div>

    {releases.length === 0 ? (
      <div className="p-6 text-center rounded-xl border border-dashed border-studio-border text-xs text-studio-muted">
        This experience has not been published yet. Use the Publish Release tab to push v1.0.0 live.
      </div>
    ) : (
      <div className="space-y-2 max-h-[340px] overflow-y-auto studio-scroll pe-1">
        {releases.map((rel, idx) => {
          const isLive = idx === 0;
          return (
            <div
              key={rel.id}
              className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                isLive
                  ? 'bg-studio-success/10 border-studio-success/40'
                  : 'bg-studio-card/60 border-studio-border'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-studio-bg text-xs font-mono font-bold text-studio-text flex items-center gap-1">
                    <Rocket className="w-3 h-3 text-studio-accent" />
                    <span>v{rel.versionNumber}</span>
                  </span>
                  {isLive && (
                    <span className="px-1.5 py-0.5 rounded bg-studio-success/20 text-[10px] font-bold text-studio-success flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>LIVE</span>
                    </span>
                  )}
                  <span className="text-xs text-studio-text truncate">{rel.releaseNotes}</span>
                </div>
                <div className="text-[11px] text-studio-muted">
                  Published {new Date(rel.publishedAt).toLocaleString()} - {rel.objectCount} objects
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLoadReleaseIntoStudio(rel)}
                className="px-2.5 py-1.5 rounded-lg bg-studio-card hover:bg-studio-accent/20 border border-studio-border text-[11px] font-semibold text-studio-text hover:text-studio-accent flex items-center gap-1 shrink-0 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Load in Studio</span>
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
