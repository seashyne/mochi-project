// Explorer action bar: Searchable Insert Object picker trigger, Part insert, Group/Ungroup,
// Duplicate, Expand/Collapse tree controls, and Delete.

import React from 'react';
import { ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import {
  IconBlock,
  IconDelete,
  IconDuplicate,
  IconGroupParts,
  IconUngroupParts
} from '@/design-system/studio/icons';

const ACTION =
  'inline-flex items-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] text-[11px] font-medium text-studio-muted hover:text-studio-text hover:bg-studio-card/85 transition-studio-transform duration-fast ease-studio-out shrink-0';

export interface StudioExplorerActionsProps {
  selectedObject: StudioObject | null;
  hasSelection: boolean;
  onAddObject?: (type: StudioObjectType) => void;
  onOpenInsertPicker?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onGroupSelected?: (id: string) => void;
  onUngroupSelected?: (id: string) => void;
  onDuplicateSelection?: () => void;
  onDeleteSelection?: () => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
}

export const StudioExplorerActions: React.FC<StudioExplorerActionsProps> = ({
  selectedObject,
  hasSelection,
  onAddObject,
  onOpenInsertPicker,
  onGroupSelected,
  onUngroupSelected,
  onDuplicateSelection,
  onDeleteSelection,
  onExpandAll,
  onCollapseAll
}) => (
  <div className="studio-tree-actions flex flex-wrap max-h-32 overflow-y-auto items-center gap-1 px-2 py-1.5 bg-studio-surface/80 border-b border-studio-border/60 overflow-x-auto studio-scroll shrink-0">
    {onOpenInsertPicker && (
      <button
        type="button"
        data-testid="explorer-open-insert-btn"
        onClick={onOpenInsertPicker}
        title="Insert Object into selection or active service (Ctrl+I)"
        className={`${ACTION} bg-studio-accent/20 text-studio-accent border border-studio-accent/35 hover:bg-studio-accent/30 font-semibold`}
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Insert</span>
      </button>
    )}
    {onAddObject && (
      <button
        type="button"
        onClick={() => onAddObject('block')}
        title="Insert a part"
        className={`${ACTION} bg-studio-card/70 text-studio-text hover:bg-studio-accent/18 hover:text-studio-accent`}
      >
        <IconBlock className="w-3.5 h-3.5" />
        <span>Part</span>
      </button>
    )}
    {onGroupSelected && selectedObject && selectedObject.type !== 'model' && (
      <button
        type="button"
        onClick={() => onGroupSelected(selectedObject.id)}
        title="Group the selection into a Model (Ctrl+G)"
        className={ACTION}
      >
        <IconGroupParts className="w-3.5 h-3.5" />
        <span>Group</span>
      </button>
    )}
    {onUngroupSelected && selectedObject?.type === 'model' && (
      <button
        type="button"
        onClick={() => onUngroupSelected(selectedObject.id)}
        title="Ungroup this Model container"
        className={ACTION}
      >
        <IconUngroupParts className="w-3.5 h-3.5" />
        <span>Ungroup</span>
      </button>
    )}
    {onDuplicateSelection && hasSelection && (
      <button
        type="button"
        onClick={onDuplicateSelection}
        title="Duplicate the selected parts (Ctrl+D)"
        className={ACTION}
      >
        <IconDuplicate className="w-3.5 h-3.5" />
        <span>Duplicate</span>
      </button>
    )}
    {onDeleteSelection && hasSelection && (
      <button
        type="button"
        onClick={onDeleteSelection}
        title="Delete the selected parts"
        className={`${ACTION} hover:text-studio-danger hover:bg-studio-danger/12`}
      >
        <IconDelete className="w-3.5 h-3.5" />
        <span>Delete</span>
      </button>
    )}
    {(onExpandAll || onCollapseAll) && (
      <div className="ms-auto flex items-center gap-0.5">
        {onExpandAll && (
          <button
            type="button"
            onClick={onExpandAll}
            title="Expand all services"
            aria-label="Expand all services"
            className="p-1 rounded text-studio-muted hover:text-studio-text hover:bg-studio-card/80 transition-studio-transform duration-fast ease-studio-out"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
          </button>
        )}
        {onCollapseAll && (
          <button
            type="button"
            onClick={onCollapseAll}
            title="Collapse all services"
            aria-label="Collapse all services"
            className="p-1 rounded text-studio-muted hover:text-studio-text hover:bg-studio-card/80 transition-studio-transform duration-fast ease-studio-out"
          >
            <ChevronsDownUp className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    )}
  </div>
);
