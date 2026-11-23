// Script tab body of the Studio shell: multi-script tab switcher (World Script,
// ModuleScripts, and Part scripts) backed by the CodeMirror 6 Luau console.

import React from 'react';
import { Code2, FileCode2 } from 'lucide-react';
import { ScriptConsole } from './ScriptConsole';
import type { LuaLogEntry } from '../../engine/lua';
import type { StudioObject } from '../../engine/studio/types';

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
}

export const StudioScriptTab: React.FC<StudioScriptTabProps> = (props) => {
  const {
    code,
    onCodeChange,
    objects = [],
    activeScriptTargetId = null,
    onSelectScriptTarget,
    onObjectScriptChange,
    onRunTest
  } = props;

  const targetObject = activeScriptTargetId
    ? objects.find((obj) => obj.id === activeScriptTargetId) ?? null
    : null;

  const scriptableTabs = objects.filter(
    (obj) =>
      obj.type === 'module_script' ||
      Boolean(obj.luaScript?.trim()) ||
      obj.id === activeScriptTargetId
  );

  const activeCode = targetObject ? (targetObject.luaScript ?? '') : code;
  const activeTitle = targetObject
    ? `${targetObject.name} (${targetObject.type === 'module_script' ? 'ModuleScript' : targetObject.type}) - Luau Editor`
    : 'Studio Lua 5.4 Script Editor';

  const handleCodeChange = (next: string) => {
    if (targetObject && onObjectScriptChange) {
      onObjectScriptChange(targetObject.id, next);
    } else {
      onCodeChange(next);
    }
  };

  return (
    <div className="flex-1 max-w-5xl w-full mx-auto overflow-y-auto space-y-2 p-2">
      {onSelectScriptTarget && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5 rounded-lg bg-studio-panel border border-studio-border"
          role="tablist"
          aria-label="Studio script targets"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!targetObject}
            onClick={() => onSelectScriptTarget(null)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition-colors ${
              !targetObject
                ? 'bg-studio-accent/20 border border-studio-accent/50 text-studio-text font-semibold'
                : 'bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 text-studio-accent" />
            <span>main.luau (World)</span>
          </button>
          {scriptableTabs.map((obj) => {
            const active = targetObject?.id === obj.id;
            const badge = obj.type === 'module_script' ? 'Module' : 'Part';
            return (
              <button
                key={obj.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectScriptTarget(obj.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-studio-accent/20 border border-studio-accent/50 text-studio-text font-semibold'
                    : 'bg-studio-card border border-studio-border text-studio-muted hover:text-studio-text'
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
        </div>
      )}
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
      />
    </div>
  );
};
