// Modern native <dialog> Project File Manager: metadata editing, version
// checkpoint timeline, searchable/sortable project switching, and .mochi I/O.

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Copy, Download, FolderOpen, History, Save, SlidersHorizontal, Upload, X } from 'lucide-react';
import {
  deleteLocalProject,
  deleteProjectSnapshot,
  duplicateLocalProject,
  getLocalProject,
  getProjectStorageLabel,
  listLocalProjects,
  type LocalStudioProject,
  type StudioProjectSnapshot
} from '../../engine/studio/projectFileStore';
import {
  exportStudioProjectFile,
  formatProjectSize,
  slugifyProjectTitle,
  type StudioArchivePayload
} from '../../pages/studio/studioArchiveIo';
import { generateMapId } from '../../routes/studioRouting';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { IconFolder } from '../../design-system/studio/icons';
import { ProjectSnapshotsTab, SavedProjectsTab } from './StudioProjectManagerTabs';

export interface StudioProjectManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string | null;
  title: string;
  slug: string;
  versionNumber: string;
  saveVersion?: number;
  publishVersion?: string | null;
  gameId?: string | null;
  description: string;
  objectCount: number;
  onUpdateMeta: (patch: { title?: string; slug?: string; versionNumber?: string; description?: string }) => void;
  onSaveNow: () => Promise<void>;
  onSaveSnapshot: (label?: string) => Promise<void>;
  onSaveAsCopy: () => Promise<string | null>;
  onRestoreArchive: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onImportFile: () => void;
  onExportFile: () => void;
  onOpenProject?: (projectId: string) => void;
}

type ManagerTab = 'info' | 'snapshots' | 'projects';

const fieldClass =
  'w-full px-3 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border/80 text-xs text-studio-text focus:outline-none focus:border-studio-accent transition-studio-transform duration-fast ease-studio-out';

