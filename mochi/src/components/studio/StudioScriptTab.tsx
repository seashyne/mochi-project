// Full-bleed Pro Script IDE: collapsible Script Explorer sidebar, clean closable document tabs,
// hierarchy breadcrumb + Templates dropdown, borderless CodeMirror 6, and diagnostic status bar.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import type { LuaLogEntry } from '../../engine/lua';
import {
  isBoilerplatePartStub,
  isEditableScriptTabObject,
  scriptBadgeForType
} from '../../engine/studio/scriptTargetHelpers';
import { getStudioService, type StudioServiceId } from '../../engine/studio/services';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';
import { CodeMirrorEditor } from './editor/CodeMirrorEditor';
import type { LuaSyntaxError } from './editor/luaSyntaxChecker';
import { ScriptIdeSidebar } from './script/ScriptIdeSidebar';
import { ScriptIdeStatusBar } from './script/ScriptIdeStatusBar';
import { ScriptIdeToolbar } from './script/ScriptIdeToolbar';

export interface StudioScriptTabProps {
  code: string;
  onCodeChange: (code: string) => void;
  objects?: StudioObject[];
  activeScriptTargetId?: string | null;
  onSelectScriptTarget?: (id: string | null) => void;
  onObjectScriptChange?: (id: string, code: string) => void;
  onToggleScriptEnabled?: (id: string, enabled: boolean) => void;
  onRunTest: (codeOverride?: string) => void;
  isTesting: boolean;
  logs: LuaLogEntry[];
  executionTimeMs: number | null;
  hasError: boolean;
  errorMessage: string | null;
  onClear: () => void;
  onBackToViewport?: () => void;
  onCreateScript?: (
    type: Extract<StudioObjectType, 'script' | 'local_script' | 'module_script'>,
    serviceId: StudioServiceId
  ) => void;
  splitMode?: boolean;
  onToggleSplit?: () => void;
}

function classNameFor(type: StudioObjectType | undefined): string {
  if (type === 'module_script') return 'ModuleScript';
  if (type === 'local_script') return 'LocalScript';
  if (type === 'script') return 'Script';
  return type ?? 'World';
}

