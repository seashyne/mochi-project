// Categorized keyboard shortcuts reference inside Studio Settings & Workspace Center.

import React from 'react';

interface ShortcutGroup {
  title: string;
  items: { keys: string[]; desc: string }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Transform & Viewport',
    items: [
      { keys: ['W'], desc: 'Move / Translate gizmo' },
      { keys: ['E'], desc: 'Rotate gizmo' },
      { keys: ['R'], desc: 'Scale gizmo (or rotate placement +90°)' },
      { keys: ['Ctrl', 'L'], desc: 'Toggle Local / World transform space' },
      { keys: ['F'], desc: 'Frame / Focus selected object' },
      { keys: ['Right Drag'], desc: 'Orbit camera around target' },
      { keys: ['Middle Drag'], desc: 'Pan camera in screen plane' },
      { keys: ['WASD + Q/E'], desc: 'Fly camera (when Fly mode enabled)' }
    ]
  },
  {
    title: 'Scene & Editing',
    items: [
      { keys: ['Ctrl', 'K'], desc: 'Open Global Command Palette' },
      { keys: ['Ctrl', 'I'], desc: 'Quick Insert 3D part or component' },
      { keys: ['Ctrl', 'D'], desc: 'Duplicate selected parts' },
      { keys: ['Ctrl', 'G'], desc: 'Group selected parts into Model' },
      { keys: ['Ctrl', 'Z'], desc: 'Undo last change' },
      { keys: ['Ctrl', 'Y'], desc: 'Redo change' },
      { keys: ['F2'], desc: 'Rename selected part in Explorer' },
      { keys: ['Del'], desc: 'Delete selection' }
    ]
  },
  {
    title: 'Project & Testing',
    items: [
      { keys: ['Ctrl', 'S'], desc: 'Save project to Disk & Cloud' },
      { keys: ['Ctrl', 'O'], desc: 'Import .mochi archive file' },
      { keys: ['Ctrl', 'Shift', 'S'], desc: 'Export .mochi archive file' },
      { keys: ['F5'], desc: 'Start instant Playtest session' },
      { keys: ['Ctrl', '/'], desc: 'Focus bottom Lua command bar' },
      { keys: ['Esc'], desc: 'Stop Playtest / clear selection / cancel stamp' }
    ]
  }
];

export const WorkspaceShortcutsTab: React.FC = () => (
  <div className="space-y-4">
    <div>
      <h3 className="text-xs font-semibold text-studio-text">Studio Keyboard Shortcuts</h3>
      <p className="text-[11px] text-studio-muted">
        Standard 3D authoring controls across Windows, Linux, and macOS (Cmd replaces Ctrl)
      </p>
    </div>

    <div className="space-y-3">
      {GROUPS.map((group) => (
        <section
          key={group.title}
          className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-2"
        >
          <div className="text-xs font-semibold text-studio-text">{group.title}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
            {group.items.map((item) => (
              <div
                key={item.desc}
                className="flex items-center justify-between gap-2 py-1 border-b border-studio-border/30 last:border-b-0"
              >
                <span className="text-xs text-studio-muted truncate">{item.desc}</span>
                <span className="flex items-center gap-1 shrink-0">
                  {item.keys.map((k) => (
                    <kbd
                      key={k}
                      className="px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border/80 text-[10px] font-medium text-studio-text"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  </div>
);
