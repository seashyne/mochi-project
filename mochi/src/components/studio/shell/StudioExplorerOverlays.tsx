// Floating Explorer popups: object context menu, service context menu, background menu,
// and searchable Insert Object picker. Extracted from StudioExplorerPanel for clean SRP.

import React from 'react';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { StudioExplorerContextMenu } from './StudioExplorerContextMenu';
import { StudioExplorerServiceMenu } from './StudioExplorerServiceMenu';
import { StudioExplorerBgMenu } from './StudioExplorerBgMenu';
import { StudioInsertObjectPicker } from './StudioInsertObjectPicker';

export interface ExplorerPickerTarget {
  serviceId: StudioServiceId;
  parentId: string | null;
  targetLabel: string;
  parentType?: StudioObjectType;
  x: number;
  y: number;
}

export interface StudioExplorerOverlaysProps {
  objects: StudioObject[];
  selectedIds?: string[];
  selectedService: StudioServiceId | null;
  collapsed: Record<string, boolean>;
  clipboardCount: number;
  menu: { id: string; x: number; y: number } | null;
  serviceMenu: { serviceId: StudioServiceId; x: number; y: number } | null;
  bgMenu: { x: number; y: number } | null;
  picker: ExplorerPickerTarget | null;
  onCloseMenu: () => void;
  onCloseServiceMenu: () => void;
  onCloseBgMenu: () => void;
  onClosePicker: () => void;
  onOpenPicker: (target: ExplorerPickerTarget) => void;
  onExpandContainer: (ids: string[]) => void;
  onToggleCollapse: (id: string) => void;
  onStartRename: (id: string) => void;
  onAddObject?: (type: StudioObjectType, preset?: Partial<StudioObject>) => void;
  onUpdateObject?: (id: string, updates: Partial<StudioObject>) => void;
  onDeleteObject?: (id: string) => void;
  onDuplicateObject?: (id: string) => void;
  onFocusObject?: (id: string) => void;
  onGroupSelected?: (id: string) => void;
  onUngroupSelected?: (id: string) => void;
  onCutObject?: (id: string) => void;
  onCopyObject?: (id: string) => void;
  onPasteObjects?: (target?: { parentId?: string | null; serviceId?: StudioServiceId }) => void;
  onSelectObjects?: (ids: string[]) => void;
  onAddServerScript?: () => void;
  onAddRemoteEvent?: () => void;
  onOpenInScriptEditor?: (id: string) => void;
  onOpenExperienceSettings?: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export const StudioExplorerOverlays: React.FC<StudioExplorerOverlaysProps> = ({
  objects, selectedIds = [], selectedService, collapsed, clipboardCount,
  menu, serviceMenu, bgMenu, picker,
  onCloseMenu, onCloseServiceMenu, onCloseBgMenu, onClosePicker,
  onOpenPicker, onExpandContainer, onToggleCollapse, onStartRename,
  onAddObject, onUpdateObject, onDeleteObject, onDuplicateObject, onFocusObject,
  onGroupSelected, onUngroupSelected, onCutObject, onCopyObject, onPasteObjects,
  onSelectObjects, onAddServerScript, onAddRemoteEvent, onOpenInScriptEditor,
  onOpenExperienceSettings, onExpandAll, onCollapseAll
}) => (
  <>
    {menu && (() => {
      const target = objects.find((o) => o.id === menu.id);
      if (!target) return null;
      const batchCount = selectedIds.length > 1 && selectedIds.includes(target.id) ? selectedIds.length : 1;
      return (
        <StudioExplorerContextMenu
          object={target} selectedCount={batchCount} x={menu.x} y={menu.y} onClose={onCloseMenu} onRename={onStartRename}
          onCut={onCutObject} onCopy={onCopyObject}
          onPaste={onPasteObjects ? () => onPasteObjects() : undefined}
          onPasteInto={onPasteObjects ? (pid) => {
            const p = objects.find((o) => o.id === pid);
            onExpandContainer([pid]);
            onPasteObjects({ parentId: pid, serviceId: p?.serviceId ?? 'workspace' });
          } : undefined}
          canPaste={clipboardCount > 0}
          onDuplicate={(id) => onDuplicateObject?.(id)}
          onDelete={(id) => onDeleteObject?.(id)}
          onFocus={(id) => onFocusObject?.(id)}
          onGroup={onGroupSelected}
          onUngroup={onUngroupSelected}
          onOpenScript={onOpenInScriptEditor}
          onToggleLock={onUpdateObject ? (id) => { const o = objects.find((x) => x.id === id); if (o) onUpdateObject(id, { locked: !o.locked }); } : undefined}
          onToggleAnchor={onUpdateObject ? (id) => { const o = objects.find((x) => x.id === id); if (o) onUpdateObject(id, { anchored: o.anchored === false }); } : undefined}
          onOpenInsertPicker={onAddObject ? () => onOpenPicker({
            serviceId: target.serviceId ?? 'workspace', parentId: target.id,
            targetLabel: target.name, parentType: target.type, x: menu.x, y: menu.y
          }) : undefined}
          onInsertChild={onAddObject ? (parentId, type) => {
            const p = objects.find((o) => o.id === parentId);
            onExpandContainer([parentId]);
            onAddObject(type, { parentId, serviceId: p?.serviceId ?? 'workspace' });
          } : undefined}
        />
      );
    })()}

    {serviceMenu && (
      <StudioExplorerServiceMenu
        serviceId={serviceMenu.serviceId} x={serviceMenu.x} y={serviceMenu.y}
        isCollapsed={Boolean(collapsed[serviceMenu.serviceId])}
        childCount={objects.filter((o) => !o.parentId && (o.serviceId ?? 'workspace') === serviceMenu.serviceId).length}
        canPaste={clipboardCount > 0} onClose={onCloseServiceMenu}
        onToggleCollapse={() => onToggleCollapse(serviceMenu.serviceId)}
        onOpenInsertPicker={onAddObject ? () => onOpenPicker({
          serviceId: serviceMenu.serviceId, parentId: null,
          targetLabel: getStudioService(serviceMenu.serviceId)?.name ?? serviceMenu.serviceId,
          x: serviceMenu.x, y: serviceMenu.y
        }) : undefined}
        onInsertObject={(type, sid) => { onExpandContainer([sid]); onAddObject?.(type, { parentId: null, serviceId: sid }); }}
        onPasteInto={onPasteObjects ? (sid) => { onExpandContainer([sid]); onPasteObjects({ parentId: null, serviceId: sid }); } : undefined}
        onSelectChildren={onSelectObjects ? (sid) => onSelectObjects(objects.filter((o) => (o.serviceId ?? 'workspace') === sid).map((o) => o.id)) : undefined}
        onAddServerScript={onAddServerScript} onAddRemoteEvent={onAddRemoteEvent} onOpenServiceSettings={onOpenExperienceSettings}
      />
    )}

    {bgMenu && (
      <StudioExplorerBgMenu
        x={bgMenu.x} y={bgMenu.y} canPaste={clipboardCount > 0} onClose={onCloseBgMenu}
        onOpenInsertPicker={() => {
          const svc = selectedService ?? 'workspace';
          onOpenPicker({ serviceId: svc, parentId: null, targetLabel: getStudioService(svc)?.name ?? 'Workspace', x: bgMenu.x, y: bgMenu.y });
        }}
        onInsertQuick={(type) => onAddObject?.(type, { parentId: null, serviceId: 'workspace' })}
        onPasteIntoWorkspace={onPasteObjects ? () => onPasteObjects({ parentId: null, serviceId: 'workspace' }) : undefined}
        onExpandAll={onExpandAll} onCollapseAll={onCollapseAll}
        onSelectAll={onSelectObjects ? () => onSelectObjects(objects.map((o) => o.id)) : undefined}
      />
    )}

    {picker && (
      <StudioInsertObjectPicker
        targetLabel={picker.targetLabel} serviceId={picker.serviceId} parentType={picker.parentType}
        x={picker.x} y={picker.y} onClose={onClosePicker}
        onSelect={(type) => {
          onExpandContainer([picker.serviceId, ...(picker.parentId ? [picker.parentId] : [])]);
          onAddObject?.(type, { parentId: picker.parentId, serviceId: picker.serviceId });
        }}
      />
    )}
  </>
);