export const StudioProjectManagerModal: React.FC<StudioProjectManagerModalProps> = ({
  isOpen, onClose, projectId, title, slug, versionNumber, saveVersion, publishVersion, gameId, description, objectCount,
  onUpdateMeta, onSaveNow, onSaveSnapshot, onSaveAsCopy, onRestoreArchive,
  onImportFile, onExportFile, onOpenProject
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<ManagerTab>('info');
  const [snapLabel, setSnapLabel] = useState('');
  const [snapshots, setSnapshots] = useState<StudioProjectSnapshot[]>([]);
  const [projects, setProjects] = useState<LocalStudioProject[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const autosaveEnabled = useStudioPreferences((s) => s.autosaveEnabled);
  const autosaveIntervalSec = useStudioPreferences((s) => s.autosaveIntervalSec);

  const refresh = useCallback(async () => {
    const all = await listLocalProjects();
    setProjects(all);
    if (projectId) {
      const current = await getLocalProject(projectId);
      setSnapshots(current?.snapshots ?? []);
    }
  }, [projectId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      setStatus(null);
      setConfirmDeleteId(null);
      void refresh();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, refresh]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOut = false;
    const onDown = (e: PointerEvent) => { downOut = isOutside(e); };
    const onUp = (e: PointerEvent) => { if (downOut && isOutside(e)) dialog.close(); };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!isOpen) return null;

  const currentProject = projects.find((p) => p.id === projectId);

  const handleCreateSnapshot = async () => {
    await onSaveSnapshot(snapLabel);
    setSnapLabel('');
    setStatus('Checkpoint saved');
    await refresh();
  };
  const handleRestore = (snap: StudioProjectSnapshot) => { onRestoreArchive(snap.archive); setStatus(`Restored "${snap.label}"`); };
  const handleDeleteSnap = async (snapId: string) => { if (projectId) { await deleteProjectSnapshot(projectId, snapId); await refresh(); } };
  const handleDuplicate = async (id: string) => {
    const copy = await duplicateLocalProject(id, generateMapId());
    if (copy) { setStatus(`Duplicated as "${copy.title}"`); await refresh(); }
  };
  const handleDeleteProject = async (id: string) => {
    await deleteLocalProject(id);
    setConfirmDeleteId(null);
    setStatus('Project deleted from local storage');
    await refresh();
  };
  const handleExportItem = async (proj: LocalStudioProject) => {
    await exportStudioProjectFile(proj.archive, () => undefined);
    setStatus(`Exported ${proj.slug}.mochi`);
  };

  const navItems: { id: ManagerTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'info', label: 'Project Info', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'snapshots', label: 'Snapshots', count: snapshots.length, icon: <History className="w-4 h-4" /> },
    { id: 'projects', label: 'Saved Projects', count: projects.length, icon: <FolderOpen className="w-4 h-4" /> }
  ];

  return (
    <dialog ref={dialogRef} {...({ closedby: 'any' } as Record<string, string>)} data-testid="project-manager-modal" aria-labelledby={titleId} onClose={onClose} className="studio-dialog">
      <div className="flex flex-col max-h-[84vh]">
        <header className="flex items-center justify-between gap-3 px-4 py-3 bg-studio-ribbon border-b border-studio-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-studio-accent/18 border border-studio-accent/40 flex items-center justify-center shrink-0">
              <IconFolder className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id={titleId} className="text-sm font-bold text-studio-text truncate">Project File Manager</h2>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-studio-card border border-studio-border/80 text-studio-muted shrink-0">
                  {getProjectStorageLabel()}
                </span>
              </div>
              <p className="text-[11px] text-studio-muted truncate">
                {title} &middot; Save #{saveVersion ?? currentProject?.saveVersion ?? 1} &middot; Game v{versionNumber} &middot; {publishVersion ?? currentProject?.publishVersion ? `Live v${publishVersion ?? currentProject?.publishVersion}` : 'Unpublished'} &middot; {autosaveEnabled ? `Auto-save ${autosaveIntervalSec}s` : 'Auto-save off'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-studio-muted hover:text-studio-text hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          <nav className="sm:w-48 shrink-0 p-2 border-b sm:border-b-0 sm:border-e border-studio-border/70 bg-studio-surface/65 flex sm:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--studio-radius-control)] border text-xs transition-studio-transform duration-fast ease-studio-out shrink-0 ${
                    active
                      ? 'border-studio-accent/55 bg-studio-accent/16 text-studio-text font-semibold shadow-sm'
                      : 'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={active ? 'text-studio-accent' : 'text-studio-muted'}>{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="px-1.5 py-[1px] rounded-full bg-studio-bg text-[10px] text-studio-muted tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-3 text-xs">
            {status && (
              <div className="px-3 py-1.5 rounded-lg bg-studio-success/14 border border-studio-success/40 text-xs font-medium text-studio-success">
                {status}
              </div>
            )}

            {tab === 'info' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl bg-studio-surface/75 border border-studio-border/60">
                    <div className="text-[11px] text-studio-muted">Scene Objects</div>
                    <div className="text-sm font-bold text-studio-text tabular-nums mt-0.5">{objectCount} parts</div>
                  </div>
                  <div className="p-3 rounded-xl bg-studio-surface/75 border border-studio-border/60">
                    <div className="text-[11px] text-studio-muted">Archive Size</div>
                    <div className="text-sm font-bold text-studio-text tabular-nums mt-0.5">{formatProjectSize(currentProject?.sizeBytes ?? 0)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-studio-surface/75 border border-studio-border/60">
                    <div className="text-[11px] text-studio-muted">Checkpoints</div>
                    <div className="text-sm font-bold text-studio-text tabular-nums mt-0.5">{snapshots.length} saved</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-studio-surface/65 border border-studio-border/60 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-medium text-studio-muted">Project Title</span>
                      <input value={title} onChange={(e) => onUpdateMeta({ title: e.target.value, slug: slugifyProjectTitle(e.target.value) })} className={fieldClass} />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-medium text-studio-muted">File Slug (.mochi)</span>
                      <input value={slug} onChange={(e) => onUpdateMeta({ slug: slugifyProjectTitle(e.target.value) })} className={`${fieldClass} font-mono`} />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-medium text-studio-muted">Game Version</span>
                      <input value={versionNumber} onChange={(e) => onUpdateMeta({ versionNumber: e.target.value })} className={`${fieldClass} tabular-nums`} />
                    </label>
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="text-[11px] font-medium text-studio-muted">Description</span>
                      <input value={description} onChange={(e) => onUpdateMeta({ description: e.target.value })} className={fieldClass} />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-studio-muted">
                    <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border font-mono">Save #{saveVersion ?? currentProject?.saveVersion ?? 1}</span>
                    <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border font-mono">{publishVersion ?? currentProject?.publishVersion ? `Published v${publishVersion ?? currentProject?.publishVersion}` : 'Unpublished'}</span>
                    {(gameId ?? currentProject?.gameId) && <span className="px-2 py-0.5 rounded bg-studio-bg border border-studio-border font-mono truncate max-w-[180px]">Game ID: {gameId ?? currentProject?.gameId}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => void onSaveNow().then(() => { setStatus('Saved project'); return refresh(); })} className="px-3.5 py-2 rounded-lg bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent font-semibold inline-flex items-center gap-1.5 transition-studio-transform duration-fast ease-studio-out shadow-sm">
                    <Save className="w-3.5 h-3.5" /> Save Now
                  </button>
                  <button type="button" onClick={() => void onSaveAsCopy().then(() => { setStatus('Created duplicate copy'); return refresh(); })} className="px-3 py-2 rounded-lg bg-studio-card border border-studio-border/80 text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5 font-medium transition-studio-transform duration-fast ease-studio-out">
                    <Copy className="w-3.5 h-3.5" /> Save As Copy
                  </button>
                  <button type="button" onClick={onExportFile} className="px-3 py-2 rounded-lg bg-studio-card border border-studio-border/80 text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5 font-medium transition-studio-transform duration-fast ease-studio-out">
                    <Download className="w-3.5 h-3.5" /> Export .mochi
                  </button>
                  <button type="button" onClick={onImportFile} className="px-3 py-2 rounded-lg bg-studio-card border border-studio-border/80 text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5 font-medium transition-studio-transform duration-fast ease-studio-out">
                    <Upload className="w-3.5 h-3.5" /> Import .mochi
                  </button>
                </div>
              </div>
            )}

            {tab === 'snapshots' && (
              <ProjectSnapshotsTab snapshots={snapshots} snapLabel={snapLabel} onSnapLabel={setSnapLabel} onCreateSnapshot={() => void handleCreateSnapshot()} onRestore={handleRestore} onDelete={(id) => void handleDeleteSnap(id)} />
            )}

            {tab === 'projects' && (
              <SavedProjectsTab projects={projects} currentProjectId={projectId} confirmDeleteId={confirmDeleteId} onConfirmDelete={setConfirmDeleteId} onOpenProject={onOpenProject ? (id) => { onOpenProject(id); onClose(); } : undefined} onDuplicate={(id) => void handleDuplicate(id)} onExport={(proj) => void handleExportItem(proj)} onDelete={(id) => void handleDeleteProject(id)} />
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
};
