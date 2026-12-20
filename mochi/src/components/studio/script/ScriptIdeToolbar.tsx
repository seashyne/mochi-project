// Compact two-row Script IDE header:
// Row 1: Clean document tabs + Sidebar toggle + Back to 3D + Split 3D.
// Row 2: Hierarchy breadcrumb + Context badge + Enabled toggle + Templates dropdown + Run.

import React from 'react';
import {
  Box,
  ChevronRight,
  Code2,
  Columns2,
  FileCode2,
  Loader2,
  PanelLeft,
  Play,
  Trash2,
  X
} from 'lucide-react';
import { scriptBadgeForType } from '@/engine/studio/scriptTargetHelpers';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { ScriptTemplatesMenu } from './ScriptTemplatesMenu';

export interface ScriptIdeToolbarProps {
  openTabs: StudioObject[];
  targetObject: StudioObject | null;
  breadcrumbSegments: string[];
  classLabel: string;
  contextBadge: string;
  isTesting: boolean;
  sidebarOpen: boolean;
  splitMode: boolean;
  onToggleSidebar: () => void;
  onSelectTarget?: (id: string | null) => void;
  onCloseTab: (id: string) => void;
  onBackToViewport?: () => void;
  onToggleSplit?: () => void;
  onApplyTemplate: (label: string, code: string) => void;
  onRunTest: () => void;
  onClearOutput: () => void;
  onToggleEnabled?: (id: string, enabled: boolean) => void;
}

function tabIconColor(type: StudioObjectType): string {
  if (type === 'script') return 'text-studio-success';
  if (type === 'local_script') return 'text-studio-info';
  if (type === 'module_script') return 'text-studio-violet';
  return 'text-studio-warning';
}

