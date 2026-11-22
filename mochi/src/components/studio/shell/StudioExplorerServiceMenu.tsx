// Explorer context menu for Studio Services (Workspace, ReplicatedStorage, ServerScriptService, etc.)
// Clamped to viewport bounds so right-docked Explorer menus never clip off-screen.

import React, { useEffect, useRef } from 'react';
import {
  Armchair,
  Box,
  Car,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Code2,
  FolderPlus,
  Layers,
  MapPin,
  Radio,
  Sparkles,
  Wrench,
  Zap
} from 'lucide-react';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import type { StudioObjectType } from '@/engine/studio/types';

export interface StudioExplorerServiceMenuProps {
  serviceId: StudioServiceId;
  x: number;
  y: number;
  isCollapsed: boolean;
  childCount: number;
  canPaste?: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  onInsertObject: (type: StudioObjectType, serviceId: StudioServiceId) => void;
  onPasteInto?: (serviceId: StudioServiceId) => void;
  onSelectChildren?: (serviceId: StudioServiceId) => void;
  onAddServerScript?: () => void;
  onAddRemoteEvent?: () => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1 rounded-[3px] text-[11px] text-studio-text hover:bg-studio-accent/20 transition-colors text-start';

export function clampMenuPosition(x: number, y: number, menuWidth = 196, menuHeight = 280): { left: number; top: number } {
  if (typeof window === 'undefined') return { left: x, top: y };
  const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
  const maxTop = Math.max(8, window.innerHeight - menuHeight - 8);
  return {
    left: Math.max(8, Math.min(x, maxLeft)),
    top: Math.max(8, Math.min(y, maxTop))
  };
}

export const StudioExplorerServiceMenu: React.FC<StudioExplorerServiceMenuProps> = ({
  serviceId,
  x,
  y,
  isCollapsed,
  childCount,
  canPaste = false,
  onClose,
  onToggleCollapse,
  onInsertObject,
  onPasteInto,
  onSelectChildren,
  onAddServerScript,
  onAddRemoteEvent
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const service = getStudioService(serviceId);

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

  if (!service) return null;

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const pos = clampMenuPosition(x, y, 204, 300);

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={`Actions for ${service.name}`}
      style={pos}
      className="fixed z-50 w-[204px] py-1 rounded-md bg-studio-panel border border-studio-border shadow-xl"
    >
      <div className="px-2.5 py-1 text-[9px] font-mono uppercase tracking-wider text-studio-muted truncate border-b border-studio-border/60 mb-1">
        {service.name} ({service.className})
      </div>

      {serviceId === 'serverscriptservice' && onAddServerScript && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(onAddServerScript)}>
          <Code2 className="w-3.5 h-3.5 text-studio-success" />
          <span>Insert Server Script</span>
        </button>
      )}

      {(serviceId === 'replicatedstorage' || serviceId === 'replicatedfirst') && onAddRemoteEvent && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(onAddRemoteEvent)}>
          <Radio className="w-3.5 h-3.5 text-studio-info" />
          <span>Insert RemoteEvent</span>
        </button>
      )}

      {(serviceId === 'replicatedstorage' || serviceId === 'replicatedfirst') && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('remote_function', serviceId))}>
            <Radio className="w-3.5 h-3.5 text-studio-violet" />
            <span>Insert RemoteFunction</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('bindable_event', serviceId))}>
            <Zap className="w-3.5 h-3.5 text-studio-warning" />
            <span>Insert BindableEvent</span>
          </button>
        </>
      )}

      {(serviceId === 'replicatedstorage' ||
        serviceId === 'serverscriptservice' ||
        serviceId === 'starterplayer' ||
        serviceId === 'workspace') && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('module_script', serviceId))}>
          <Code2 className="w-3.5 h-3.5 text-studio-info" />
          <span>Insert ModuleScript</span>
        </button>
      )}

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('folder', serviceId))}>
        <FolderPlus className="w-3.5 h-3.5 text-studio-warning" />
        <span>Insert Folder</span>
      </button>

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('model', serviceId))}>
        <Layers className="w-3.5 h-3.5 text-studio-info" />
        <span>Insert Model</span>
      </button>

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('block', serviceId))}>
        <Box className="w-3.5 h-3.5 text-studio-accent" />
        <span>Insert Part</span>
      </button>

      {serviceId === 'workspace' && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('spawn', serviceId))}>
            <MapPin className="w-3.5 h-3.5 text-studio-success" />
            <span>Insert SpawnLocation</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('particle', serviceId))}>
            <Sparkles className="w-3.5 h-3.5 text-studio-violet" />
            <span>Insert ParticleEmitter</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('proximity_prompt', serviceId))}>
            <Zap className="w-3.5 h-3.5 text-studio-warning" />
            <span>Insert ProximityPrompt</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('seat', serviceId))}>
            <Armchair className="w-3.5 h-3.5 text-studio-info" />
            <span>Insert Seat</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('vehicle_seat', serviceId))}>
            <Car className="w-3.5 h-3.5 text-studio-accent" />
            <span>Insert VehicleSeat</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('tool', serviceId))}>
            <Wrench className="w-3.5 h-3.5 text-studio-success" />
            <span>Insert Tool</span>
          </button>
        </>
      )}

      {serviceId === 'starterpack' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('tool', serviceId))}>
          <Wrench className="w-3.5 h-3.5 text-studio-success" />
          <span>Insert Tool</span>
        </button>
      )}

      {serviceId === 'startergui' && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('billboard_gui', serviceId))}>
            <Layers className="w-3.5 h-3.5 text-studio-violet" />
            <span>Insert BillboardGui</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('surface_gui', serviceId))}>
            <Layers className="w-3.5 h-3.5 text-studio-info" />
            <span>Insert SurfaceGui</span>
          </button>
        </>
      )}

      {serviceId === 'lighting' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('highlight', serviceId))}>
          <Sparkles className="w-3.5 h-3.5 text-studio-warning" />
          <span>Insert Highlight</span>
        </button>
      )}

      <div className="my-1 h-px bg-studio-border" />

      {onPasteInto && (
        <button
          type="button"
          role="menuitem"
          disabled={!canPaste}
          onClick={run(() => onPasteInto(serviceId))}
          className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted" />
          <span>Paste Into</span>
          <span className="ml-auto font-mono text-[9px] text-studio-muted">Ctrl+V</span>
        </button>
      )}

      {onSelectChildren && childCount > 0 && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onSelectChildren(serviceId))}>
          <Layers className="w-3.5 h-3.5 text-studio-muted" />
          <span>Select Children ({childCount})</span>
        </button>
      )}

      <button type="button" role="menuitem" className={ITEM} onClick={run(onToggleCollapse)}>
        {isCollapsed ? (
          <ChevronDown className="w-3.5 h-3.5 text-studio-muted" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-studio-muted" />
        )}
        <span>{isCollapsed ? 'Expand Service' : 'Collapse Service'}</span>
      </button>
    </div>
  );
};
