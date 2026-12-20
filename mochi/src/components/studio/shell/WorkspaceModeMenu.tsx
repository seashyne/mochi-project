// 1-click Top Bar Workspace Mode Switcher popover: jump between the 6 Studio
// workspace layouts, user-saved layouts, ribbon/density modes, or full Settings.

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, LayoutDashboard, SlidersHorizontal } from 'lucide-react';
import {
  WORKSPACE_PRESETS,
  type CustomSavedLayout,
  type WorkspaceLayoutPreset,
  type WorkspacePresetId
} from '../layout/layoutPresets';
import {
  useStudioUiTokens,
  type StudioDensity,
  type StudioRibbonMode
} from '@/store/useStudioUiTokens';
import type { CustomizerTab } from './StudioWorkspaceCustomizer';

export interface WorkspaceModeMenuProps {
  activePresetId?: WorkspacePresetId | null;
  customLayouts?: CustomSavedLayout[];
  onApplyPreset?: (preset: WorkspaceLayoutPreset) => void;
  onApplyCustomLayout?: (saved: CustomSavedLayout) => void;
  onOpenCustomizer: (tab?: CustomizerTab) => void;
}

const RIBBON_MODES: { id: StudioRibbonMode; label: string }[] = [
  { id: 'full', label: 'Full' },
  { id: 'compact', label: 'Compact' },
  { id: 'hidden', label: 'Hidden' }
];

const DENSITY_MODES: { id: StudioDensity; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'default', label: 'Standard' },
  { id: 'comfortable', label: 'Comfy' }
];

export const WorkspaceModeMenu: React.FC<WorkspaceModeMenuProps> = ({
  activePresetId = 'balanced',
  customLayouts = [],
  onApplyPreset,
  onApplyCustomLayout,
  onOpenCustomizer
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ribbonMode = useStudioUiTokens((s) => s.ribbonMode);
  const density = useStudioUiTokens((s) => s.density);
  const updateTokens = useStudioUiTokens((s) => s.updateTokens);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activePreset = WORKSPACE_PRESETS.find((p) => p.id === activePresetId);
  const label = activePreset ? activePreset.name : 'Custom Layout';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="studio-customize-workspace-btn"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => (onApplyPreset ? setOpen((v) => !v) : onOpenCustomizer('layout'))}
        title="Switch workspace mode or customize Studio UI & preferences"
        className={`h-7 flex items-center gap-1.5 px-2.5 rounded-[var(--studio-radius-control)] border text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
          open
            ? 'bg-studio-accent/18 border-studio-accent/55 text-studio-text'
            : 'bg-studio-card/75 border-studio-border/55 text-studio-text hover:bg-studio-card hover:border-studio-accent/45'
        }`}
      >
        <LayoutDashboard className="w-3.5 h-3.5 text-studio-accent shrink-0" />
        <span className="hidden xl:inline max-w-[120px] truncate">{label}</span>
        {onApplyPreset && <ChevronDown className="w-3 h-3 text-studio-muted shrink-0" />}
      </button>

      {open && onApplyPreset && (
        <div
          data-testid="studio-workspace-mode-popover"
          className="absolute end-0 top-full mt-1.5 w-72 p-2.5 rounded-xl bg-studio-panel border border-studio-border shadow-2xl z-50 space-y-2.5"
        >
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold text-studio-muted">Workspace Mode</span>
            <span className="text-[10px] text-studio-muted/80">1-click dock presets</span>
          </div>

          <div className="grid grid-cols-1 gap-1">
            {WORKSPACE_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`workspace-mode-option-${preset.id}`}
                  onClick={() => {
                    onApplyPreset(preset);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-start transition-studio-transform duration-fast ease-studio-out ${
                    active
                      ? 'border-studio-accent/55 bg-studio-accent/16 text-studio-text'
                      : 'border-transparent hover:bg-studio-card/75 text-studio-text'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold truncate">{preset.name}</span>
                    <span className="block text-[10px] text-studio-muted truncate">{preset.subtitle}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-studio-accent shrink-0" />}
                </button>
              );
            })}
          </div>

          {customLayouts.length > 0 && onApplyCustomLayout && (
            <div className="pt-2 border-t border-studio-border/50 space-y-1">
              <div className="px-1 text-[10px] font-semibold text-studio-muted">Saved Layouts</div>
              {customLayouts.slice(0, 4).map((saved) => (
                <button
                  key={saved.id}
                  type="button"
                  onClick={() => {
                    onApplyCustomLayout(saved);
                    setOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1 rounded-lg text-xs text-studio-text hover:bg-studio-card/75 transition-studio-transform duration-fast ease-studio-out text-start"
                >
                  <LayoutDashboard className="w-3 h-3 text-studio-info shrink-0" />
                  <span className="truncate">{saved.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-studio-border/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-studio-muted">Ribbon</span>
              <div className="flex items-center gap-1">
                {RIBBON_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateTokens({ ribbonMode: m.id })}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                      ribbonMode === m.id
                        ? 'bg-studio-accent/20 text-studio-accent font-semibold'
                        : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-studio-muted">Density</span>
              <div className="flex items-center gap-1">
                {DENSITY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateTokens({ density: m.id })}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                      density === m.id
                        ? 'bg-studio-accent/20 text-studio-accent font-semibold'
                        : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-studio-border/50 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenCustomizer('layout'); }}
              className="flex-1 py-1.5 px-2 rounded-lg bg-studio-card hover:bg-studio-card/90 border border-studio-border/70 text-[11px] font-semibold text-studio-text transition-studio-transform duration-fast ease-studio-out"
            >
              Manage Layouts
            </button>
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenCustomizer('preferences'); }}
              className="flex-1 py-1.5 px-2 rounded-lg bg-studio-accent/18 hover:bg-studio-accent/25 border border-studio-accent/45 text-[11px] font-semibold text-studio-accent inline-flex items-center justify-center gap-1 transition-studio-transform duration-fast ease-studio-out"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Preferences</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
