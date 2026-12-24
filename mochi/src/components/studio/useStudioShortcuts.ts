// Hook providing creator shortcuts: Undo (Ctrl+Z), Redo (Ctrl+Y), Select All (Ctrl+A),
// Duplicate (Ctrl+D), Delete (Del/Backspace), Group (Ctrl+G), Anchor (Alt+A)

import { useEffect } from 'react';

export interface StudioShortcutsOptions {
  enabled?: boolean;
  selectedId: string | null;
  selectedIds?: string[];
  onDuplicate?: (ids: string[]) => void;
  onDelete?: (ids: string[]) => void;
  onGroup?: (id: string) => void;
  onToggleAnchor?: (id: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onSelectAll?: () => void;
  onCopy?: (ids: string[]) => void;
  onCut?: (ids: string[]) => void;
  onPaste?: () => void;
  onFocus?: () => void;
  onSave?: () => void;
  onImportProject?: () => void;
  onExportProject?: () => void;
  onPlaytest?: () => void;
  playtestEnabled?: boolean;
  onBrushKey?: (key: '[' | ']' | 'Escape') => void;
}

export function useStudioShortcuts({
  enabled = true,
  selectedId,
  selectedIds,
  onDuplicate,
  onDelete,
  onGroup,
  onToggleAnchor,
  onUndo,
  onRedo,
  onSelectAll,
  onCopy,
  onCut,
  onPaste,
  onFocus,
  onSave,
  onImportProject,
  onExportProject,
  onPlaytest, onBrushKey, playtestEnabled = enabled
}: StudioShortcutsOptions): void {
  useEffect(() => {
    if ((!enabled && !playtestEnabled) || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F5') {
        e.preventDefault();
        if (playtestEnabled && !e.shiftKey && !e.repeat && !document.querySelector('dialog[open]')) onPlaytest?.();
        return;
      }
      if (!enabled || document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }

      const isCtrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const ids = selectedIds && selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];

      if (isCtrl && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        onUndo?.();
      } else if (isCtrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        onRedo?.();
      } else if (isCtrl && key === 'a') {
        e.preventDefault();
        onSelectAll?.();
      } else if (isCtrl && key === 'c') {
        e.preventDefault();
        if (ids.length > 0) onCopy?.(ids);
      } else if (isCtrl && key === 'x') {
        e.preventDefault();
        if (ids.length > 0) onCut?.(ids);
      } else if (isCtrl && key === 'v') {
        e.preventDefault();
        onPaste?.();
      } else if (!isCtrl && !e.altKey && key === 'f') {
        e.preventDefault();
        onFocus?.();
      } else if (isCtrl && key === 'd') {
        e.preventDefault();
        if (ids.length > 0 && onDuplicate) {
          onDuplicate(ids);
        }
      } else if (isCtrl && key === 'g') {
        e.preventDefault();
        if (selectedId && onGroup) {
          onGroup(selectedId);
        }
      } else if (e.altKey && key === 'a') {
        e.preventDefault();
        if (selectedId && onToggleAnchor) {
          onToggleAnchor(selectedId);
        }
      } else if (isCtrl && key === 's' && e.shiftKey) {
        e.preventDefault();
        onExportProject?.();
      } else if (isCtrl && key === 's') {
        e.preventDefault();
        onSave?.();
      } else if (isCtrl && key === 'o') {
        e.preventDefault();
        onImportProject?.();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ids.length > 0 && onDelete) {
          e.preventDefault();
          onDelete(ids);
        }
      }
    };

    const brushKey = (e: KeyboardEvent) => {
      if (!enabled || !onBrushKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key !== '[' && e.key !== ']' && e.key !== 'Escape') return;
      const el = e.target as HTMLElement | null;
      if (el?.isContentEditable || el?.closest?.('textarea, select, input:not([type="range"]), [role="dialog"]')) return;
      if (document.querySelector('dialog[open], [role="menu"]')) return;
      e.preventDefault();
      onBrushKey(e.key);
    };
    window.addEventListener('keydown', brushKey, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', brushKey, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    enabled, playtestEnabled,
    selectedId,
    selectedIds,
    onDuplicate,
    onDelete,
    onGroup,
    onToggleAnchor,
    onUndo,
    onRedo,
    onSelectAll,
    onCopy,
    onCut,
    onPaste,
    onFocus,
    onSave,
    onImportProject,
    onExportProject,
    onPlaytest, onBrushKey
  ]);
}
