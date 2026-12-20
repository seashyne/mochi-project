// Explorer dock: hierarchical service tree, searchable Insert Object picker, drag/drop
// cross-service reparenting, Studio-exclusive context menus, and inline script/property hooks.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import {
  childServices,
  getStudioService,
  STUDIO_SERVICES,
  topLevelServices,
  type StudioServiceId
} from '@/engine/studio/services';
import { StudioExplorerActions } from './StudioExplorerActions';
import { StudioExplorerRow, type ExplorerRowActions } from './StudioExplorerRow';
import { StudioExplorerServiceRow } from './StudioExplorerServiceRow';
import { StudioExplorerOverlays, type ExplorerPickerTarget } from './StudioExplorerOverlays';
import { ExplorerSearchBar } from './ExplorerSearchBar';
import { computeExplorerVisibility, type ExplorerQuickFilter } from './explorerFilter';

export interface StudioExplorerPanelProps {
  objects: StudioObject[];
  selectedId: string | null;
  selectedIds: string[];
  selectedService: StudioServiceId | null;
  onSelectObject: (id: string) => void;
  onToggleObjectSelect?: (id: string) => void;
  onSelectService: (id: StudioServiceId) => void;
  onAddObject?: (type: StudioObjectType, preset?: Partial<StudioObject>) => void;
  onUpdateObject?: (id: string, updates: Partial<StudioObject>) => void;
  onDeleteObject?: (id: string) => void;
  onDeleteSelection?: () => void;
  onDuplicateObject?: (id: string) => void;
  onDuplicateSelection?: () => void;
  onGroupSelected?: (id: string) => void;
  onUngroupSelected?: (id: string) => void;
  onRenameObject?: (id: string, name: string) => void;
  onFocusObject?: (id: string) => void;
  onCutObject?: (id: string) => void;
  onCopyObject?: (id: string) => void;
  onPasteObjects?: (target?: { parentId?: string | null; serviceId?: StudioServiceId }) => void;
  clipboardCount?: number;
  onReparent?: (id: string, parentId: string | null, serviceId?: StudioServiceId) => void;
  onSelectObjects?: (ids: string[]) => void;
  onAddServerScript?: () => void;
  onAddRemoteEvent?: () => void;
  onOpenInScriptEditor?: (objectId: string) => void;
  onOpenExperienceSettings?: () => void;
}

const rowBase = 'studio-tree-row group flex items-center gap-2 pe-2 cursor-pointer transition-studio-transform duration-fast ease-studio-out';

/** True when `candidate` sits below `ancestor` in the parent chain. */
export function isDescendant(objects: StudioObject[], candidate: string, ancestor: string): boolean {
  let current = objects.find((object) => object.id === candidate);
  while (current?.parentId) {
    if (current.parentId === ancestor) return true;
    const parentId = current.parentId;
    current = objects.find((object) => object.id === parentId);
  }
  return false;
}

