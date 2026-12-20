// Context menu shown when right-clicking blank Explorer space instead of letting browser menu open.
import React, { useRef } from 'react';
import { Box, ChevronsDownUp, ChevronsUpDown, ClipboardPaste, Code2, FolderPlus, Layers, Search } from 'lucide-react';
import type { StudioObjectType } from '@/engine/studio/types';
import { clampMenuPosition } from './StudioExplorerServiceMenu';
import { useMenuNavigation } from './useMenuNavigation';

export interface StudioExplorerBgMenuProps {
  x: number;
  y: number;
  canPaste: boolean;
  onClose: () => void;
  onOpenInsertPicker: () => void;
  onInsertQuick: (type: StudioObjectType) => void;
  onPasteIntoWorkspace?: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onSelectAll?: () => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[5px] text-[12px] text-studio-text hover:bg-studio-accent/20 focus:bg-studio-accent/20 focus:outline-none transition-studio-transform duration-fast ease-studio-out text-start';

export const StudioExplorerBgMenu: React.FC<StudioExplorerBgMenuProps> = ({
  x, y, canPaste, onClose, onOpenInsertPicker, onInsertQuick,
  onPasteIntoWorkspace, onExpandAll, onCollapseAll, onSelectAll
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useMenuNavigation(rootRef, onClose);
  const pos = clampMenuPosition(x, y, 216, 260);

  const run = (fn: () => void) => () => { fn(); onClose(); };

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label="Explorer workspace actions"
      {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
      style={pos}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[216px] p-1 rounded-lg bg-studio-panel border border-studio-border/80 shadow-2xl"
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted">
        Explorer Workspace
      </div>
      <button type="button" role="menuitem" className={`${ITEM} font-medium text-studio-accent`} onClick={run(onOpenInsertPicker)}>
        <Search className="w-3.5 h-3.5 shrink-0" />
        <span>Insert Object...</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+I</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertQuick('block'))}>
        <Box className="w-3.5 h-3.5 text-studio-accent shrink-0" />
        <span>Insert Part</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertQuick('folder'))}>
        <FolderPlus className="w-3.5 h-3.5 text-studio-warning shrink-0" />
        <span>Insert Folder</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertQuick('script'))}>
        <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
        <span>Insert Script</span>
      </button>
      <hr className="my-1 border-studio-border/60" />
      {onPasteIntoWorkspace && (
        <button
          type="button"
          role="menuitem"
          disabled={!canPaste}
          onClick={run(onPasteIntoWorkspace)}
          className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Paste into Workspace</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
        </button>
      )}
      {onSelectAll && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(onSelectAll)}>
          <Layers className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Select All</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+A</span>
        </button>
      )}
      <button type="button" role="menuitem" className={ITEM} onClick={run(onExpandAll)}>
        <ChevronsUpDown className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Expand All Services</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={run(onCollapseAll)}>
        <ChevronsDownUp className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Collapse All Services</span>
      </button>
    </div>
  );
};
