// Explorer service row: one node of the project tree (Workspace, Lighting, Sky,
// ...) rendered with bespoke duotone engine service icons.

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import type { ServiceIconKey } from '@/engine/studio/services';
import {
  IconFolder,
  IconSvcAtmosphere,
  IconSvcBackpack,
  IconSvcDatabase,
  IconSvcGui,
  IconSvcLighting,
  IconSvcMaterial,
  IconSvcPlayerRig,
  IconSvcPlayers,
  IconSvcServer,
  IconSvcSky,
  IconSvcSound,
  IconSvcTest,
  IconSvcWorkspace
} from '@/design-system/studio/icons';

const sz = 'w-4 h-4';

export const SERVICE_ICONS: Record<ServiceIconKey, { icon: React.ReactNode; className: string }> = {
  workspace: { icon: <IconSvcWorkspace className={sz} />, className: 'text-studio-accent' },
  players: { icon: <IconSvcPlayers className={sz} />, className: 'text-studio-info' },
  lighting: { icon: <IconSvcLighting className={sz} />, className: 'text-studio-warning' },
  sky: { icon: <IconSvcSky className={sz} />, className: 'text-studio-info' },
  atmosphere: { icon: <IconSvcAtmosphere className={sz} />, className: 'text-studio-muted' },
  material: { icon: <IconSvcMaterial className={sz} />, className: 'text-studio-violet' },
  folder: { icon: <IconFolder className={sz} />, className: 'text-studio-warning' },
  database: { icon: <IconSvcDatabase className={sz} />, className: 'text-studio-info' },
  server: { icon: <IconSvcServer className={sz} />, className: 'text-studio-success' },
  gui: { icon: <IconSvcGui className={sz} />, className: 'text-studio-violet' },
  backpack: { icon: <IconSvcBackpack className={sz} />, className: 'text-studio-warning' },
  player: { icon: <IconSvcPlayerRig className={sz} />, className: 'text-studio-info' },
  sound: { icon: <IconSvcSound className={sz} />, className: 'text-studio-violet' },
  test: { icon: <IconSvcTest className={sz} />, className: 'text-studio-success' }
};

export interface StudioExplorerServiceRowProps {
  serviceId: string;
  name: string;
  iconKey: ServiceIconKey;
  depth: number;
  expandable: boolean;
  isCollapsed: boolean;
  isSelected: boolean;
  objectCount: number;
  rowClass: string;
  onSelect: () => void;
  onToggleCollapse: () => void;
  onContextMenu: (event: React.MouseEvent) => void;
  onOpenInsert?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  /** Dropping a part on Workspace moves it back to the root. */
  onDropPart?: (partId: string) => void;
}

export const StudioExplorerServiceRow: React.FC<StudioExplorerServiceRowProps> = ({
  serviceId,
  name,
  iconKey,
  depth,
  expandable,
  isCollapsed,
  isSelected,
  objectCount,
  rowClass,
  onSelect,
  onToggleCollapse,
  onContextMenu,
  onOpenInsert,
  onDropPart
}) => {
  const [isDropTarget, setIsDropTarget] = useState(false);
  const icon = SERVICE_ICONS[iconKey];

  return (
    <div
      role="treeitem"
      aria-selected={isSelected}
      aria-expanded={expandable ? !isCollapsed : undefined}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.stopPropagation();
        onContextMenu(event);
      }}
      data-service-id={serviceId}
      onDragOver={(event) => {
        if (!onDropPart) return;
        event.preventDefault();
        setIsDropTarget(true);
      }}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={(event) => {
        if (!onDropPart) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDropTarget(false);
        const partId = event.dataTransfer.getData('text/part-id');
        if (partId) onDropPart(partId);
      }}
      style={{ paddingInlineStart: `${8 + depth * 14}px` }}
      className={`${rowClass} h-[28px] ${
        isSelected
          ? 'bg-studio-accent/25 text-studio-text border-s-2 border-studio-accent font-semibold'
          : 'text-studio-text hover:bg-studio-card/70 border-s-2 border-transparent font-medium'
      } ${isDropTarget ? 'ring-1 ring-inset ring-studio-accent bg-studio-accent/12' : ''}`}
    >
      {expandable ? (
        <button
          type="button"
          aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${name}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse();
          }}
          className="text-studio-muted hover:text-studio-text shrink-0"
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      ) : (
        <span className="w-3.5 shrink-0" />
      )}
      <span className={`${icon.className} shrink-0 flex items-center`}>{icon.icon}</span>
      <span className="truncate text-[12.5px] tracking-[-0.01em]">{name}</span>
      <div className="ms-auto flex items-center gap-1 shrink-0">
        {onOpenInsert && (
          <button
            type="button"
            data-testid={`explorer-service-insert-${serviceId}`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect();
              onOpenInsert(event);
            }}
            title={`Insert object into ${name}`}
            aria-label={`Insert object into ${name}`}
            className="p-0.5 rounded bg-studio-card/75 text-studio-muted hover:text-studio-accent hover:bg-studio-accent/20 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
        {objectCount > 0 && (
          <span className="px-1.5 py-[1px] rounded bg-studio-card/85 text-[10px] font-medium tabular-nums text-studio-muted">
            {objectCount}
          </span>
        )}
      </div>
    </div>
  );
};
