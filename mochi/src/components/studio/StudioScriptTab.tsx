// Pro Script Workspace: Document Tab Bar ([3D Viewport] + real Script/LocalScript/ModuleScript tabs),
// Split 3D + Code mode, +Script creators, script.Parent context breadcrumb, and Luau Cookbook recipes.

import React from 'react';
import { Box, Code2, Columns2, FileCode2, Plus, Sparkles } from 'lucide-react';
import { ScriptConsole } from './ScriptConsole';
import { STUDIO_SCRIPT_COOKBOOK } from './studioScriptCookbook';
import type { LuaLogEntry } from '../../engine/lua';
import { isBoilerplatePartStub, isEditableScriptTabObject, scriptBadgeForType } from '../../engine/studio/scriptTargetHelpers';
import { getStudioService, type StudioServiceId } from '../../engine/studio/services';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';

export interface StudioScriptTabProps {
  code: string;
  onCodeChange: (code: string) => void;
  objects?: StudioObject[];
  activeScriptTargetId?: string | null;
  onSelectScriptTarget?: (id: string | null) => void;
  onObjectScriptChange?: (id: string, code: string) => void;
  onRunTest: (codeOverride?: string) => void;
  isTesting: boolean;
  logs: LuaLogEntry[];
  executionTimeMs: number | null;
  hasError: boolean;
  errorMessage: string | null;
  onClear: () => void;
  onBackToViewport?: () => void;
  onCreateScript?: (type: Extract<StudioObjectType, 'script' | 'local_script' | 'module_script'>, serviceId: StudioServiceId) => void;
  splitMode?: boolean;
  onToggleSplit?: () => void;
}

