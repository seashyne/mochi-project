// Explorer context menu: the per-row actions a scene editor puts behind a right
// click. Positioned at the cursor and closed by the parent on any selection.

import React, { useEffect, useRef } from 'react';
import { Armchair, Box, Car, ClipboardPaste, Copy, Crosshair, FolderPlus, PencilLine, Scissors, Sparkles, Trash2, Unlink, Wrench, Zap } from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { clampMenuPosition } from './StudioExplorerServiceMenu';

export interface StudioExplorerContextMenuProps {
  object: StudioObject;
  /** Viewport coordinates of the click that opened the menu. */
  x: number;
  y: number;
  onClose: () => void;
  onRename: (id: string) => void;
  onCut?: (id: string) => void;
  onCopy?: (id: string) => void;
  onPaste?: () => void;
  canPaste?: boolean;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onFocus: (id: string) => void;
  onGroup?: (id: string) => void;
  onUngroup?: (id: string) => void;
  onInsertChild?: (parentId: string, type: StudioObjectType) => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2 py-1 rounded-[3px] text-[11px] text-studio-text hover:bg-studio-accent/20 transition-colors';

export const StudioExplorerContextMenu: React.FC<StudioExplorerContextMenuProps> = ({
  object,
  x,
  y,
  onClose,
  onRename,
  onCut,
  onCopy,
  onPaste,
  canPaste = false,
  onDuplicate,
  onDelete,
  onFocus,
  onGroup,
  onUngroup,
  onInsertChild
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const pos = clampMenuPosition(x, y, 192, 340);

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={`Actions for ${object.name}`}
      style={pos}
      className="fixed z-50 w-48 py-1 rounded-md bg-studio-panel border border-studio-border shadow-xl"
    >
      <div className="px-2 py-1 text-[9px] font-mono uppercase tracking-wider text-studio-muted truncate border-b border-studio-border/60 mb-0.5">
        {object.name}
      </div>
      {onInsertChild && (
        <>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'block'))}>
            <Box className="w-3 h-3 text-studio-accent" />
            <span>Insert Child Part</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'folder'))}>
            <FolderPlus className="w-3 h-3 text-studio-warning" />
            <span>Insert Child Folder</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'proximity_prompt'))}>
            <Zap className="w-3 h-3 text-studio-warning" />
            <span>Insert ProximityPrompt</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'highlight'))}>
            <Sparkles className="w-3 h-3 text-studio-info" />
            <span>Insert Highlight</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'billboard_gui'))}>
            <Box className="w-3 h-3 text-studio-violet" />
            <span>Insert BillboardGui</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'surface_gui'))}>
            <Box className="w-3 h-3 text-studio-info" />
            <span>Insert SurfaceGui</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'tool'))}>
            <Wrench className="w-3 h-3 text-studio-success" />
            <span>Insert Tool</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'seat'))}>
            <Armchair className="w-3 h-3 text-studio-info" />
            <span>Insert Seat</span>
          </button>
          <button type="button" className={ITEM} onClick={run(() => onInsertChild(object.id, 'vehicle_seat'))}>
            <Car className="w-3 h-3 text-studio-accent" />
            <span>Insert VehicleSeat</span>
          </button>
          <div className="my-1 h-px bg-studio-border" />
        </>
      )}
      <button type="button" className={ITEM} onClick={run(() => onRename(object.id))}>
        <PencilLine className="w-3 h-3 text-studio-muted" />
        <span>Rename</span>
        <span className="ml-auto font-mono text-[9px] text-studio-muted">F2</span>
      </button>
      {onCut && (
        <button type="button" className={ITEM} onClick={run(() => onCut(object.id))}>
          <Scissors className="w-3 h-3 text-studio-muted" />
          <span>Cut</span>
          <span className="ml-auto font-mono text-[9px] text-studio-muted">Ctrl+X</span>
        </button>
      )}
      {onCopy && (
        <button type="button" className={ITEM} onClick={run(() => onCopy(object.id))}>
          <Copy className="w-3 h-3 text-studio-muted" />
          <span>Copy</span>
          <span className="ml-auto font-mono text-[9px] text-studio-muted">Ctrl+C</span>
        </button>
      )}
      {onPaste && (
        <button
          type="button"
          disabled={!canPaste}
          onClick={run(onPaste)}
          className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
        >
          <ClipboardPaste className="w-3 h-3 text-studio-muted" />
          <span>Paste</span>
          <span className="ml-auto font-mono text-[9px] text-studio-muted">Ctrl+V</span>
        </button>
      )}
      <button type="button" className={ITEM} onClick={run(() => onDuplicate(object.id))}>
        <Copy className="w-3 h-3 text-studio-muted" />
        <span>Duplicate</span>
        <span className="ml-auto font-mono text-[9px] text-studio-muted">Ctrl+D</span>
      </button>
      <button type="button" className={ITEM} onClick={run(() => onFocus(object.id))}>
        <Crosshair className="w-3 h-3 text-studio-muted" />
        <span>Focus</span>
        <span className="ml-auto font-mono text-[9px] text-studio-muted">F</span>
      </button>
      {onGroup && object.type !== 'model' && (
        <button type="button" className={ITEM} onClick={run(() => onGroup(object.id))}>
          <FolderPlus className="w-3 h-3 text-studio-info" />
          <span>Group into model</span>
        </button>
      )}
      {onUngroup && object.type === 'model' && (
        <button type="button" className={ITEM} onClick={run(() => onUngroup(object.id))}>
          <Unlink className="w-3 h-3 text-studio-warning" />
          <span>Ungroup</span>
        </button>
      )}
      <div className="my-1 h-px bg-studio-border" />
      <button type="button" className={`${ITEM} hover:text-studio-danger`} onClick={run(() => onDelete(object.id))}>
        <Trash2 className="w-3 h-3" />
        <span>Delete</span>
        <span className="ml-auto font-mono text-[9px] text-studio-muted">Del</span>
      </button>
    </div>
  );
};
