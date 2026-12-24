// Output dock: timestamped editor log with the All / Output / Errors filters and
// a clear action, mirroring the console every scene editor ships.

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { StudioLogEntry } from './useStudioSystemLog';

export type StudioOutputFilter = 'all' | 'output' | 'errors';

export interface StudioOutputPanelProps {
  logs: StudioLogEntry[];
  filter: StudioOutputFilter;
  onFilter: (filter: StudioOutputFilter) => void;
  onClear: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const LEVEL_COLOR: Record<StudioLogEntry['level'], string> = {
  info: 'text-studio-muted',
  success: 'text-studio-success',
  warn: 'text-studio-warning',
  error: 'text-studio-danger'
};

const FILTERS: { id: StudioOutputFilter; label: string }[] = [
  { id: 'all', label: 'All Messages' },
  { id: 'output', label: 'Output' },
  { id: 'errors', label: 'Errors' }
];

export const StudioOutputPanel: React.FC<StudioOutputPanelProps> = ({
  logs,
  filter,
  onFilter,
  onClear,
  collapsed = false,
  onToggleCollapse
}) => {
  const [query, setQuery] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const visible = logs.filter((entry) => {
    if (filter === 'errors' && entry.level !== 'error' && entry.level !== 'warn') return false;
    if (filter === 'output' && entry.level === 'error') return false;
    if (query && !`${entry.source} ${entry.message}`.toLowerCase().includes(query.toLowerCase())) {
      return false;
    }
    return true;
  });
  const errorCount = logs.filter((entry) => entry.level === 'error').length;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [visible.length]);

  return (
    <div data-output-collapsed={collapsed} className="flex flex-col h-full min-h-0 bg-studio-panel">
      <div className="studio-log-bar flex items-center gap-2 px-2.5 h-8 border-b border-studio-border bg-studio-surface/70 shrink-0">
        <div className="flex items-center gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilter(item.id)}
              className={`px-2 py-0.5 rounded-[var(--studio-radius-control)] text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
                filter === item.id
                  ? 'bg-studio-card text-studio-text border border-studio-border font-semibold'
                  : 'text-studio-muted border border-transparent hover:text-studio-text hover:bg-studio-card/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {errorCount > 0 && (
          <span className="text-[11px] font-medium tabular-nums px-1.5 py-0.5 rounded bg-studio-danger/15 text-studio-danger border border-studio-danger/30">
            {errorCount} errors
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter logs..."
            className="w-36 px-2 py-0.5 rounded-md bg-studio-bg border border-studio-border text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none focus:border-studio-accent"
          />
          <button
            type="button"
            onClick={onClear}
            title="Clear output"
            className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              aria-expanded={!collapsed} onClick={onToggleCollapse}
              title={collapsed ? 'Expand output' : 'Collapse output'}
              className="p-1.5 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out"
            >
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto studio-scroll px-2.5 py-1.5 font-mono text-[var(--studio-text-sm)] leading-5">
          {visible.length === 0 ? (
            <div className="text-studio-muted/70 py-2 font-sans">No messages yet.</div>
          ) : (
            visible.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2.5 hover:bg-studio-card/40 px-1.5 py-0.5 rounded">
                <span className="text-studio-muted/75 shrink-0 tabular-nums">{entry.time}</span>
                <span className={`shrink-0 font-semibold ${LEVEL_COLOR[entry.level]}`}>{entry.source}</span>
                <span className={`${LEVEL_COLOR[entry.level]} break-words`}>{entry.message}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
