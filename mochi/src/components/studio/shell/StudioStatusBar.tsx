// Bottom status bar: the command line plus the live scene readout.

import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from 'lucide-react';

export interface StudioStatusBarProps {
  partCount: number;
  selectionLabel: string | null;
  clockLabel: string;
  skyLabel: string;
  isDirty: boolean;
  lastSavedAt?: string | null;
  onCommand: (command: string) => void;
}

export const StudioStatusBar: React.FC<StudioStatusBarProps> = ({
  partCount,
  selectionLabel,
  clockLabel,
  skyLabel,
  isDirty,
  lastSavedAt = null,
  onCommand
}) => {
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === '/') {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = command.trim();
    if (!value) return;
    onCommand(value);
    setHistory((prev) => [value, ...prev.slice(0, 29)]);
    setHistoryIndex(-1);
    setCommand('');
  };

  return (
    <div className="studio-status flex items-center gap-3 h-7 px-3 bg-studio-ribbon border-t border-studio-border/55 shrink-0 overflow-hidden">
      <form onSubmit={submit} className="flex items-center gap-2 flex-1 min-w-0">
        <Terminal className="w-3.5 h-3.5 text-studio-accent shrink-0" strokeWidth={2.2} />
        <input
          ref={inputRef}
          value={command}
          onChange={(event) => {
            setCommand(event.target.value);
            setHistoryIndex(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowUp' && history.length > 0) {
              event.preventDefault();
              const next = Math.min(history.length - 1, historyIndex + 1);
              setHistoryIndex(next);
              setCommand(history[next] ?? '');
            } else if (event.key === 'ArrowDown' && historyIndex >= 0) {
              event.preventDefault();
              const next = historyIndex - 1;
              setHistoryIndex(next);
              setCommand(next >= 0 ? (history[next] ?? '') : '');
            } else if (event.key === 'Escape') {
              inputRef.current?.blur();
            }
          }}
          placeholder="Execute a command with Ctrl+/ - try: play, save, clear, select all, insert block, print('hi')"
          className="w-full bg-transparent text-[11px] font-mono text-studio-text placeholder:text-studio-muted/75 focus:outline-none"
        />
      </form>

      <div className="flex items-center gap-2.5 text-[11px] font-mono text-studio-muted shrink-0">
        {selectionLabel && (
          <span className="px-2 py-0.5 rounded-md bg-studio-accent/15 text-studio-accent font-semibold truncate max-w-[180px]">
            {selectionLabel}
          </span>
        )}
        <span className="tabular-nums">{partCount} parts</span>
        <span className="text-studio-warning font-semibold tabular-nums">{clockLabel}</span>
        <span className="hidden sm:inline">{skyLabel}</span>
        <span className={`font-semibold ${isDirty ? 'text-studio-warning' : 'text-studio-success'}`}>
          {isDirty ? 'Unsaved' : lastSavedAt ? `Saved ${lastSavedAt}` : 'Saved'}
        </span>
      </div>
    </div>
  );
};
