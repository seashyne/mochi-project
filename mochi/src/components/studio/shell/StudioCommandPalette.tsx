// Global Command Palette (Ctrl+K) and Quick Insert modal (Ctrl+I) for Mochi Studio.
// Searches scene objects, insertable parts, Studio commands, and tool panels in one keyboard-first bar.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Layers, PlusCircle, Search, Terminal, Wrench, X } from 'lucide-react';
import {
  buildPaletteEntries,
  filterPaletteEntries,
  type PaletteCatalogDeps,
  type PaletteCategory,
  type PaletteEntry
} from './commandPaletteCatalog';

export interface StudioCommandPaletteProps extends PaletteCatalogDeps {
  open: boolean;
  initialCategory?: PaletteCategory;
  onClose: () => void;
}

const CATEGORY_TABS: { id: PaletteCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'object', label: 'Objects' },
  { id: 'insert', label: 'Insert' },
  { id: 'command', label: 'Commands' },
  { id: 'tool', label: 'Tools' }
];

function categoryIcon(category: PaletteEntry['category']): React.ReactNode {
  switch (category) {
    case 'object':
      return <Box className="w-4 h-4 text-studio-info" />;
    case 'insert':
      return <PlusCircle className="w-4 h-4 text-studio-success" />;
    case 'command':
      return <Terminal className="w-4 h-4 text-studio-accent" />;
    case 'tool':
      return <Wrench className="w-4 h-4 text-studio-warning" />;
  }
}

export const StudioCommandPalette: React.FC<StudioCommandPaletteProps> = ({
  open,
  initialCategory = 'all',
  onClose,
  ...deps
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PaletteCategory>(initialCategory);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategory(initialCategory);
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, initialCategory]);

  const allEntries = useMemo(() => buildPaletteEntries(deps), [deps]);
  const results = useMemo(
    () => filterPaletteEntries(allEntries, query, category),
    [allEntries, query, category]
  );

  useEffect(() => {
    setActiveIndex((prev) => (results.length === 0 ? 0 : Math.min(prev, results.length - 1)));
  }, [results.length]);

  if (!open) return null;

  const executeEntry = (entry: PaletteEntry) => {
    onClose();
    entry.onExecute();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const idx = CATEGORY_TABS.findIndex((t) => t.id === category);
      const next = CATEGORY_TABS[(idx + (event.shiftKey ? -1 : 1) + CATEGORY_TABS.length) % CATEGORY_TABS.length];
      setCategory(next.id);
      setActiveIndex(0);
      return;
    }
    if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      executeEntry(results[activeIndex]);
    }
  };

  const placeholder =
    category === 'insert'
      ? 'Quick Insert: type part name (Block, Light, Spawn, Seat...)'
      : 'Search objects, insert parts, or run any Studio command...';

  return (
    <div
      data-testid="studio-command-palette"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Quick Search and Command Palette"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[11vh] px-4 bg-studio-overlay/55 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl rounded-2xl bg-studio-panel shadow-2xl overflow-hidden flex flex-col max-h-[70vh]">
        <div className="flex items-center gap-2.5 px-4 py-3 bg-studio-surface/65">
          <Search className="w-4 h-4 text-studio-accent shrink-0" />
          <input
            ref={inputRef}
            data-testid="studio-command-palette-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-studio-text placeholder:text-studio-muted/75 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1 rounded-md text-studio-muted hover:text-studio-text hover:bg-studio-card/70 transition-studio-transform duration-fast ease-studio-out"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="px-1.5 py-0.5 rounded bg-studio-card text-[10px] font-medium text-studio-muted shrink-0">
            ESC
          </kbd>
        </div>

        <div className="flex items-center gap-1 px-3 py-2 bg-studio-surface/35">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`studio-palette-tab-${tab.id}`}
                onClick={() => {
                  setCategory(tab.id);
                  setActiveIndex(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
                  active
                    ? 'bg-studio-accent/18 text-studio-accent font-semibold'
                    : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] text-studio-muted tabular-nums">
            {results.length} matches
          </span>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-2 space-y-0.5">
          {results.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Layers className="w-6 h-6 text-studio-muted/60 mx-auto" />
              <div className="text-sm font-medium text-studio-text">No matches found</div>
              <div className="text-xs text-studio-muted">
                Try searching for a part name, object in Workspace, or command like Playtest
              </div>
            </div>
          ) : (
            results.map((entry, index) => {
              const selected = index === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`studio-palette-item-${entry.id}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => executeEntry(entry)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-start transition-studio-transform duration-fast ease-studio-out ${
                    selected
                      ? 'bg-studio-accent/16 text-studio-text'
                      : 'text-studio-text/90 hover:bg-studio-card/55'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-studio-card/75 flex items-center justify-center shrink-0">
                      {categoryIcon(entry.category)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-studio-text truncate">
                        {entry.label}
                      </span>
                      <span className="block text-[11px] text-studio-muted truncate">
                        {entry.subtitle}
                      </span>
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {entry.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-studio-card/80 text-[10px] font-medium text-studio-muted capitalize">
                        {entry.badge}
                      </span>
                    )}
                    {entry.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded-md bg-studio-card text-[10px] font-medium text-studio-muted">
                        {entry.shortcut}
                      </kbd>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 bg-studio-surface/50 text-[11px] text-studio-muted">
          <div className="flex items-center gap-3">
            <span>Enter: Run</span>
            <span>Tab: Category</span>
            <span>Ctrl+I: Quick Insert</span>
          </div>
          <span>Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
