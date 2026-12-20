// Snapshots timeline and searchable/sortable Saved Projects tabs for StudioProjectManagerModal.

import React, { useMemo, useState } from 'react';
import { Copy, Download, FolderOpen, History, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { LocalStudioProject, StudioProjectSnapshot } from '../../engine/studio/projectFileStore';
import { formatProjectSize } from '../../pages/studio/studioArchiveIo';
import type { HubSortKey } from '../../store/useStudioPreferences';

export interface SnapshotsTabProps {
  snapshots: StudioProjectSnapshot[];
  snapLabel: string;
  onSnapLabel: (value: string) => void;
  onCreateSnapshot: () => void;
  onRestore: (snap: StudioProjectSnapshot) => void;
  onDelete: (snapId: string) => void;
}

export const ProjectSnapshotsTab: React.FC<SnapshotsTabProps> = ({
  snapshots, snapLabel, onSnapLabel, onCreateSnapshot, onRestore, onDelete
}) => (
  <div className="space-y-3">
    <div className="flex gap-2">
      <input
        value={snapLabel}
        onChange={(e) => onSnapLabel(e.target.value)}
        placeholder="Checkpoint label (e.g. Before terrain sculpt)..."
        className="flex-1 px-3 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none focus:border-studio-accent"
      />
      <button
        type="button"
        onClick={onCreateSnapshot}
        className="px-3 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent text-xs font-semibold inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out shrink-0"
      >
        <History className="w-3.5 h-3.5" />
        <span>Save Checkpoint</span>
      </button>
    </div>

    {snapshots.length === 0 ? (
      <div className="p-8 rounded-xl bg-studio-surface/50 border border-studio-border/50 text-center space-y-1">
        <p className="text-xs font-medium text-studio-text">No checkpoints yet</p>
        <p className="text-[11px] text-studio-muted">
          Save a checkpoint before major edits so you can roll back anytime.
        </p>
      </div>
    ) : (
      <div className="space-y-2">
        {snapshots.map((snap, idx) => (
          <div
            key={snap.id}
            className="p-3 rounded-xl bg-studio-surface/75 border border-studio-border/60 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-studio-accent/18 border border-studio-accent/45 text-[11px] font-semibold text-studio-accent flex items-center justify-center shrink-0 tabular-nums">
                {snapshots.length - idx}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-studio-text truncate">{snap.label}</div>
                <div className="text-[11px] text-studio-muted tabular-nums">
                  {new Date(snap.createdAt).toLocaleString()} &middot; {snap.objectCount} parts
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onRestore(snap)}
                className="px-2.5 py-1 rounded-lg bg-studio-accent/18 border border-studio-accent/45 text-[11px] font-semibold text-studio-accent hover:bg-studio-accent/25 inline-flex items-center gap-1 transition-studio-transform duration-fast ease-studio-out"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restore</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(snap.id)}
                aria-label="Delete snapshot"
                className="p-1.5 rounded-lg bg-studio-bg border border-studio-border/70 text-studio-muted hover:text-studio-danger hover:border-studio-danger/50 transition-studio-transform duration-fast ease-studio-out"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

export interface SavedProjectsTabProps {
  projects: LocalStudioProject[];
  currentProjectId: string | null;
  confirmDeleteId: string | null;
  onConfirmDelete: (id: string | null) => void;
  onOpenProject?: (projectId: string) => void;
  onDuplicate: (id: string) => void;
  onExport: (proj: LocalStudioProject) => void;
  onDelete: (id: string) => void;
}

export const SavedProjectsTab: React.FC<SavedProjectsTabProps> = ({
  projects, currentProjectId, confirmDeleteId, onConfirmDelete,
  onOpenProject, onDuplicate, onExport, onDelete
}) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<HubSortKey>('updated');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? projects.filter((p) => `${p.title} ${p.slug} ${p.id}`.toLowerCase().includes(q))
      : [...projects];
    list.sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'parts') return b.objectCount - a.objectCount;
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return list;
  }, [projects, query, sortBy]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[180px] px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border/70 focus-within:border-studio-accent">
          <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved projects..."
            className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
          />
        </div>
        <select
          aria-label="Sort saved projects"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as HubSortKey)}
          className="px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border/70 text-xs text-studio-text focus:outline-none focus:border-studio-accent"
        >
          <option value="updated">Sort: Recent</option>
          <option value="name">Sort: Name</option>
          <option value="parts">Sort: Parts</option>
          <option value="size">Sort: Size</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl bg-studio-surface/50 border border-studio-border/50 text-center text-xs text-studio-muted">
          {projects.length === 0 ? 'No local projects saved yet.' : 'No projects match your search.'}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((proj) => (
            <div
              key={proj.id}
              className="p-3 rounded-xl bg-studio-surface/75 hover:bg-studio-card/75 border border-studio-border/60 flex items-center justify-between gap-3 transition-studio-transform duration-fast ease-studio-out"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-studio-text truncate">{proj.title}</span>
                  {proj.id === currentProjectId && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-studio-accent/20 text-studio-accent shrink-0">
                      Current
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-studio-muted tabular-nums mt-0.5">
                  {proj.objectCount} parts &middot; {formatProjectSize(proj.sizeBytes)} &middot; {new Date(proj.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenProject && proj.id !== currentProjectId && (
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="px-2.5 py-1 rounded-lg bg-studio-accent text-studio-on-accent text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-studio-accent/90 transition-studio-transform duration-fast ease-studio-out"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Open</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDuplicate(proj.id)}
                  title="Duplicate"
                  className="p-1.5 rounded-lg bg-studio-bg border border-studio-border/70 text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onExport(proj)}
                  title="Export .mochi"
                  className="p-1.5 rounded-lg bg-studio-bg border border-studio-border/70 text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {confirmDeleteId === proj.id ? (
                  <button
                    type="button"
                    onClick={() => onDelete(proj.id)}
                    className="px-2.5 py-1 rounded-lg bg-studio-danger text-studio-on-accent font-semibold text-[11px]"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConfirmDelete(proj.id)}
                    title="Delete"
                    className="p-1.5 rounded-lg bg-studio-bg border border-studio-border/70 text-studio-muted hover:text-studio-danger transition-studio-transform duration-fast ease-studio-out"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
