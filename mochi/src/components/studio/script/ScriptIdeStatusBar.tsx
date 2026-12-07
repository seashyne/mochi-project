// Slim bottom IDE status bar: diagnostic status, run duration, cursor position, and script.Parent.

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { LuaSyntaxError } from '../editor/luaSyntaxChecker';

export interface ScriptIdeStatusBarProps {
  hasError: boolean;
  errorLineNumber: number | null;
  syntaxError: LuaSyntaxError | null;
  executionTimeMs: number | null;
  cursor: { line: number; col: number };
  parentLabel: string;
  contextBadge: string;
  onJumpToDiagnostic: () => void;
}

export const ScriptIdeStatusBar: React.FC<ScriptIdeStatusBarProps> = ({
  hasError,
  errorLineNumber,
  syntaxError,
  executionTimeMs,
  cursor,
  parentLabel,
  contextBadge,
  onJumpToDiagnostic
}) => {
  return (
    <div className="h-6 px-3 bg-studio-surface border-t border-studio-border/70 flex items-center justify-between gap-3 text-[10px] font-mono text-studio-muted shrink-0 select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        {hasError ? (
          <button
            type="button"
            onClick={onJumpToDiagnostic}
            className="flex items-center gap-1 text-studio-danger hover:underline truncate"
          >
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span>{errorLineNumber ? `Runtime Error (Ln ${errorLineNumber})` : 'Runtime Error'}</span>
          </button>
        ) : syntaxError ? (
          <button
            type="button"
            onClick={onJumpToDiagnostic}
            className="flex items-center gap-1 text-studio-warning hover:underline truncate"
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>Syntax Warning (Ln {syntaxError.line})</span>
          </button>
        ) : (
          <span className="flex items-center gap-1 text-studio-success">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>Ready</span>
          </span>
        )}

        {executionTimeMs !== null && (
          <span className="text-studio-muted/80">{`${executionTimeMs.toFixed(1)}ms`}</span>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden md:inline truncate max-w-[220px]">
          script.Parent: <span className="text-studio-accent">{parentLabel}</span>
        </span>
        <span>{`Ln ${cursor.line}, Col ${cursor.col}`}</span>
        <span className="text-studio-text/80">{contextBadge}</span>
        <span>Luau 5.4</span>
      </div>
    </div>
  );
};