export const ScriptIdeToolbar: React.FC<ScriptIdeToolbarProps> = ({
  openTabs,
  targetObject,
  breadcrumbSegments,
  classLabel,
  contextBadge,
  isTesting,
  sidebarOpen,
  splitMode,
  onToggleSidebar,
  onSelectTarget,
  onCloseTab,
  onBackToViewport,
  onToggleSplit,
  onApplyTemplate,
  onRunTest,
  onClearOutput,
  onToggleEnabled
}) => {
  const canToggleEnabled =
    Boolean(onToggleEnabled) &&
    Boolean(targetObject) &&
    (targetObject!.type === 'script' || targetObject!.type === 'local_script');
  const isEnabled = targetObject ? targetObject.visible !== false : true;

  return (
    <div className="shrink-0 select-none">
      {/* Row 1: Clean Document Tab Bar */}
      <div className="h-9 flex items-center justify-between gap-2 px-2 bg-studio-surface border-b border-studio-border/70">
        <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto studio-scroll" role="tablist" aria-label="Studio script targets">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={sidebarOpen ? 'Hide Script Explorer' : 'Show Script Explorer'}
            className={`p-1.5 rounded-md transition-studio-transform duration-fast ease-studio-out shrink-0 ${
              sidebarOpen
                ? 'bg-studio-card text-studio-text'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>

          {onBackToViewport && !splitMode && (
            <button
              type="button"
              onClick={onBackToViewport}
              title="Switch back to 3D World Viewport"
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-studio-card/80 hover:bg-studio-accent/15 border border-studio-border/70 text-studio-text whitespace-nowrap transition-studio-transform duration-fast ease-studio-out shrink-0"
            >
              <Box className="w-3.5 h-3.5 text-studio-info" />
              <span>3D Viewport</span>
            </button>
          )}

          {onSelectTarget && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={!targetObject}
                onClick={() => onSelectTarget(null)}
                className={`relative h-7 flex items-center gap-1.5 px-2.5 rounded-md text-[11px] font-mono whitespace-nowrap transition-studio-transform duration-fast ease-studio-out shrink-0 ${
                  !targetObject
                    ? 'bg-studio-bg text-studio-text font-semibold border border-studio-border/80'
                    : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                }`}
              >
                {!targetObject && <span className="absolute inset-x-2 top-0 h-[2px] rounded-full bg-studio-accent" />}
                <Code2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
                <span>main.luau (World)</span>
              </button>

              {openTabs.map((obj) => {
                const active = targetObject?.id === obj.id;
                return (
                  <div
                    key={obj.id}
                    className={`relative h-7 flex items-center rounded-md transition-studio-transform duration-fast ease-studio-out shrink-0 max-w-[200px] group ${
                      active
                        ? 'bg-studio-bg text-studio-text border border-studio-border/80'
                        : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                    }`}
                  >
                    {active && <span className="absolute inset-x-2 top-0 h-[2px] rounded-full bg-studio-accent" />}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={`${obj.name} (${scriptBadgeForType(obj.type)})`}
                      onClick={() => onSelectTarget(obj.id)}
                      className="flex items-center gap-1.5 ps-2.5 pe-1.5 h-full text-[11px] font-mono min-w-0"
                    >
                      <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${tabIconColor(obj.type)}`} />
                      <span className={`truncate ${active ? 'font-semibold' : ''}`}>{obj.name}</span>
                      <span className="px-1 rounded bg-studio-surface text-[9px] text-studio-muted shrink-0">
                        {scriptBadgeForType(obj.type)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Close ${obj.name} tab`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(obj.id);
                      }}
                      className="p-0.5 me-1 rounded text-studio-muted/70 hover:text-studio-text hover:bg-studio-card opacity-0 group-hover:opacity-100 focus:opacity-100 transition-studio-transform duration-fast ease-studio-out"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleSplit && (
            <button
              type="button"
              onClick={onToggleSplit}
              title="Toggle side-by-side 3D Viewport + Script Editor"
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                splitMode
                  ? 'bg-studio-accent/18 border-studio-accent/60 text-studio-accent'
                  : 'bg-studio-card/70 border-studio-border/70 text-studio-muted hover:text-studio-text'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split 3D</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Hierarchy Breadcrumb + Templates Dropdown + Run */}
      <div className="h-8 px-3 bg-studio-panel border-b border-studio-border/55 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0 text-[11px] overflow-hidden">
          {breadcrumbSegments.map((seg, idx) => (
            <React.Fragment key={`${seg}_${idx}`}>
              {idx > 0 && <ChevronRight className="w-3 h-3 text-studio-muted/60 shrink-0" />}
              <span
                className={
                  idx === breadcrumbSegments.length - 1
                    ? 'font-mono font-semibold text-studio-text truncate'
                    : 'text-studio-muted truncate'
                }
              >
                {seg}
              </span>
            </React.Fragment>
          ))}
          <span className="ms-1.5 px-1.5 py-0.2 rounded bg-studio-card border border-studio-border/60 text-[10px] font-mono text-studio-muted shrink-0">
            {classLabel} · {contextBadge}
          </span>
          {canToggleEnabled && targetObject && onToggleEnabled && (
            <button
              type="button"
              onClick={() => onToggleEnabled(targetObject.id, !isEnabled)}
              className={`ms-1 px-1.5 py-0.2 rounded text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out shrink-0 ${
                isEnabled
                  ? 'bg-studio-success/15 text-studio-success hover:bg-studio-success/25'
                  : 'bg-studio-warning/15 text-studio-warning hover:bg-studio-warning/25'
              }`}
            >
              {isEnabled ? 'Enabled' : 'Disabled'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ScriptTemplatesMenu onApplyTemplate={onApplyTemplate} />

          <button
            type="button"
            disabled={isTesting}
            onClick={onRunTest}
            title="Run & Test Script"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-studio-accent/20 hover:bg-studio-accent/30 border border-studio-accent/50 disabled:opacity-50 text-studio-text text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            {isTesting ? (
              <Loader2 className="w-3 h-3 animate-spin text-studio-accent" />
            ) : (
              <Play className="w-3 h-3 fill-current text-studio-accent" />
            )}
            <span>Run</span>
          </button>

          <button
            type="button"
            onClick={onClearOutput}
            title="Clear Console Output"
            className="p-1 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/70 transition-studio-transform duration-fast ease-studio-out"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