export const StudioScriptTab: React.FC<StudioScriptTabProps> = ({
  code,
  onCodeChange,
  objects = [],
  activeScriptTargetId = null,
  onSelectScriptTarget,
  onObjectScriptChange,
  onToggleScriptEnabled,
  onRunTest,
  isTesting,
  executionTimeMs,
  hasError,
  errorMessage,
  onClear,
  onBackToViewport,
  onCreateScript,
  splitMode = false,
  onToggleSplit
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(!splitMode);
  const [closedTabIds, setClosedTabIds] = useState<string[]>([]);
  const [syntaxError, setSyntaxError] = useState<LuaSyntaxError | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const jumpToLineRef = useRef<((line: number, col?: number) => void) | null>(null);

  useEffect(() => {
    if (splitMode) setSidebarOpen(false);
  }, [splitMode]);

  useEffect(() => {
    if (activeScriptTargetId && closedTabIds.includes(activeScriptTargetId)) {
      setClosedTabIds((prev) => prev.filter((id) => id !== activeScriptTargetId));
    }
  }, [activeScriptTargetId, closedTabIds]);

  const targetObject = activeScriptTargetId
    ? objects.find((obj) => obj.id === activeScriptTargetId) ?? null
    : null;

  const scriptableObjects = useMemo(
    () => objects.filter((obj) => isEditableScriptTabObject(obj, activeScriptTargetId)),
    [objects, activeScriptTargetId]
  );

  const openTabs = useMemo(
    () => scriptableObjects.filter((obj) => !closedTabIds.includes(obj.id) || obj.id === activeScriptTargetId),
    [scriptableObjects, closedTabIds, activeScriptTargetId]
  );

  const activeCode = targetObject ? (targetObject.luaScript ?? '') : code;
  const classLabel = targetObject ? classNameFor(targetObject.type) : 'World Script';
  const contextBadge = targetObject ? scriptBadgeForType(targetObject.type) : 'World';

  const parentObject = targetObject?.parentId
    ? objects.find((o) => o.id === targetObject.parentId) ?? null
    : null;
  const serviceName = getStudioService(targetObject?.serviceId ?? 'workspace')?.name ?? 'Workspace';
  const parentLabel = targetObject
    ? parentObject
      ? parentObject.name
      : serviceName
    : 'Workspace';

  const breadcrumbSegments = useMemo(() => {
    if (!targetObject) return ['Workspace', 'main.luau (World)'];
    if (parentObject) return [serviceName, parentObject.name, targetObject.name];
    return [serviceName, targetObject.name];
  }, [targetObject, parentObject, serviceName]);

  const errorLineNumber = useMemo(() => {
    if (!errorMessage) return null;
    const match = errorMessage.match(/(?:line\s*|:\s*)(\d+)/i);
    return match ? parseInt(match[1], 10) : null;
  }, [errorMessage]);

  const handleCodeChange = (next: string) => {
    if (targetObject && onObjectScriptChange) {
      onObjectScriptChange(targetObject.id, next);
    } else {
      onCodeChange(next);
    }
  };

  const handleApplyTemplate = (label: string, templateCode: string) => {
    const trimmed = activeCode.trim();
    const isReplaceable = !trimmed || (targetObject ? isBoilerplatePartStub(targetObject) : false);
    handleCodeChange(
      isReplaceable ? templateCode : `${activeCode.trimEnd()}\n\n-- ${label}\n${templateCode}`
    );
  };

  const handleCloseTab = (id: string) => {
    setClosedTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (activeScriptTargetId === id && onSelectScriptTarget) {
      const remaining = openTabs.filter((t) => t.id !== id);
      onSelectScriptTarget(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
    }
  };

  const handleSelectTarget = (id: string | null) => {
    if (id && closedTabIds.includes(id)) {
      setClosedTabIds((prev) => prev.filter((item) => item !== id));
    }
    onSelectScriptTarget?.(id);
  };

  const handleJumpToDiagnostic = () => {
    if (errorLineNumber) jumpToLineRef.current?.(errorLineNumber);
    else if (syntaxError) jumpToLineRef.current?.(syntaxError.line, syntaxError.column);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full h-full bg-studio-bg">
      <ScriptIdeToolbar
        openTabs={openTabs}
        targetObject={targetObject}
        breadcrumbSegments={breadcrumbSegments}
        classLabel={classLabel}
        contextBadge={contextBadge}
        isTesting={isTesting}
        sidebarOpen={sidebarOpen}
        splitMode={splitMode}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onSelectTarget={onSelectScriptTarget ? handleSelectTarget : undefined}
        onCloseTab={handleCloseTab}
        onBackToViewport={onBackToViewport}
        onToggleSplit={onToggleSplit}
        onApplyTemplate={handleApplyTemplate}
        onRunTest={() => onRunTest(activeCode)}
        onClearOutput={onClear}
        onToggleEnabled={onToggleScriptEnabled}
      />

      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden">
        {sidebarOpen && (
          <ScriptIdeSidebar
            objects={objects}
            scriptableObjects={scriptableObjects}
            activeTargetId={targetObject?.id ?? null}
            onSelectTarget={handleSelectTarget}
            onCreateScript={onCreateScript}
          />
        )}

        <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden bg-studio-bg">
          <CodeMirrorEditor
            code={activeCode}
            onCodeChange={handleCodeChange}
            highlightErrorLine={errorLineNumber}
            onJumpToLineRef={jumpToLineRef}
            onSyntaxError={setSyntaxError}
            onCursorChange={setCursor}
            fillHeight
            borderless
          />

          {errorMessage && (
            <button
              type="button"
              onClick={handleJumpToDiagnostic}
              className="w-full text-start px-3 py-2 border-t border-studio-danger/40 bg-studio-danger/12 hover:bg-studio-danger/18 text-studio-danger text-xs flex items-center gap-2 transition-studio-transform duration-fast ease-studio-out shrink-0"
              title="Click to jump to error line"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold shrink-0">
                {errorLineNumber ? `Line ${errorLineNumber}:` : 'Runtime Error:'}
              </span>
              <span className="truncate font-mono text-[11px] text-studio-danger/90">{errorMessage}</span>
            </button>
          )}

          {!errorMessage && syntaxError && (
            <button
              type="button"
              onClick={handleJumpToDiagnostic}
              className="w-full text-start px-3 py-2 border-t border-studio-warning/40 bg-studio-warning/12 hover:bg-studio-warning/18 text-studio-warning text-xs flex items-center gap-2 transition-studio-transform duration-fast ease-studio-out shrink-0"
              title="Click to jump to syntax error line"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold shrink-0">Syntax Line {syntaxError.line}:</span>
              <span className="truncate font-mono text-[11px] text-studio-warning/90">{syntaxError.message}</span>
            </button>
          )}
        </div>
      </div>

      <ScriptIdeStatusBar
        hasError={hasError}
        errorLineNumber={errorLineNumber}
        syntaxError={syntaxError}
        executionTimeMs={executionTimeMs}
        cursor={cursor}
        parentLabel={parentLabel}
        contextBadge={contextBadge}
        onJumpToDiagnostic={handleJumpToDiagnostic}
      />
    </div>
  );
};
