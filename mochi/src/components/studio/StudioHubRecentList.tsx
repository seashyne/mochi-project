// Modular Recent Projects & Drafts List Component for Mochi Studio Experience Hub.
// Supports both modern Card Grid and dense Pro List views with inline rename,
// duplicate, `.mochi` export, delete confirmation, and 1-click Open.

import React, { useState } from 'react';
import { Check, Copy, Download, Pencil, Trash2, X } from 'lucide-react';
import type { StudioProjectDraft } from '../../api/studioDrafts';
import { useI18n } from '../../i18n/context';
import { formatProjectSize } from '../../pages/studio/studioArchiveIo';
import type { HubViewMode } from '../../store/useStudioPreferences';
import { IconFolder } from '../../design-system/studio/icons';

export interface StudioHubRecentListProps {
  drafts: StudioProjectDraft[];
  viewMode?: HubViewMode;
  isLoading: boolean;
  error: string | null;
  onEditDraft: (draftId: string) => void;
  onRetry?: () => void;
  onCreateNew?: () => void;
  onRenameDraft?: (draft: StudioProjectDraft, nextTitle: string) => void;
  onDuplicateDraft?: (draft: StudioProjectDraft) => void;
  onExportDraft?: (draft: StudioProjectDraft) => void;
  onDeleteDraft?: (draft: StudioProjectDraft) => void;
}

function formatUpdatedTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return dateString;
  }
}

