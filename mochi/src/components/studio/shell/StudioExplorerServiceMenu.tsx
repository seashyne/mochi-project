// Explorer context menu for Studio Services (Workspace, ReplicatedStorage, ServerScriptService, etc.)
// Clamped to viewport bounds, keyboard-navigable, and wired to Searchable Insert Object Picker.

import React, { useRef } from 'react';
import {
  Armchair, Box, Car, ChevronDown, ChevronRight, ClipboardPaste, Code2,
  FolderPlus, Layers, Lightbulb, MapPin, Radio, Search, Sliders, Sparkles, Volume2, Wrench, Zap
} from 'lucide-react';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import type { StudioObjectType } from '@/engine/studio/types';
import { useMenuNavigation } from './useMenuNavigation';

export interface StudioExplorerServiceMenuProps {
  serviceId: StudioServiceId;
  x: number;
  y: number;
  isCollapsed: boolean;
  childCount: number;
  canPaste?: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  onOpenInsertPicker?: () => void;
  onInsertObject: (type: StudioObjectType, serviceId: StudioServiceId) => void;
  onPasteInto?: (serviceId: StudioServiceId) => void;
  onSelectChildren?: (serviceId: StudioServiceId) => void;
  onAddServerScript?: () => void;
  onAddRemoteEvent?: () => void;
  onOpenServiceSettings?: () => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1 rounded-[5px] text-[11.5px] text-studio-text hover:bg-studio-accent/20 focus:bg-studio-accent/20 focus:outline-none transition-studio-transform duration-fast ease-studio-out text-start';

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
  serviceId, x, y, isCollapsed, childCount, canPaste = false, onClose, onToggleCollapse,
  onOpenInsertPicker, onInsertObject, onPasteInto, onSelectChildren, onAddServerScript, onAddRemoteEvent, onOpenServiceSettings
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const service = getStudioService(serviceId);
  useMenuNavigation(rootRef, onClose);
  if (!service) return null;

  const run = (action: () => void) => () => { action(); onClose(); };
  const pos = clampMenuPosition(x, y, 224, 380);

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={`Actions for ${service.name}`}
      {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
      style={pos}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[224px] p-1 rounded-lg bg-studio-panel border border-studio-border/80 shadow-2xl max-h-[82vh] overflow-y-auto studio-scroll"
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted truncate border-b border-studio-border/60 mb-1">
        {service.name} ({service.className})
      </div>

      {onOpenInsertPicker && (
        <button type="button" role="menuitem" className={`${ITEM} font-medium text-studio-accent`} onClick={run(onOpenInsertPicker)}>
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>Insert Object...</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">+</span>
        </button>
      )}

      {serviceId === 'serverscriptservice' && (
        <button
          type="button"
          role="menuitem"
          className={ITEM}
          onClick={run(onAddServerScript ?? (() => onInsertObject('script', serviceId)))}
        >
          <Code2 className="w-3.5 h-3.5 text-studio-success shrink-0" />
          <span>Insert Server Script</span>
        </button>
      )}

      {(serviceId === 'replicatedstorage' || serviceId === 'replicatedfirst') && (
        <>
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={run(onAddRemoteEvent ?? (() => onInsertObject('remote_event', serviceId)))}
          >
            <Radio className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert RemoteEvent</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('remote_function', serviceId))}>
            <Radio className="w-3.5 h-3.5 text-studio-violet shrink-0" />
            <span>Insert RemoteFunction</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('bindable_event', serviceId))}>
            <Zap className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert BindableEvent</span>
          </button>
        </>
      )}

      {(serviceId === 'startergui' || serviceId === 'starterplayer' || serviceId === 'replicatedfirst') && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('local_script', serviceId))}>
          <Code2 className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>Insert LocalScript</span>
        </button>
      )}

      {(serviceId === 'replicatedstorage' ||
        serviceId === 'serverscriptservice' ||
        serviceId === 'starterplayer' ||
        serviceId === 'workspace') && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('module_script', serviceId))}>
          <Code2 className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>Insert ModuleScript</span>
        </button>
      )}

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('folder', serviceId))}>
        <FolderPlus className="w-3.5 h-3.5 text-studio-warning shrink-0" />
        <span>Insert Folder</span>
      </button>

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('model', serviceId))}>
        <Layers className="w-3.5 h-3.5 text-studio-info shrink-0" />
        <span>Insert Model</span>
      </button>

      <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('block', serviceId))}>
        <Box className="w-3.5 h-3.5 text-studio-accent shrink-0" />
        <span>Insert Part</span>
      </button>

      {serviceId === 'workspace' && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('spawn', serviceId))}>
            <MapPin className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert SpawnLocation</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('light', serviceId))}>
            <Lightbulb className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert PointLight</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('particle', serviceId))}>
            <Sparkles className="w-3.5 h-3.5 text-studio-violet shrink-0" />
            <span>Insert ParticleEmitter</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('proximity_prompt', serviceId))}>
            <Zap className="w-3.5 h-3.5 text-studio-warning shrink-0" />
            <span>Insert ProximityPrompt</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('seat', serviceId))}>
            <Armchair className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert Seat</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('vehicle_seat', serviceId))}>
            <Car className="w-3.5 h-3.5 text-studio-accent shrink-0" />
            <span>Insert VehicleSeat</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('tool', serviceId))}>
            <Wrench className="w-3.5 h-3.5 text-studio-success shrink-0" />
            <span>Insert Tool</span>
          </button>
        </>
      )}

      {serviceId === 'soundservice' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('sound', serviceId))}>
          <Volume2 className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>Insert Sound 3D</span>
        </button>
      )}

      {serviceId === 'starterpack' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('tool', serviceId))}>
          <Wrench className="w-3.5 h-3.5 text-studio-success shrink-0" />
          <span>Insert Tool</span>
        </button>
      )}

      {serviceId === 'startergui' && (
        <>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('billboard_gui', serviceId))}>
            <Layers className="w-3.5 h-3.5 text-studio-violet shrink-0" />
            <span>Insert BillboardGui</span>
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('surface_gui', serviceId))}>
            <Layers className="w-3.5 h-3.5 text-studio-info shrink-0" />
            <span>Insert SurfaceGui</span>
          </button>
        </>
      )}

      {serviceId === 'lighting' && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onInsertObject('highlight', serviceId))}>
          <Sparkles className="w-3.5 h-3.5 text-studio-warning shrink-0" />
          <span>Insert Highlight</span>
        </button>
      )}

      <hr className="my-1 border-studio-border/60" />

      {onPasteInto && (
        <button
          type="button"
          role="menuitem"
          disabled={!canPaste}
          onClick={run(() => onPasteInto(serviceId))}
          className={`${ITEM} disabled:opacity-35 disabled:hover:bg-transparent`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Paste Into</span>
          <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
        </button>
      )}

      {onSelectChildren && childCount > 0 && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(() => onSelectChildren(serviceId))}>
          <Layers className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <span>Select Children ({childCount})</span>
        </button>
      )}

      {onOpenServiceSettings && (serviceId === 'players' || serviceId === 'starterplayer' || serviceId === 'workspace') && (
        <button type="button" role="menuitem" className={ITEM} onClick={run(onOpenServiceSettings)}>
          <Sliders className="w-3.5 h-3.5 text-studio-info shrink-0" />
          <span>Experience Settings...</span>
        </button>
      )}

      <button type="button" role="menuitem" className={ITEM} onClick={run(onToggleCollapse)}>
        {isCollapsed ? (
          <ChevronDown className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        )}
        <span>{isCollapsed ? 'Expand Service' : 'Collapse Service'}</span>
      </button>
    </div>
  );
};
