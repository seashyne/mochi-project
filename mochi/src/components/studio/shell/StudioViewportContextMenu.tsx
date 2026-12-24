// Studio 3D Viewport custom context menu (part actions & empty-canvas actions).
// Triggered on stationary RMB (< 4px drag) on the WebGL canvas; uses semantic --studio-* tokens.

import React, { useRef } from 'react';
import {
  Anchor,
  Box,
  ClipboardPaste,
  Code2,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FolderPlus,
  Grid3x3,
  Layers,
  Lightbulb,
  Lock,
  MapPin,
  Scissors,
  Shield,
  ShieldOff,
  Trash2,
  Unlink,
  Unlock
} from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { clampMenuPosition } from './StudioExplorerServiceMenu';
import { useMenuNavigation } from './useMenuNavigation';

export interface StudioViewportContextMenuProps {
  hitObject: StudioObject | null;
  selectedCount: number;
  x: number;
  y: number;
  canPaste: boolean;
  gridVisible: boolean;
  onClose: () => void;
  onFocus: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onGroup: (id: string) => void;
  onUngroup: (id: string) => void;
  onToggleAnchor: (id: string) => void;
  onToggleCanCollide: (id: string, next: boolean) => void;
  onToggleVisible: (id: string, next: boolean) => void;
  onToggleLock: (id: string, next: boolean) => void;
  onOpenScript?: (id: string) => void;
  onDelete: () => void;
  onInsertPart: (type: StudioObjectType) => void;
  onSelectAll: () => void;
  onToggleGrid: () => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[5px] text-[11.5px] text-studio-text hover:bg-studio-accent/20 focus:bg-studio-accent/20 focus:outline-none transition-studio-transform duration-fast ease-studio-out text-start';

export const StudioViewportContextMenu: React.FC<StudioViewportContextMenuProps> = ({
  hitObject, selectedCount, x, y, canPaste, gridVisible, onClose, onFocus,
  onCut, onCopy, onPaste, onDuplicate, onGroup, onUngroup,
  onToggleAnchor, onToggleCanCollide, onToggleVisible, onToggleLock,
  onOpenScript, onDelete, onInsertPart, onSelectAll, onToggleGrid
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useMenuNavigation(rootRef, onClose);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const pos = clampMenuPosition(x, y, 224, hitObject ? 390 : 320);
  const countSuffix = selectedCount > 1 ? ` (${selectedCount})` : '';

  return (
    <div
      ref={rootRef}
      role="menu"
      data-testid="studio-viewport-context-menu"
      aria-label={hitObject ? `Viewport actions for ${hitObject.name}` : 'Viewport actions'}
      style={pos}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[224px] p-1 rounded-lg bg-studio-panel border border-studio-border/80 shadow-2xl max-h-[82vh] overflow-y-auto studio-scroll"
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted truncate border-b border-studio-border/60 mb-1">
        {hitObject ? `${hitObject.name}${selectedCount > 1 ? ` (+${selectedCount - 1})` : ''}` : '3D Viewport'}
      </div>

      {hitObject ? (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onFocus)}>
            <Crosshair className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Focus</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">F</span>
          </button>
          {onOpenScript && (
            <button type="button" role="menuitem" className={ITEM} onClick={run(() => onOpenScript(hitObject.id))}>
              <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
              <span>Open in Script Editor</span>
            </button>
          )}
          <hr className="my-1 border-studio-border/60" />
          <button type="button" role="menuitem" className={ITEM} onClick={run(onCut)}>
            <Scissors className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Cut{countSuffix}</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+X</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onCopy)}>
            <Copy className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Copy{countSuffix}</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+C</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canPaste}
            onClick={run(onPaste)}
            className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Paste</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onDuplicate)}>
            <Copy className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Duplicate{countSuffix}</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+D</span>
          </button>
          <hr className="my-1 border-studio-border/60" />
          {hitObject.type === 'model' ? (
            <button type="button" role="menuitem" className={ITEM} onClick={run(() => onUngroup(hitObject.id))}>
              <Unlink className="w-3.5 h-3.5 text-studio-warning shrink-0" />
              <span>Ungroup</span>
            </button>
          ) : (
            <button type="button" role="menuitem" className={ITEM} onClick={run(() => onGroup(hitObject.id))}>
              <FolderPlus className="w-3.5 h-3.5 text-studio-info shrink-0" />
              <span>Group into model</span>
              <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+G</span>
            </button>
          )}
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onToggleAnchor(hitObject.id))}>
            <Anchor className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>{hitObject.anchored === false ? 'Anchor' : 'Unanchor'}</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Alt+A</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={run(() => onToggleCanCollide(hitObject.id, hitObject.canCollide === false))}
          >
            {hitObject.canCollide === false ? (
              <Shield className="w-3.5 h-3.5 text-studio-success shrink-0" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            )}
            <span>{hitObject.canCollide === false ? 'Enable Collisions' : 'Disable Collisions'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={run(() => onToggleVisible(hitObject.id, hitObject.visible === false))}
          >
            {hitObject.visible === false ? (
              <Eye className="w-3.5 h-3.5 text-studio-info shrink-0" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            )}
            <span>{hitObject.visible === false ? 'Show Part' : 'Hide Part'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={run(() => onToggleLock(hitObject.id, !hitObject.locked))}
          >
            {hitObject.locked ? (
              <Unlock className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            )}
            <span>{hitObject.locked ? 'Unlock' : 'Lock'}</span>
          </button>
          <hr className="my-1 border-studio-border/60" />
          <button type="button" role="menuitem" className={`${ITEM} hover:text-studio-danger`} onClick={run(onDelete)}>
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete{countSuffix}</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Del</span>
          </button>
        </>
      ) : (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertPart('block'))}>
            <Box className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Insert Part</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertPart('sphere'))}>
            <Box className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert Sphere</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertPart('spawn'))}>
            <MapPin className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert SpawnLocation</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertPart('light'))}>
            <Lightbulb className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert PointLight</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertPart('script'))}>
            <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert Script</span>
          </button>
          <hr className="my-1 border-studio-border/60" />
          <button
            type="button"
            role="menuitem"
            disabled={!canPaste}
            onClick={run(onPaste)}
            className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Paste</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onSelectAll)}>
            <Layers className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>Select All</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+A</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onFocus)}>
            <Crosshair className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Focus All</span>
            <span className="ms-auto font-mono text-[10px] text-studio-muted">F</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(onToggleGrid)}>
            <Grid3x3 className="w-3.5 h-3.5 text-studio-muted shrink-0" />
            <span>{gridVisible ? 'Hide Workspace Grid' : 'Show Workspace Grid'}</span>
          </button>
        </>
      )}
    </div>
  );
};