export const StudioExplorerPanel: React.FC<StudioExplorerPanelProps> = ({
  objects, selectedId, selectedIds, selectedService, onSelectObject, onToggleObjectSelect,
  onSelectService, onAddObject, onUpdateObject, onDeleteObject, onDeleteSelection, onDuplicateObject,
  onDuplicateSelection, onGroupSelected, onUngroupSelected, onRenameObject, onFocusObject,
  onCutObject, onCopyObject, onPasteObjects, clipboardCount = 0, onReparent,
  onSelectObjects, onAddServerScript, onAddRemoteEvent, onOpenInScriptEditor, onOpenExperienceSettings
}) => {
  const [query, setQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<ExplorerQuickFilter>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [serviceMenu, setServiceMenu] = useState<{ serviceId: StudioServiceId; x: number; y: number } | null>(null);
  const [bgMenu, setBgMenu] = useState<{ x: number; y: number } | null>(null);
  const [picker, setPicker] = useState<ExplorerPickerTarget | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const selectedObject = objects.find((object) => object.id === selectedId) ?? null;
  const hasSelection = selectedIds.length > 0;
  const isFiltering = Boolean(query.trim()) || quickFilter !== 'all';

  const childrenMap = useMemo(() => {
    const map = new Map<string, StudioObject[]>();
    objects.forEach((obj) => {
      if (!obj.parentId) return;
      const list = map.get(obj.parentId) ?? [];
      list.push(obj);
      map.set(obj.parentId, list);
    });
    return map;
  }, [objects]);

  const rootObjects = useMemo(() => objects.filter((obj) => !obj.parentId), [objects]);
  const { visibleIds, matchCount } = useMemo(
    () => computeExplorerVisibility(objects, query, quickFilter),
    [objects, query, quickFilter]
  );

  const closeMenus = () => { setMenu(null); setServiceMenu(null); setBgMenu(null); };
  const toggle = (key: string) => setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  const expandAll = () => setCollapsed({});
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    STUDIO_SERVICES.forEach((s) => { next[s.id] = true; });
    objects.forEach((o) => { if (childrenMap.has(o.id)) next[o.id] = true; });
    setCollapsed(next);
  };

  const openPickerForTarget = (opts: { serviceId: StudioServiceId; parentId: string | null; label: string; parentType?: StudioObjectType; x: number; y: number }) => {
    closeMenus();
    setPicker({ serviceId: opts.serviceId, parentId: opts.parentId, targetLabel: opts.label, parentType: opts.parentType, x: opts.x, y: opts.y });
  };

  const startRename = (id: string) => {
    const target = objects.find((object) => object.id === id);
    if (!target || !onRenameObject) return;
    setRenamingId(id);
    setDraftName(target.name);
  };

  const commitRename = () => {
    if (renamingId && onRenameObject) {
      const trimmed = draftName.trim();
      const current = objects.find((object) => object.id === renamingId);
      if (trimmed && trimmed !== current?.name) onRenameObject(renamingId, trimmed);
    }
    setRenamingId(null);
  };

  const renameRef = useRef(startRename);
  renameRef.current = startRename;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if (event.key !== 'F2' || !selectedId) return;
      event.preventDefault();
      renameRef.current(selectedId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const reparent = (id: string, parentId: string | null, serviceId?: StudioServiceId) => {
    if (!onReparent || id === parentId) return;
    if (parentId && isDescendant(objects, parentId, id)) return;
    const parentObj = parentId ? objects.find((o) => o.id === parentId) : null;
    onReparent(id, parentId, serviceId ?? parentObj?.serviceId);
  };

  const actions: ExplorerRowActions = {
    onSelect: (id, additive) => (additive && onToggleObjectSelect ? onToggleObjectSelect(id) : onSelectObject(id)),
    onToggleCollapse: toggle,
    onContextMenu: (id, event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!selectedIds.includes(id)) onSelectObject(id);
      closeMenus();
      setMenu({ id, x: event.clientX, y: event.clientY });
    },
    onOpenInsert: onAddObject ? (id, event) => {
      const target = objects.find((o) => o.id === id);
      if (!target) return;
      const rect = event.currentTarget.getBoundingClientRect();
      openPickerForTarget({ serviceId: target.serviceId ?? 'workspace', parentId: id, label: target.name, parentType: target.type, x: rect.left - 310, y: rect.bottom + 4 });
    } : undefined,
    onOpenScript: onOpenInScriptEditor,
    onStartRename: startRename,
    onDuplicate: onDuplicateObject,
    onDelete: onDeleteObject,
    onReparent: onReparent ? reparent : undefined,
    renamingId, draftName, onDraftName: setDraftName, onCommitRename: commitRename, onCancelRename: () => setRenamingId(null)
  };

  const renderObject = (obj: StudioObject, depth: number): React.ReactNode => {
    if (visibleIds && !visibleIds.has(obj.id)) return null;
    const children = childrenMap.get(obj.id) ?? [];
    const isCollapsed = isFiltering ? false : Boolean(collapsed[obj.id]);
    const isSelected = selectedIds.length > 0 ? selectedIds.includes(obj.id) : obj.id === selectedId;
    return (
      <React.Fragment key={obj.id}>
        <StudioExplorerRow object={obj} depth={depth} childCount={children.length} isSelected={isSelected} isCollapsed={isCollapsed} actions={actions} />
        {children.length > 0 && !isCollapsed && children.map((child) => renderObject(child, depth + 1))}
      </React.Fragment>
    );
  };

  const renderService = (id: StudioServiceId, depth: number): React.ReactNode => {
    const service = getStudioService(id);
    if (!service) return null;
    const nested = childServices(service.id);
    const allServiceObjects = rootObjects.filter((obj) => (obj.serviceId ?? 'workspace') === service.id);
    const matchingRootCount = visibleIds ? allServiceObjects.filter((o) => visibleIds.has(o.id)).length : allServiceObjects.length;
    const trimmedQuery = query.trim().toLowerCase();
    const serviceMatchesQuery = Boolean(trimmedQuery) && quickFilter === 'all' &&
      (service.name.toLowerCase().includes(trimmedQuery) || service.id.toLowerCase().includes(trimmedQuery));
    const nestedMatchesQuery = Boolean(trimmedQuery) && quickFilter === 'all' &&
      nested.some((c) => c.name.toLowerCase().includes(trimmedQuery) || c.id.toLowerCase().includes(trimmedQuery));
    const hasMatchInChildren = isFiltering && (matchingRootCount > 0 || nestedMatchesQuery || nested.some((c) => rootObjects.some((o) => o.serviceId === c.id && (!visibleIds || visibleIds.has(o.id)))));
    if (isFiltering && !serviceMatchesQuery && matchingRootCount === 0 && !hasMatchInChildren) return null;
    const isCollapsed = hasMatchInChildren ? false : Boolean(collapsed[service.id]);
    return (
      <React.Fragment key={service.id}>
        <StudioExplorerServiceRow
          serviceId={service.id} name={service.name} iconKey={service.icon} depth={depth}
          expandable={nested.length > 0 || service.id === 'workspace' || allServiceObjects.length > 0}
          isCollapsed={isCollapsed} isSelected={selectedService === service.id}
          objectCount={allServiceObjects.length > 0 ? allServiceObjects.length : nested.length}
          rowClass={rowBase}
          onSelect={() => onSelectService(service.id)}
          onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); onSelectService(service.id); closeMenus(); setServiceMenu({ serviceId: service.id, x: event.clientX, y: event.clientY }); }}
          onOpenInsert={onAddObject ? (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            openPickerForTarget({ serviceId: service.id, parentId: null, label: service.name, x: rect.left - 310, y: rect.bottom + 4 });
          } : undefined}
          onToggleCollapse={() => toggle(service.id)}
          onDropPart={onReparent ? (partId) => reparent(partId, null, service.id) : undefined}
        />
        {!isCollapsed && allServiceObjects.map((obj) => renderObject(obj, depth + 1))}
        {!isCollapsed && nested.map((child) => renderService(child.id, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div aria-label="Explorer" onContextMenu={(e) => e.preventDefault()} className="flex flex-col min-h-0 h-full bg-studio-panel">
      <StudioExplorerActions
        selectedObject={selectedObject} hasSelection={hasSelection} onAddObject={onAddObject}
        onOpenInsertPicker={onAddObject ? (e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const svcId = selectedObject?.serviceId ?? selectedService ?? 'workspace';
          openPickerForTarget({ serviceId: svcId, parentId: selectedObject?.id ?? null, label: selectedObject?.name ?? getStudioService(svcId)?.name ?? 'Workspace', parentType: selectedObject?.type, x: rect.left - 220, y: rect.bottom + 4 });
        } : undefined}
        onGroupSelected={onGroupSelected} onUngroupSelected={onUngroupSelected}
        onDuplicateSelection={onDuplicateSelection} onDeleteSelection={onDeleteSelection}
        onExpandAll={expandAll} onCollapseAll={collapseAll}
      />
      <ExplorerSearchBar query={query} onQuery={setQuery} quickFilter={quickFilter} onQuickFilter={setQuickFilter} totalCount={objects.length} matchCount={matchCount} isFiltering={isFiltering} />
      <div
        role="tree"
        aria-label="Scene Hierarchy"
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); closeMenus(); setBgMenu({ x: e.clientX, y: e.clientY }); }}
        className="flex-1 overflow-y-auto studio-scroll py-1"
      >
        {topLevelServices().map((service) => renderService(service.id, 0))}
      </div>

      <StudioExplorerOverlays
        objects={objects} selectedIds={selectedIds} selectedService={selectedService} collapsed={collapsed} clipboardCount={clipboardCount}
        menu={menu} serviceMenu={serviceMenu} bgMenu={bgMenu} picker={picker}
        onCloseMenu={() => setMenu(null)} onCloseServiceMenu={() => setServiceMenu(null)}
        onCloseBgMenu={() => setBgMenu(null)} onClosePicker={() => setPicker(null)}
        onOpenPicker={(next) => { closeMenus(); setPicker(next); }}
        onExpandContainer={(ids) => setCollapsed((prev) => {
          const next = { ...prev };
          ids.forEach((id) => { next[id] = false; });
          return next;
        })}
        onToggleCollapse={toggle} onStartRename={startRename} onAddObject={onAddObject}
        onUpdateObject={onUpdateObject} onDeleteObject={onDeleteObject} onDuplicateObject={onDuplicateObject}
        onFocusObject={onFocusObject} onGroupSelected={onGroupSelected} onUngroupSelected={onUngroupSelected}
        onCutObject={onCutObject} onCopyObject={onCopyObject} onPasteObjects={onPasteObjects}
        onSelectObjects={onSelectObjects} onAddServerScript={onAddServerScript}
        onAddRemoteEvent={onAddRemoteEvent} onOpenInScriptEditor={onOpenInScriptEditor}
        onOpenExperienceSettings={onOpenExperienceSettings} onExpandAll={expandAll} onCollapseAll={collapseAll}
      />
    </div>
  );
};
