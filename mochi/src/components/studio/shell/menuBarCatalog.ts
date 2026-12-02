// Dropdown menu schema for StudioMenuBar (File, Edit, View, Test).

export interface StudioMenuActions {
  onNewProject?: () => void;
  onOpenProjectManager?: () => void;
  onOpenExperienceSettings?: () => void;
  onSave?: () => void;
  onSaveSnapshot?: () => void;
  onSaveAsCopy?: () => void;
  onImportProject?: () => void;
  onExportProject?: () => void;
  onPublish?: () => void;
  onExit?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onSelectAll?: () => void;
  hasSelection?: boolean;
  panels?: Record<'toolbox' | 'explorer' | 'properties' | 'output', boolean>;
  onTogglePanel?: (panel: 'toolbox' | 'explorer' | 'properties' | 'output') => void;
  onPlaytest?: () => void;
  onRunScript?: () => void;
  onBakeLightmap?: () => void;
  onFocusSelection?: () => void;
  onResetPanels?: () => void;
  onOpenCustomizer?: (tab?: 'layout' | 'tokens' | 'preferences' | 'shortcuts') => void;
  onOpenCommandPalette?: () => void;
  onOpenQuickInsert?: () => void;
}

export interface MenuItem {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onSelect?: () => void;
  separator?: boolean;
  checked?: boolean;
}

export function buildStudioMenus(actions: StudioMenuActions): { label: string; items: MenuItem[] }[] {
  const panels = actions.panels;
  return [
    {
      label: 'File',
      items: [
        { label: 'New Project', shortcut: 'Ctrl+N', onSelect: actions.onNewProject },
        { label: 'Project Manager & Snapshots...', onSelect: actions.onOpenProjectManager },
        { label: 'Experience Settings...', shortcut: 'Alt+S', onSelect: actions.onOpenExperienceSettings },
        { label: '', separator: true },
        { label: 'Save Project', shortcut: 'Ctrl+S', onSelect: actions.onSave },
        { label: 'Save Checkpoint Snapshot', onSelect: actions.onSaveSnapshot },
        { label: 'Save As / Duplicate', onSelect: actions.onSaveAsCopy },
        { label: '', separator: true },
        { label: 'Import Project (.mochi)...', shortcut: 'Ctrl+O', onSelect: actions.onImportProject },
        { label: 'Export Project (.mochi)...', shortcut: 'Ctrl+Shift+S', onSelect: actions.onExportProject },
        { label: 'Publish Release...', onSelect: actions.onPublish },
        { label: '', separator: true },
        { label: 'Close Project', onSelect: actions.onExit }
      ]
    },
    {
      label: 'Edit',
      items: [
        { label: 'Command Palette...', shortcut: 'Ctrl+K', onSelect: actions.onOpenCommandPalette },
        { label: 'Quick Insert Object...', shortcut: 'Ctrl+I', onSelect: actions.onOpenQuickInsert },
        { label: '', separator: true },
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !actions.canUndo, onSelect: actions.onUndo },
        { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !actions.canRedo, onSelect: actions.onRedo },
        { label: '', separator: true },
        { label: 'Duplicate', shortcut: 'Ctrl+D', disabled: !actions.hasSelection, onSelect: actions.onDuplicate },
        { label: 'Delete', shortcut: 'Del', disabled: !actions.hasSelection, onSelect: actions.onDelete },
        { label: 'Select All', shortcut: 'Ctrl+A', onSelect: actions.onSelectAll }
      ]
    },
    {
      label: 'View',
      items: [
        { label: 'Toolbox', disabled: !panels, checked: panels?.toolbox, onSelect: () => actions.onTogglePanel?.('toolbox') },
        { label: 'Explorer', disabled: !panels, checked: panels?.explorer, onSelect: () => actions.onTogglePanel?.('explorer') },
        { label: 'Properties', disabled: !panels, checked: panels?.properties, onSelect: () => actions.onTogglePanel?.('properties') },
        { label: 'Output', disabled: !panels, checked: panels?.output, onSelect: () => actions.onTogglePanel?.('output') },
        { label: '', separator: true },
        { label: 'Focus Selection', shortcut: 'F', disabled: !actions.hasSelection, onSelect: actions.onFocusSelection },
        { label: 'Customize Workspace & Layouts...', onSelect: () => actions.onOpenCustomizer?.('layout') },
        { label: 'Studio Preferences & Controls...', onSelect: () => actions.onOpenCustomizer?.('preferences') },
        { label: 'Reset Workspace Layout', onSelect: actions.onResetPanels }
      ]
    },
    {
      label: 'Test',
      items: [
        { label: 'Playtest Scene', shortcut: 'F5', onSelect: actions.onPlaytest },
        { label: 'Run Lua Script', onSelect: actions.onRunScript },
        { label: 'Bake Lightmap (UV2)', onSelect: actions.onBakeLightmap }
      ]
    }
  ];
}