export const StudioScriptTab: React.FC<StudioScriptTabProps> = (props) => {
  const {
    code,
    onCodeChange,
    objects = [],
    activeScriptTargetId = null,
    onSelectScriptTarget,
    onObjectScriptChange,
    onRunTest,
    onBackToViewport,
    onCreateScript,
    splitMode = false,
    onToggleSplit
  } = props;

  const targetObject = activeScriptTargetId
    ? objects.find((obj) => obj.id === activeScriptTargetId) ?? null
    : null;

  const scriptableTabs = objects.filter((obj) =>
    isEditableScriptTabObject(obj, activeScriptTargetId)
  );

  const activeCode = targetObject ? (targetObject.luaScript ?? '') : code;
  const classLabel =
    targetObject?.type === 'module_script'
      ? 'ModuleScript'
      : targetObject?.type === 'local_script'
        ? 'LocalScript'
        : targetObject?.type === 'script'
          ? 'Script'
          : targetObject?.type;
  const activeTitle = targetObject
    ? `${targetObject.name} (${classLabel}) - Luau Editor`
    : 'Studio Lua 5.4 Script Editor';

  const parentObject = targetObject?.parentId
    ? objects.find((o) => o.id === targetObject.parentId) ?? null
    : null;
  const parentLabel = targetObject
    ? parentObject
      ? `${parentObject.name} (${parentObject.type})`
      : getStudioService(targetObject.serviceId ?? 'workspace')?.name ?? 'Workspace'
    : 'Workspace (Global World Script)';

  const handleCodeChange = (next: string) => {
    if (targetObject && onObjectScriptChange) {
      onObjectScriptChange(targetObject.id, next);
    } else {
      onCodeChange(next);
    }
  };

  const handleApplyRecipe = (label: string, recipeCode: string) => {
    const trimmed = activeCode.trim();
    const isReplaceable = !trimmed || (targetObject ? isBoilerplatePartStub(targetObject) : false);
    handleCodeChange(isReplaceable ? recipeCode : `${activeCode.trimEnd()}\n\n-- Recipe: ${label}\n${recipeCode}`);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full h-full bg-studio-panel">
      {/* Document Tab Bar */}
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 bg-studio-surface border-b border-studio-border shrink-0">
        <div
          className="flex items-center gap-1 overflow-x-auto min-w-0 studio-scroll"
          role="tablist"
          aria-label="Studio script targets"
        >
          {onBackToViewport && !splitMode && (
            <button
              type="button"
              onClick={onBackToViewport}
              title="Switch back to 3D World Viewport"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-studio-card hover:bg-studio-accent/15 border border-studio-border text-studio-text whitespace-nowrap transition-colors shrink-0"
            >
              <Box className="w-3.5 h-3.5 text-studio-info" />
              <span>3D Viewport</span>
            </button>
          )}

          {onSelectScriptTarget && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={!targetObject}
                onClick={() => onSelectScriptTarget(null)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition-colors shrink-0 ${
                  !targetObject
                    ? 'bg-studio-accent/20 border border-studio-accent/50 text-studio-text font-semibold'
                    : 'bg-studio-card/70 border border-studio-border text-studio-muted hover:text-studio-text'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-studio-accent" />
                <span>main.luau (World)</span>
              </button>

              {scriptableTabs.map((obj) => {
                const active = targetObject?.id === obj.id;
                const badge = scriptBadgeForType(obj.type);
                return (
                  <button
                    key={obj.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectScriptTarget(obj.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-studio-accent/20 border border-studio-accent/50 text-studio-text font-semibold'
                        : 'bg-studio-card/70 border border-studio-border text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-studio-info" />
                    <span>{obj.name}</span>
                    <span className="px-1 py-0.2 rounded bg-studio-bg text-[9px] text-studio-muted">
                      {badge}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onCreateScript && (
            <>
              <button
                type="button"
                onClick={() => onCreateScript('script', 'serverscriptservice')}
                title="Create new Server Script in ServerScriptService"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-studio-success/15 hover:bg-studio-success/25 text-studio-success text-[11px] font-semibold transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Script</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateScript('local_script', 'starterplayer')}
                title="Create new LocalScript in StarterPlayer"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-studio-info/15 hover:bg-studio-info/25 text-studio-info text-[11px] font-semibold transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Local</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateScript('module_script', 'replicatedstorage')}
                title="Create new ModuleScript in ReplicatedStorage"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-studio-violet/15 hover:bg-studio-violet/25 text-studio-violet text-[11px] font-semibold transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Module</span>
              </button>
            </>
          )}

          {onToggleSplit && (
            <button
              type="button"
              onClick={onToggleSplit}
              title="Toggle side-by-side 3D Viewport + Script Editor"
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                splitMode
                  ? 'bg-studio-accent/20 border-studio-accent text-studio-accent'
                  : 'bg-studio-card border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split 3D</span>
            </button>
          )}
        </div>
      </div>

      {/* Script Context & Quick Cookbook Strip */}
      <div className="px-3 py-1.5 bg-studio-bg/60 border-b border-studio-border/60 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="text-[11px] text-studio-muted flex items-center gap-1.5 min-w-0 truncate">
          <span className="font-semibold text-studio-text">script.Parent:</span>
          <span className="font-mono text-studio-accent truncate">{parentLabel}</span>
          <span className="hidden xl:inline text-studio-muted/75">
            - Controls Workspace, Parts, Players, TweenService, Lighting, UI &amp; Remotes
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          <Sparkles className="w-3 h-3 text-studio-accent shrink-0" />
          {STUDIO_SCRIPT_COOKBOOK.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => handleApplyRecipe(recipe.label, recipe.code)}
              title={`Insert ${recipe.label} snippet`}
              className="px-2 py-0.5 rounded bg-studio-card hover:bg-studio-accent/20 border border-studio-border text-[10px] font-medium text-studio-muted hover:text-studio-text whitespace-nowrap transition-colors"
            >
              {recipe.label}
            </button>
          ))}
        </div>
      </div>

      {/* Full-Bleed CodeMirror Console */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <ScriptConsole
          title={activeTitle}
          code={activeCode}
          onCodeChange={handleCodeChange}
          onRunTest={() => onRunTest(activeCode)}
          isTesting={props.isTesting}
          logs={props.logs}
          executionTimeMs={props.executionTimeMs}
          hasError={props.hasError}
          errorMessage={props.errorMessage}
          onClear={props.onClear}
          showLogs={false}
          fullHeight
        />
      </div>
    </div>
  );
};
