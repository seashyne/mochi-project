// Explorer context menu: per-object actions (Insert picker, quick children, Open Script,
// clipboard Paste Into, Lock/Anchor toggles, Group/Ungroup, Rename, Delete) with full keyboard nav.

import React, { useRef } from 'react';
import {
  Anchor,
  Armchair,
  Box,
  Car,
  ClipboardPaste,
  Code2,
  Copy,
  Crosshair,
  FolderPlus,
  Lock,
  PencilLine,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Unlock,
  Wrench,
  Zap
} from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { clampMenuPosition } from './StudioExplorerServiceMenu';
import { useMenuNavigation } from './useMenuNavigation';

export interface StudioExplorerContextMenuProps {
  object: StudioObject;
  selectedCount?: number;
  x: number;
  y: number;
  onClose: () => void;
  onRename: (id: string) => void;
  onCut?: (id: string) => void;
  onCopy?: (id: string) => void;
  onPaste?: () => void;
  onPasteInto?: (parentId: string) => void;
  canPaste?: boolean;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onFocus: (id: string) => void;
  onGroup?: (id: string) => void;
  onUngroup?: (id: string) => void;
  onOpenInsertPicker?: () => void;
  onInsertChild?: (parentId: string, type: StudioObjectType) => void;
  onOpenScript?: (id: string) => void;
  onToggleLock?: (id: string) => void;
  onToggleAnchor?: (id: string) => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1 rounded-[5px] text-[11.5px] text-studio-text hover:bg-studio-accent/20 focus:bg-studio-accent/20 focus:outline-none transition-studio-transform duration-fast ease-studio-out text-start';

export const StudioExplorerContextMenu: React.FC<StudioExplorerContextMenuProps> = ({
  object, selectedCount = 1, x, y, onClose, onRename, onCut, onCopy, onPaste, onPasteInto,
  canPaste = false, onDuplicate, onDelete, onFocus, onGroup, onUngroup,
  onOpenInsertPicker, onInsertChild, onOpenScript, onToggleLock, onToggleAnchor
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useMenuNavigation(rootRef, onClose);
  const countSuffix = selectedCount > 1 ? ` (${selectedCount})` : '';

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const pos = clampMenuPosition(x, y, 224, 460);

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={`Actions for ${object.name}`}
      {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
      style={pos}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[224px] p-1 rounded-lg bg-studio-panel border border-studio-border/80 shadow-2xl max-h-[82vh] overflow-y-auto studio-scroll"
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted truncate border-b border-studio-border/60 mb-1">
        {object.name}{selectedCount > 1 ? ` (+${selectedCount - 1})` : ''}
      </div>

      {onOpenInsertPicker && (
        <button type="button" role="menuitem" className={`${ITEM} font-medium text-studio-accent`} onClick={run(onOpenInsertPicker)}>
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>Insert Object...</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">+</span>
        </button>
      )}

      {onInsertChild && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'script'))}>
            <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert Script</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'block'))}>
            <Box className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Insert Child Part</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'folder'))}>
            <FolderPlus className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert Child Folder</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'proximity_prompt'))}>
            <Zap className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert ProximityPrompt</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'highlight'))}>
            <Sparkles className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert Highlight</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'billboard_gui'))}>
            <Box className="w-3.5 h-3.5 text-studio-violet shrink-0" />
            <span>Insert BillboardGui</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'surface_gui'))}>
            <Box className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert SurfaceGui</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'tool'))}>
            <Wrench className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert Tool</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'seat'))}>
            <Armchair className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert Seat</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertChild(object.id, 'vehicle_seat'))}>
            <Car className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Insert VehicleSeat</span>
          </button>
          <hr className="my-1 border-studio-border/60" />
        </>
      )}

      {onOpenScript && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onOpenScript(object.id))}>
          <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
          <span>Open in Script Editor</span>
        </button>
      )}
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onRename(object.id))}>
        <PencilLine className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Rename</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">F2</span>
      </button>
      {onCut && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onCut(object.id))}>
          <Scissors className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Cut{countSuffix}</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+X</span>
        </button>
      )}
      {onCopy && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onCopy(object.id))}>
          <Copy className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Copy{countSuffix}</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+C</span>
        </button>
      )}
      {(onPaste || onPasteInto) && (
        <button
          type="button"
          role="menuitem"
          disabled={!canPaste}
          onClick={run(() => (onPasteInto ? onPasteInto(object.id) : onPaste?.()))}
          className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>{onPasteInto ? 'Paste Into' : 'Paste'}</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
        </button>
      )}
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onDuplicate(object.id))}>
        <Copy className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Duplicate{countSuffix}</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+D</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onFocus(object.id))}>
        <Crosshair className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Focus</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">F</span>
      </button>
      {onToggleAnchor && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onToggleAnchor(object.id))}>
          <Anchor className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>{object.anchored === false ? 'Anchor' : 'Unanchor'}</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Alt+A</span>
        </button>
      )}
      {onToggleLock && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onToggleLock(object.id))}>
          {object.locked ? <Unlock className="w-3.5 h-3.5 text-studio-warning shrink-0" /> : <Lock className="w-3.5 h-3.5 text-studio-muted shrink-0" />}
          <span>{object.locked ? 'Unlock' : 'Lock'}</span>
        </button>
      )}
      {onGroup && object.type !== 'model' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onGroup(object.id))}>
          <FolderPlus className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>Group into model</span>
        </button>
      )}
      {onUngroup && object.type === 'model' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onUngroup(object.id))}>
          <Unlink className="w-3.5 h-3.5 text-studio-warning shrink-0" />
          <span>Ungroup</span>
        </button>
      )}
      <hr className="my-1 border-studio-border/60" />
      <button type="button" role="menuitem" className={`${ITEM} hover:text-studio-danger`} onClick={run(() => onDelete(object.id))}>
        <Trash2 className="w-3.5 h-3.5 shrink-0" />
        <span>Delete{countSuffix}</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Del</span>
      </button>
    </div>
  );
};