export const StudioHubRecentList: React.FC<StudioHubRecentListProps> = ({
  drafts, viewMode = 'grid', isLoading, error, onEditDraft, onRetry, onCreateNew,
  onRenameDraft, onDuplicateDraft, onExportDraft, onDeleteDraft
}) => {
  const { t } = useI18n();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (error && drafts.length === 0) {
    return (
      <div data-testid="drafts-error-state" className="p-6 rounded-xl bg-studio-panel border border-studio-danger/30 text-center">
        <p className="text-studio-danger text-sm font-medium mb-1">Failed to load recent experiences</p>
        <p className="text-studio-muted text-xs mb-4 leading-relaxed">{error}</p>
        {onRetry && (
          <button type="button" data-testid="drafts-retry-btn" onClick={onRetry} className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-studio-panel hover:bg-studio-card border border-studio-border text-studio-text transition-studio-transform duration-fast ease-studio-out">
            Retry
          </button>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div data-testid="drafts-loading-state" className="studio-project-grid grid gap-4">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-28 rounded-xl bg-studio-panel/60 border border-studio-border/50 animate-pulse p-4 flex flex-col justify-between">
            <div className="h-4 bg-studio-border/60 rounded w-2/3" />
            <div className="h-3 bg-studio-border/40 rounded w-1/3" />
          </div>
        ))}
      </div>
    );
  }

  if (drafts.length === 0) {
    return (
      <div data-testid="drafts-empty-state" className="p-8 rounded-xl bg-studio-panel border border-studio-border text-center">
        <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-studio-surface border border-studio-border flex items-center justify-center">
          <IconFolder className="w-6 h-6" />
        </div>
        <h4 className="text-studio-text font-semibold text-sm">No saved experiences yet</h4>
        <p className="text-studio-muted text-xs mt-1 mb-4 max-w-sm mx-auto leading-relaxed">
          Create your first 3D experience from a starter template above, import a .mochi file, or start from a blank canvas.
        </p>
        {onCreateNew && (
          <button type="button" data-testid="create-first-experience-btn" onClick={onCreateNew} className="px-4 py-2 rounded-lg text-xs font-semibold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent transition-studio-transform duration-fast ease-studio-out shadow-sm">
            Create First Experience
          </button>
        )}
      </div>
    );
  }

  const renderActions = (draft: StudioProjectDraft) => {
    const isConfirmingDelete = confirmDeleteId === draft.id;
    const iconBtn = 'p-1.5 rounded-lg bg-studio-surface hover:bg-studio-bg border border-studio-border/70 text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out';
    return (
      <div className="flex items-center gap-1 shrink-0">
        {onRenameDraft && (
          <button type="button" title="Rename project" aria-label={`Rename ${draft.title}`} onClick={() => { setRenamingId(draft.id); setRenameValue(draft.title || ''); }} className={iconBtn}>
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
        {onDuplicateDraft && (
          <button type="button" title="Duplicate project" aria-label={`Duplicate ${draft.title}`} onClick={() => onDuplicateDraft(draft)} className={iconBtn}>
            <Copy className="w-3.5 h-3.5" />
          </button>
        )}
        {onExportDraft && (
          <button type="button" title="Export .mochi file" aria-label={`Export ${draft.title}`} onClick={() => onExportDraft(draft)} className={iconBtn}>
            <Download className="w-3.5 h-3.5" />
          </button>
        )}
        {onDeleteDraft && (
          isConfirmingDelete ? (
            <button type="button" onClick={() => { onDeleteDraft(draft); setConfirmDeleteId(null); }} className="px-2 py-1 rounded-lg bg-studio-danger text-studio-on-accent text-[11px] font-bold">
              Confirm?
            </button>
          ) : (
            <button type="button" title="Delete project" aria-label={`Delete ${draft.title}`} onClick={() => setConfirmDeleteId(draft.id)} className="p-1.5 rounded-lg bg-studio-surface hover:bg-studio-danger/15 border border-studio-border/70 text-studio-danger transition-studio-transform duration-fast ease-studio-out">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>
    );
  };

  const renderTitle = (draft: StudioProjectDraft) =>
    renamingId === draft.id ? (
      <div className="flex items-center gap-1 flex-1 min-w-0">
        <input
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { onRenameDraft?.(draft, renameValue); setRenamingId(null); }
            if (e.key === 'Escape') setRenamingId(null);
          }}
          className="flex-1 min-w-0 px-2 py-0.5 rounded bg-studio-bg border border-studio-accent text-xs text-studio-text"
          autoFocus
        />
        <button type="button" aria-label="Save title" onClick={() => { onRenameDraft?.(draft, renameValue); setRenamingId(null); }} className="p-1 rounded bg-studio-accent text-studio-on-accent">
          <Check className="w-3 h-3" />
        </button>
        <button type="button" aria-label="Cancel rename" onClick={() => setRenamingId(null)} className="p-1 rounded bg-studio-surface text-studio-muted">
          <X className="w-3 h-3" />
        </button>
      </div>
    ) : (
      <h4 className="text-studio-text font-semibold text-sm group-hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out truncate">
        {draft.title || 'Untitled Experience'}
      </h4>
    );

  if (viewMode === 'list') {
    return (
      <div data-testid="drafts-grid" className="space-y-2">
        {drafts.map((draft) => {
          const sourceLabel = draft.storageSource === 'synced' ? 'Synced' : draft.storageSource === 'local' ? 'Local' : draft.storageSource === 'cloud' ? 'Cloud' : null;
          return (
            <div key={draft.id} data-testid={`draft-card-${draft.id}`} className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-studio-panel hover:bg-studio-card border border-studio-border/80 hover:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {draft.thumbnailUrl ? (
                  <img src={draft.thumbnailUrl} alt={draft.title} className="w-12 h-8 rounded-md object-cover border border-studio-border/60 shrink-0" loading="lazy" />
                ) : (
                  <span className="w-10 h-8 rounded-lg bg-studio-surface border border-studio-border/70 flex items-center justify-center shrink-0">
                    <IconFolder className="w-4 h-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderTitle(draft)}
                    {sourceLabel && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-studio-accent/15 text-studio-accent shrink-0">
                        {sourceLabel}
                      </span>
                    )}
                    {draft.accessRole && draft.accessRole !== 'owner' && (
                      <span data-testid={`draft-shared-badge-${draft.id}`} className="studio-chip-success text-[10px] px-1.5 py-0.5 shrink-0">
                        {t.team.sharedBadge} - {draft.accessRole === 'viewer' ? t.team.roleViewer : t.team.roleEditor}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-studio-muted tabular-nums truncate">
                    {`Updated: ${formatUpdatedTime(draft.updatedAt || draft.createdAt)}`}
                    {typeof draft.objectCount === 'number' && ` • ${draft.objectCount} parts`}
                    {typeof draft.sizeBytes === 'number' && draft.sizeBytes > 0 && ` • ${formatProjectSize(draft.sizeBytes)}`}
                    {draft.versionNumber && ` • v${draft.versionNumber}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {renderActions(draft)}
                <button type="button" data-testid={`edit-draft-btn-${draft.id}`} onClick={() => onEditDraft(draft.id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-studio-accent text-studio-on-accent hover:bg-studio-accent/90 transition-studio-transform duration-fast ease-studio-out">
                  Edit
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div data-testid="drafts-grid" className="studio-project-grid grid gap-4">
      {drafts.map((draft) => {
        const sourceLabel = draft.storageSource === 'synced' ? 'Synced' : draft.storageSource === 'local' ? 'Local' : draft.storageSource === 'cloud' ? 'Cloud' : null;
        return (
          <div key={draft.id} data-testid={`draft-card-${draft.id}`} className="studio-project-card group flex flex-col justify-between bg-studio-panel hover:bg-studio-card border border-studio-border/80 hover:border-studio-accent/70 rounded-xl p-4 transition-studio-transform duration-fast ease-studio-out duration-fast shadow-sm">
            <div>
              {draft.thumbnailUrl && (
                <div className="mb-3 -mx-1 -mt-1 rounded-lg overflow-hidden border border-studio-border/60 bg-studio-bg aspect-video">
                  <img src={draft.thumbnailUrl} alt={draft.title} className="w-full h-full object-cover" loading="lazy" />
                </div>
              )}
              <div className="flex items-start justify-between gap-2">
                {renderTitle(draft)}
                <div className="flex items-center gap-1 shrink-0">
                  {sourceLabel && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-studio-accent/15 text-studio-accent">
                      {sourceLabel}
                    </span>
                  )}
                  {draft.isAutosave && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-studio-surface text-studio-muted border border-studio-border/70">
                      Autosave
                    </span>
                  )}
                  {draft.accessRole && draft.accessRole !== 'owner' && (
                    <span data-testid={`draft-shared-badge-${draft.id}`} className="studio-chip-success text-[10px] px-1.5 py-0.5">
                      {t.team.sharedBadge} - {draft.accessRole === 'viewer' ? t.team.roleViewer : t.team.roleEditor}
                    </span>
                  )}
                </div>
              </div>

              {draft.description && (
                <p className="text-studio-muted text-xs mt-1 line-clamp-2 leading-relaxed">{draft.description}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px] text-studio-muted tabular-nums">
                <span>{`Updated: ${formatUpdatedTime(draft.updatedAt || draft.createdAt)}`}</span>
                {typeof draft.objectCount === 'number' && <span>{`• ${draft.objectCount} parts`}</span>}
                {typeof draft.sizeBytes === 'number' && draft.sizeBytes > 0 && (
                  <span>{`• ${formatProjectSize(draft.sizeBytes)}`}</span>
                )}
                {draft.versionNumber && <span>{`• v${draft.versionNumber}`}</span>}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-studio-border/50 flex items-center justify-between gap-2">
              {renderActions(draft)}
              <button
                type="button"
                data-testid={`edit-draft-btn-${draft.id}`}
                onClick={() => onEditDraft(draft.id)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-studio-surface hover:bg-studio-accent hover:text-studio-on-accent text-studio-text border border-studio-border hover:border-studio-accent transition-studio-transform duration-fast ease-studio-out shadow-sm"
              >
                Edit
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
