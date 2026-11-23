// In-editor Project File Manager modal: edit project metadata, create/restore
// version snapshots (checkpoints), switch projects, import/export `.mochi` files.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy, Download, FolderOpen, HardDrive, History, RotateCcw, Save, Trash2, Upload, X
} from 'lucide-react';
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

export interface StudioProjectManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string | null;
  title: string;
  slug: string;
  versionNumber: string;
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

export const StudioProjectManagerModal: React.FC<StudioProjectManagerModalProps> = ({
  isOpen, onClose, projectId, title, slug, versionNumber, description, objectCount,
  onUpdateMeta, onSaveNow, onSaveSnapshot, onSaveAsCopy, onRestoreArchive,
  onImportFile, onExportFile, onOpenProject
}) => {
  const [tab, setTab] = useState<ManagerTab>('info');
  const [snapLabel, setSnapLabel] = useState('');
  const [snapshots, setSnapshots] = useState<StudioProjectSnapshot[]>([]);
  const [projects, setProjects] = useState<LocalStudioProject[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const all = await listLocalProjects();
    setProjects(all);
    if (projectId) {
      const current = await getLocalProject(projectId);
      setSnapshots(current?.snapshots ?? []);
    }
  }, [projectId]);

  useEffect(() => {
    if (isOpen) {
      setStatus(null);
      setConfirmDeleteId(null);
      void refresh();
    }
  }, [isOpen, refresh]);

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

  return (
    <div
      data-testid="project-manager-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl rounded-xl bg-studio-panel border border-studio-border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="flex items-center justify-between px-4 py-3 bg-studio-ribbon border-b border-studio-border">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-studio-accent" />
            <h3 className="text-sm font-bold text-studio-text">Project File Manager</h3>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-studio-card border border-studio-border text-studio-muted">
              {getProjectStorageLabel()}
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded text-studio-muted hover:text-studio-text hover:bg-studio-card">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-4 pt-2 border-b border-studio-border bg-studio-surface">
          {([
            { id: 'info', label: 'Project Info' },
            { id: 'snapshots', label: `Snapshots (${snapshots.length})` },
            { id: 'projects', label: `Saved Projects (${projects.length})` }
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-md border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-studio-accent text-studio-text bg-studio-panel'
                  : 'border-transparent text-studio-muted hover:text-studio-text'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {status && <p className="text-[11px] font-mono text-studio-success">{status}</p>}

          {tab === 'info' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[10px] font-mono uppercase text-studio-muted">Project Title</span>
                  <input value={title} onChange={(e) => onUpdateMeta({ title: e.target.value, slug: slugifyProjectTitle(e.target.value) })} className="w-full px-2.5 py-1.5 rounded bg-studio-bg border border-studio-border text-studio-text" />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[10px] font-mono uppercase text-studio-muted">File Slug (.mochi)</span>
                  <input value={slug} onChange={(e) => onUpdateMeta({ slug: slugifyProjectTitle(e.target.value) })} className="w-full px-2.5 py-1.5 rounded bg-studio-bg border border-studio-border font-mono text-studio-text" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[10px] font-mono uppercase text-studio-muted">Version</span>
                  <input value={versionNumber} onChange={(e) => onUpdateMeta({ versionNumber: e.target.value })} className="w-full px-2.5 py-1.5 rounded bg-studio-bg border border-studio-border font-mono text-studio-text" />
                </label>
                <div className="p-2 rounded bg-studio-card border border-studio-border">
                  <div className="text-[10px] font-mono text-studio-muted">Objects</div>
                  <div className="text-sm font-bold text-studio-text">{objectCount} parts</div>
                </div>
                <div className="p-2 rounded bg-studio-card border border-studio-border">
                  <div className="text-[10px] font-mono text-studio-muted">Archive Size</div>
                  <div className="text-sm font-bold text-studio-text">{formatProjectSize(currentProject?.sizeBytes ?? 0)}</div>
                </div>
              </div>
              <label className="space-y-1 block">
                <span className="text-[10px] font-mono uppercase text-studio-muted">Description</span>
                <textarea rows={2} value={description} onChange={(e) => onUpdateMeta({ description: e.target.value })} className="w-full px-2.5 py-1.5 rounded bg-studio-bg border border-studio-border text-studio-text" />
              </label>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-studio-border">
                <button type="button" onClick={() => void onSaveNow().then(() => { setStatus('Saved project'); return refresh(); })} className="px-3 py-1.5 rounded bg-studio-accent text-studio-on-accent font-semibold inline-flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5" /> Save Now
                </button>
                <button type="button" onClick={() => void onSaveAsCopy().then(() => { setStatus('Created duplicate copy'); return refresh(); })} className="px-3 py-1.5 rounded bg-studio-card border border-studio-border text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5" /> Save As Copy
                </button>
                <button type="button" onClick={onExportFile} className="px-3 py-1.5 rounded bg-studio-card border border-studio-border text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Export .mochi
                </button>
                <button type="button" onClick={onImportFile} className="px-3 py-1.5 rounded bg-studio-card border border-studio-border text-studio-text hover:border-studio-accent inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> Import .mochi
                </button>
              </div>
            </div>
          )}

          {tab === 'snapshots' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder="Checkpoint name (e.g. Before water sculpt)..."
                  className="flex-1 px-2.5 py-1.5 rounded bg-studio-bg border border-studio-border text-studio-text"
                />
                <button type="button" onClick={() => void handleCreateSnapshot()} className="px-3 py-1.5 rounded bg-studio-accent text-studio-on-accent font-semibold inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" /> Save Checkpoint
                </button>
              </div>
              {snapshots.length === 0 ? (
                <p className="text-studio-muted text-center py-6">No checkpoints yet. Save one before major edits to roll back anytime.</p>
              ) : (
                <div className="space-y-1.5">
                  {snapshots.map((snap) => (
                    <div key={snap.id} className="p-2.5 rounded bg-studio-card border border-studio-border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-studio-text truncate">{snap.label}</div>
                        <div className="text-[10px] font-mono text-studio-muted">
                          {new Date(snap.createdAt).toLocaleString()} · {snap.objectCount} parts
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => handleRestore(snap)} className="px-2.5 py-1 rounded bg-studio-accent/20 border border-studio-accent/50 text-studio-text font-semibold inline-flex items-center gap-1">
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                        <button type="button" onClick={() => void handleDeleteSnap(snap.id)} aria-label="Delete snapshot" className="p-1.5 rounded bg-studio-bg border border-studio-border text-studio-danger">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'projects' && (
            <div className="space-y-1.5">
              {projects.length === 0 ? (
                <p className="text-studio-muted text-center py-6">No local projects saved yet.</p>
              ) : (
                projects.map((proj) => (
                  <div key={proj.id} className="p-2.5 rounded bg-studio-card border border-studio-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-studio-text truncate">{proj.title}</span>
                        {proj.id === projectId && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-studio-accent/20 text-studio-accent">Current</span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-studio-muted">
                        {proj.objectCount} parts · {formatProjectSize(proj.sizeBytes)} · {new Date(proj.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenProject && proj.id !== projectId && (
                        <button type="button" onClick={() => { onOpenProject(proj.id); onClose(); }} className="px-2 py-1 rounded bg-studio-accent text-studio-on-accent font-semibold inline-flex items-center gap-1">
                          <FolderOpen className="w-3 h-3" /> Open
                        </button>
                      )}
                      <button type="button" onClick={() => void handleDuplicate(proj.id)} title="Duplicate" className="p-1.5 rounded bg-studio-bg border border-studio-border text-studio-text">
                        <Copy className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => void handleExportItem(proj)} title="Export .mochi" className="p-1.5 rounded bg-studio-bg border border-studio-border text-studio-text">
                        <Download className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === proj.id ? (
                        <button type="button" onClick={() => void handleDeleteProject(proj.id)} className="px-2 py-1 rounded bg-studio-danger text-white font-bold text-[10px]">
                          Confirm
                        </button>
                      ) : (
                        <button type="button" onClick={() => setConfirmDeleteId(proj.id)} title="Delete" className="p-1.5 rounded bg-studio-bg border border-studio-border text-studio-danger">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
