// Search input with clear action and quick type-filter chips for StudioExplorerPanel.

import React from 'react';
import { Search, X } from 'lucide-react';
import { EXPLORER_QUICK_FILTERS, type ExplorerQuickFilter } from './explorerFilter';

export interface ExplorerSearchBarProps {
  query: string;
  onQuery: (value: string) => void;
  quickFilter: ExplorerQuickFilter;
  onQuickFilter: (value: ExplorerQuickFilter) => void;
  totalCount: number;
  matchCount: number;
  isFiltering: boolean;
}

export const ExplorerSearchBar: React.FC<ExplorerSearchBarProps> = ({
  query,
  onQuery,
  quickFilter,
  onQuickFilter,
  totalCount,
  matchCount,
  isFiltering
}) => (
  <div className="px-2.5 py-2 space-y-1.5 bg-studio-surface/40 shrink-0">
    <div className="flex items-center gap-2 px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-bg/80 border border-studio-border/45 focus-within:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
      <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
      <input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder="Search"
        className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear explorer search"
          onClick={() => onQuery('')}
          className="text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <span className="text-[11px] text-studio-muted shrink-0 tabular-nums">
        {isFiltering ? `${matchCount}/${totalCount}` : `${totalCount} parts`}
      </span>
    </div>

    <div className="flex items-center gap-1 overflow-x-auto studio-scroll pb-0.5">
      {EXPLORER_QUICK_FILTERS.map((chip) => (
        <button
          key={chip.id}
          type="button"
          data-testid={`explorer-filter-${chip.id}`}
          onClick={() => onQuickFilter(chip.id)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-studio-transform duration-fast ease-studio-out ${
            quickFilter === chip.id
              ? 'bg-studio-accent/20 text-studio-accent border border-studio-accent/40'
              : 'text-studio-muted border border-transparent hover:text-studio-text hover:bg-studio-card/75'
          }`}
        >
          {chip.label}
        </button>
      ))}
    </div>
  </div>
);
