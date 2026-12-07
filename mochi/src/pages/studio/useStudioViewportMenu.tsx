// Controller hook for the 3D Viewport custom context menu (stationary RMB < 4px).
// Preserves multi-selection when right-clicking an already-selected part and syncs grid toggle.

import { useCallback, useState } from 'react';
import type { StudioDocumentApi } from '../../components/studio/useStudioDocument';
import type { StudioScene } from '../../engine/studio/studioScene';
import { StudioViewportContextMenu } from '../../components/studio/shell/StudioViewportContextMenu';
import { useStudioPreferences } from '../../store/useStudioPreferences';
import { applyBatchOrSingleObjectUpdate } from './studioPageActions';

export interface UseStudioViewportMenuInput {
  doc: StudioDocumentApi;
  sceneEngine: StudioScene;
  onOpenInScriptEditor?: (id: string) => void;
}

export function useStudioViewportMenu({ doc, sceneEngine, onOpenInScriptEditor }: UseStudioViewportMenuInput) {
  const [menu, setMenu] = useState<{ hitId: string | null; x: number; y: number } | null>(null);
  const showGrid = useStudioPreferences((s) => s.showGrid);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);

  const openViewportMenu = useCallback(
    (hitObjectId: string | null, clientX: number, clientY: number) => {
      if (hitObjectId && !doc.selectedIds.includes(hitObjectId)) {
        doc.select([hitObjectId]);
      }
      setMenu({ hitId: hitObjectId, x: clientX, y: clientY });
    },
    [doc]
  );

  const hitObject = menu?.hitId ? doc.objects.find((o) => o.id === menu.hitId) ?? null : null;
  const activeIds =
    hitObject && doc.selectedIds.length > 1 && doc.selectedIds.includes(hitObject.id)
      ? doc.selectedIds
      : hitObject
        ? [hitObject.id]
        : doc.selectedIds;

  const menuNode = menu ? (
    <StudioViewportContextMenu
      hitObject={hitObject}
      selectedCount={activeIds.length}
      x={menu.x}
      y={menu.y}
      canPaste={doc.clipboardCount > 0}
      gridVisible={showGrid}
      onClose={() => setMenu(null)}
      onFocus={() => sceneEngine.focusSelection?.()}
      onCut={() => { if (activeIds.length > 0) doc.cutObjects(activeIds); }}
      onCopy={() => { if (activeIds.length > 0) doc.copyObjects(activeIds); }}
      onPaste={() => doc.pasteObjects()}
      onDuplicate={() => { if (activeIds.length > 0) doc.duplicateObjects(activeIds); }}
      onGroup={doc.groupSelected}
      onUngroup={doc.ungroupSelected}
      onToggleAnchor={(id) => {
        const current = doc.objects.find((o) => o.id === id);
        if (!current) return;
        applyBatchOrSingleObjectUpdate(doc.selectedIds, id, { anchored: current.anchored === false }, doc.updateObject);
      }}
      onToggleCanCollide={(id, next) =>
        applyBatchOrSingleObjectUpdate(doc.selectedIds, id, { canCollide: next }, doc.updateObject)
      }
      onToggleVisible={(id, next) =>
        applyBatchOrSingleObjectUpdate(doc.selectedIds, id, { visible: next }, doc.updateObject)
      }
      onToggleLock={(id, next) =>
        applyBatchOrSingleObjectUpdate(doc.selectedIds, id, { locked: next }, doc.updateObject)
      }
      onOpenScript={onOpenInScriptEditor}
      onDelete={() => { if (activeIds.length > 0) doc.deleteObjects(activeIds); }}
      onInsertPart={(type) => {
        const picked = type !== 'script' ? sceneEngine.pickWorldPoint?.(menu.x, menu.y, 0) : null;
        const id = doc.addObject(type, {
          parentId: null,
          serviceId: type === 'script' ? 'serverscriptservice' : 'workspace',
          ...(picked ? { position: { x: picked.x, y: Number((picked.y + 1).toFixed(2)), z: picked.z } } : {})
        });
        if (type === 'script') onOpenInScriptEditor?.(id);
      }}
      onSelectAll={doc.selectAll}
      onToggleGrid={() => {
        const next = !showGrid;
        updatePreferences({ showGrid: next });
        sceneEngine.setGridVisible?.(next);
      }}
    />
  ) : null;

  return { openViewportMenu, menuNode };
}
