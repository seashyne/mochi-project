// Layout customization tab inside StudioWorkspaceCustomizer:
// 1-click workspace layout presets with miniature schematics, panel toggles,
// and user-saved custom dock layouts persisted to localStorage.

import React, { useState } from 'react';
import { Check, LayoutGrid, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import {
  WORKSPACE_PRESETS,
  type CustomSavedLayout,
  type WorkspaceLayoutPreset,
  type WorkspacePresetId
} from '../layout/layoutPresets';
import type { StudioPanelName } from './ribbonTypes';

export interface WorkspaceLayoutTabProps {
  activePresetId: WorkspacePresetId | null;
  panels: Record<StudioPanelName, boolean>;
  customLayouts: CustomSavedLayout[];
  onApplyPreset: (preset: WorkspaceLayoutPreset) => void;
  onApplyCustomLayout: (saved: CustomSavedLayout) => void;
  onSaveCustomLayout: (name: string) => void;
  onDeleteCustomLayout: (id: string) => void;
  onTogglePanel: (panel: StudioPanelName) => void;
  onResetLayout: () => void;
}

const PANEL_ITEMS: { id: StudioPanelName; label: string }[] = [
  { id: 'toolbox', label: 'Toolbox' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'properties', label: 'Properties' },
  { id: 'output', label: 'Output' }
];

const PresetGlyph: React.FC<{ id: WorkspacePresetId }> = ({ id }) => {
  const block = 'rounded-[2px] border border-studio-border/80 bg-studio-card';
  const vp = 'rounded-[2px] border border-studio-accent/60 bg-studio-accent/20';

  if (id === 'zen_viewport') {
    return <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex"><div className={`${vp} flex-1`} /></div>;
  }
  if (id === 'wide_viewport') {
    return (
      <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex gap-1">
        <div className="flex flex-col gap-1 flex-[3]"><div className={`${vp} flex-[3]`} /><div className={`${block} flex-1`} /></div>
        <div className="flex flex-col gap-1 flex-1"><div className={`${block} flex-1`} /><div className={`${block} flex-1`} /></div>
      </div>
    );
  }
  if (id === 'map_builder') {
    return (
      <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex gap-1">
        <div className={`${block} flex-[1.2]`} />
        <div className={`${vp} flex-[2.8]`} />
        <div className={`${block} flex-1`} />
      </div>
    );
  }
  if (id === 'scripting') {
    return (
      <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex gap-1">
        <div className={`${block} flex-1`} />
        <div className="flex flex-col gap-1 flex-[2.6]"><div className={`${vp} flex-[1.4]`} /><div className={`${block} flex-1`} /></div>
        <div className={`${block} flex-1`} />
      </div>
    );
  }
  if (id === 'left_handed') {
    return (
      <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex gap-1">
        <div className="flex flex-col gap-1 flex-1"><div className={`${block} flex-1`} /><div className={`${block} flex-1`} /></div>
        <div className="flex flex-col gap-1 flex-[2.4]"><div className={`${vp} flex-[3]`} /><div className={`${block} flex-1`} /></div>
        <div className={`${block} flex-1`} />
      </div>
    );
  }
  return (
    <div className="w-full h-10 p-1 rounded bg-studio-bg border border-studio-border flex gap-1">
      <div className={`${block} flex-1`} />
      <div className="flex flex-col gap-1 flex-[2.4]"><div className={`${vp} flex-[3]`} /><div className={`${block} flex-1`} /></div>
      <div className="flex flex-col gap-1 flex-1"><div className={`${block} flex-1`} /><div className={`${block} flex-1`} /></div>
    </div>
  );
};

export const WorkspaceLayoutTab: React.FC<WorkspaceLayoutTabProps> = ({
  activePresetId,
  panels,
  customLayouts,
  onApplyPreset,
  onApplyCustomLayout,
  onSaveCustomLayout,
  onDeleteCustomLayout,
  onTogglePanel,
  onResetLayout
}) => {
  const { t } = useI18n();
  const [nameInput, setNameInput] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    onSaveCustomLayout(nameInput.trim());
    setNameInput('');
  };

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-studio-muted">
            {t.pages.workspacePresetsHeading}
          </h3>
          <button
            type="button"
            onClick={onResetLayout}
            className="flex items-center gap-1.5 px-2.5 py-1 studio-control border border-studio-border bg-studio-card text-studio-muted hover:text-studio-text hover:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.pages.resetPanels}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {WORKSPACE_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyPreset(preset)}
                className={`text-start studio-card-token border transition-studio-transform duration-fast ease-studio-out space-y-2 ${
                  isActive
                    ? 'border-studio-accent bg-studio-accent/15 text-studio-text shadow-sm'
                    : 'border-studio-border bg-studio-surface hover:border-studio-accent/60 text-studio-text'
                }`}
              >
                <PresetGlyph id={preset.id} />
                <div>
                  <div className="text-xs font-semibold truncate">{preset.name}</div>
                  <div className="text-[11px] text-studio-muted line-clamp-2 mt-0.5">{preset.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 pt-3 border-t border-studio-border">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-studio-muted">
          {t.pages.panelLayout}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PANEL_ITEMS.map((item) => {
            const visible = panels[item.id];
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={visible}
                onClick={() => onTogglePanel(item.id)}
                className={`flex items-center gap-2 studio-control border transition-studio-transform duration-fast ease-studio-out ${
                  visible
                    ? 'border-studio-accent/60 bg-studio-accent/15 text-studio-text font-medium'
                    : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                  visible ? 'border-studio-accent bg-studio-accent/30' : 'border-studio-border'
                }`}>
                  {visible && <Check className="w-2.5 h-2.5 text-studio-text" />}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 pt-3 border-t border-studio-border">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-studio-muted">
          {t.pages.workspaceSavedHeading}
        </h3>
        <form onSubmit={handleSave} className="flex items-center gap-2">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder={t.pages.workspaceSavePlaceholder}
            maxLength={40}
            className="flex-1 studio-control bg-studio-bg border border-studio-border text-studio-text placeholder:text-studio-muted/70 focus:outline-none focus:border-studio-accent"
          />
          <button
            type="submit"
            disabled={!nameInput.trim()}
            className="flex items-center gap-1.5 studio-control border border-studio-accent/60 bg-studio-accent/20 text-studio-text font-semibold hover:bg-studio-accent/30 disabled:opacity-40 transition-studio-transform duration-fast ease-studio-out shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.pages.workspaceSaveBtn}</span>
          </button>
        </form>

        {customLayouts.length > 0 && (
          <div className="space-y-1.5">
            {customLayouts.map((saved) => (
              <div
                key={saved.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-surface border border-studio-border"
              >
                <button
                  type="button"
                  onClick={() => onApplyCustomLayout(saved)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-start text-xs font-medium text-studio-text hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-studio-accent shrink-0" />
                  <span className="truncate">{saved.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${saved.name}`}
                  onClick={() => onDeleteCustomLayout(saved.id)}
                  className="p-1 rounded text-studio-muted hover:text-studio-danger hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
