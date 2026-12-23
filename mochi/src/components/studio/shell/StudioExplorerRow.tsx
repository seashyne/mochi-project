// One row of the Explorer tree: sculpted 3D object icon, crisp readable name (or inline rename),
// script/lock indicators, hover + Insert / Open Script / Duplicate / Delete actions, and drag reparenting.

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Code2, EyeOff, Lock, Plus } from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { isBoilerplatePartStub } from '@/engine/studio/scriptTargetHelpers';
import { IconDelete, IconDuplicate } from '@/design-system/studio/icons';
import { objectTypeIcon } from './objectIcons';

const HIDE_SWATCH_TYPES = new Set<StudioObjectType>([
  'folder', 'model', 'script', 'local_script', 'module_script',
  'remote_event', 'remote_function', 'bindable_event',
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight'
]);

const SCRIPT_OBJECT_TYPES = new Set<StudioObjectType>(['script', 'local_script', 'module_script']);

export interface ExplorerRowActions {
  onSelect: (id: string, additive: boolean) => void;
  onToggleCollapse: (id: string) => void;
  onContextMenu: (id: string, event: React.MouseEvent) => void;
  onOpenInsert?: (id: string, event: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenScript?: (id: string) => void;
  onStartRename: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (id: string) => void;
  /** Reparents the dragged part under `parentId` (null = Workspace root). */
  onReparent?: (id: string, parentId: string | null) => void;
  renamingId: string | null;
  draftName: string;
  onDraftName: (value: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
}

export interface StudioExplorerRowProps {
  object: StudioObject;
  depth: number;
  childCount: number;
  isSelected: boolean;
  isCollapsed: boolean;
  actions: ExplorerRowActions;
}

const rowBase =
  'group flex items-center gap-1.5 h-[27px] pe-2 rounded-[var(--studio-radius-control)] cursor-pointer text-[12px] transition-studio-transform duration-fast ease-studio-out';

export const StudioExplorerRow: React.FC<StudioExplorerRowProps> = ({
  object,
  depth,
  childCount,
  isSelected,
  isCollapsed,
  actions
}) => {
  const renaming = actions.renamingId === object.id;
  const hasChildren = childCount > 0;
  const isScriptClass = SCRIPT_OBJECT_TYPES.has(object.type);
  const hasCustomScript = isScriptClass || (!isBoilerplatePartStub(object) && Boolean(object.luaScript?.trim()));
  const [isDropTarget, setIsDropTarget] = useState(false);
  const dragKey = 'text/part-id';

  return (
    <div
      role="treeitem"
      aria-selected={isSelected}
      aria-expanded={hasChildren ? !isCollapsed : undefined}
      onClick={(event) => actions.onSelect(object.id, event.ctrlKey || event.metaKey || event.shiftKey)}
      onContextMenu={(event) => {
        event.stopPropagation();
        actions.onContextMenu(object.id, event);
      }}
      onDoubleClick={() => {
        if (isScriptClass && actions.onOpenScript) actions.onOpenScript(object.id);
        else actions.onStartRename(object.id);
      }}
      draggable={Boolean(actions.onReparent) && !renaming}
      onDragStart={(event) => {
        event.dataTransfer.setData(dragKey, object.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(event) => {
        if (!actions.onReparent) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setIsDropTarget(true);
      }}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={(event) => {
        if (!actions.onReparent) return;
        event.preventDefault();
        event.stopPropagation();
        setIsDropTarget(false);
        const draggedId = event.dataTransfer.getData(dragKey);
        if (draggedId && draggedId !== object.id) actions.onReparent(draggedId, object.id);
      }}
      data-part-id={object.id}
      style={{ paddingInlineStart: `${8 + depth * 14}px` }}
      className={`${rowBase} ${
        isSelected
          ? 'bg-studio-accent/25 text-studio-text border-s-2 border-studio-accent font-medium'
          : 'text-studio-text/92 hover:bg-studio-card/70 border-s-2 border-transparent'
      } ${isDropTarget ? 'ring-1 ring-inset ring-studio-accent bg-studio-accent/10' : ''}`}
    >
      {hasChildren ? (
        <button
          type="button"
          aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${object.name}`}
          onClick={(event) => {
            event.stopPropagation();
            actions.onToggleCollapse(object.id);
          }}
          className="text-studio-muted hover:text-studio-text shrink-0"
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      ) : (
        <span className="w-3.5 shrink-0" />
      )}
      {objectTypeIcon(object.type, 'w-4 h-4 shrink-0')}

      {renaming ? (
        <input
          autoFocus
          value={actions.draftName}
          onChange={(event) => actions.onDraftName(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.stopPropagation()}
          onBlur={actions.onCommitRename}
          onKeyDown={(event) => {
            if (event.key === 'Enter') actions.onCommitRename();
            if (event.key === 'Escape') {
              event.stopPropagation();
              actions.onCancelRename();
            }
          }}
          aria-label={`Rename ${object.name}`}
          className="min-w-0 flex-1 px-1.5 py-[1px] rounded bg-studio-bg border border-studio-accent text-xs text-studio-text focus:outline-none"
        />
      ) : (
        <span className="truncate leading-tight">{object.name}</span>
      )}

      {object.visible === false && (
        <EyeOff className="w-3 h-3 text-studio-muted shrink-0" aria-label="Hidden" />
      )}
      {object.locked && (
        <Lock className="w-3 h-3 text-studio-warning/85 shrink-0" aria-label="Locked" />
      )}
      {hasChildren && (
        <span className="px-1.5 py-[1px] rounded bg-studio-card/85 text-[10px] font-medium tabular-nums text-studio-muted shrink-0">
          {childCount}
        </span>
      )}

      <div className="ms-auto flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-studio-transform duration-fast ease-studio-out shrink-0">
        {actions.onOpenInsert && (
          <button
            type="button"
            data-testid={`explorer-row-insert-${object.id}`}
            onClick={(event) => {
              event.stopPropagation();
              actions.onOpenInsert?.(object.id, event);
            }}
            title={`Insert child into ${object.name}`}
            aria-label={`Insert into ${object.name}`}
            className="p-0.5 rounded hover:bg-studio-accent/20 text-studio-muted hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
        {actions.onOpenScript && hasCustomScript && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              actions.onOpenScript?.(object.id);
            }}
            title={`Open ${object.name} in Luau Editor`}
            aria-label={`Open ${object.name} script`}
            className="p-0.5 rounded hover:bg-studio-card/90 text-studio-success/90 hover:text-studio-success transition-studio-transform duration-fast ease-studio-out"
          >
            <Code2 className="w-3.5 h-3.5" />
          </button>
        )}
        {actions.onDuplicate && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              actions.onDuplicate?.(object.id);
            }}
            title={`Duplicate ${object.name}`}
            aria-label={`Duplicate ${object.name}`}
            className="p-0.5 rounded hover:bg-studio-card/90 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconDuplicate className="w-3.5 h-3.5" />
          </button>
        )}
        {actions.onDelete && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              actions.onDelete?.(object.id);
            }}
            title={`Delete ${object.name}`}
            aria-label={`Delete ${object.name}`}
            className="p-0.5 rounded hover:bg-studio-danger/15 transition-studio-transform duration-fast ease-studio-out"
          >
            <IconDelete className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {!HIDE_SWATCH_TYPES.has(object.type) && (
        <span
          className="w-2 h-2 rounded-full ring-1 ring-studio-border/80 shrink-0"
          style={{ backgroundColor: object.color }}
        />
      )}
    </div>
  );
};
