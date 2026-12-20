// Searchable, categorized Insert Object picker anchored beside Explorer rows or cursor.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Sparkles, X } from 'lucide-react';
import type { StudioServiceId } from '@/engine/studio/services';
import type { StudioObjectType } from '@/engine/studio/types';
import { objectTypeIcon } from './objectIcons';
import { clampMenuPosition } from './StudioExplorerServiceMenu';
import {
  getRecommendedTypes,
  INSERT_CATEGORIES,
  INSERT_OBJECT_CATALOG,
  type InsertCategoryId,
  type InsertObjectEntry
} from './insertObjectCatalog';

export interface StudioInsertObjectPickerProps {
  targetLabel: string;
  serviceId: StudioServiceId;
  parentType?: StudioObjectType;
  x: number;
  y: number;
  onSelect: (type: StudioObjectType) => void;
  onClose: () => void;
}

export const StudioInsertObjectPicker: React.FC<StudioInsertObjectPickerProps> = ({
  targetLabel,
  serviceId,
  parentType,
  x,
  y,
  onSelect,
  onClose
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<InsertCategoryId>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [onClose]);

  const recommendedSet = useMemo(
    () => new Set(getRecommendedTypes(serviceId, parentType)),
    [serviceId, parentType]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSERT_OBJECT_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.includes(q)
      );
    });
  }, [query, category]);

  const grouped = useMemo(() => {
    const list: { title: string; items: InsertObjectEntry[] }[] = [];
    if (!query.trim() && category === 'all') {
      const recs = getRecommendedTypes(serviceId, parentType)
        .map((t) => INSERT_OBJECT_CATALOG.find((e) => e.type === t))
        .filter((e): e is InsertObjectEntry => Boolean(e));
      if (recs.length > 0) list.push({ title: `Recommended for ${targetLabel}`, items: recs });
    }
    const cats = category === 'all' ? INSERT_CATEGORIES.filter((c) => c.id !== 'all') : INSERT_CATEGORIES.filter((c) => c.id === category);
    for (const cat of cats) {
      const items = filtered.filter((e) => e.category === cat.id);
      if (items.length > 0) list.push({ title: cat.label, items });
    }
    return list;
  }, [filtered, query, category, serviceId, parentType, targetLabel]);

  const flatItems = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);
  const safeIndex = Math.min(activeIndex, Math.max(0, flatItems.length - 1));

  useEffect(() => { setActiveIndex(0); }, [query, category]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    } else if (event.key === 'ArrowDown' && flatItems.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (event.key === 'ArrowUp' && flatItems.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (event.key === 'Enter' && flatItems[safeIndex]) {
      event.preventDefault();
      onSelect(flatItems[safeIndex].type);
      onClose();
    }
  };

  const pos = clampMenuPosition(x, y, 324, 430);
  let cursorOffset = 0;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={`Insert object into ${targetLabel}`}
      data-testid="insert-object-picker"
      style={pos}
      onKeyDown={handleKeyDown}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[324px] max-h-[430px] flex flex-col rounded-xl bg-studio-panel border border-studio-border/80 shadow-2xl overflow-hidden text-studio-text"
    >
      <div className="px-3 py-2 bg-studio-surface/75 border-b border-studio-border/55 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-studio-accent shrink-0" />
          <span className="text-xs font-semibold truncate">Insert into {targetLabel}</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close insert picker" className="p-0.5 rounded text-studio-muted hover:text-studio-text hover:bg-studio-card/80">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-2.5 pt-2 pb-1.5 space-y-1.5 border-b border-studio-border/45">
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-studio-bg/90 border border-studio-border/55 focus-within:border-studio-accent transition-studio-transform duration-fast ease-studio-out">
          <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <input
            ref={inputRef}
            data-testid="insert-object-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search object (Script, Part, Light, GUI...)"
            className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/75 focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="text-studio-muted hover:text-studio-text">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {INSERT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-studio-transform duration-fast ease-studio-out ${
                category === cat.id
                  ? 'bg-studio-accent/20 text-studio-accent font-semibold'
                  : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-1.5 space-y-2">
        {grouped.length === 0 ? (
          <div className="py-8 text-center text-xs text-studio-muted">No matching object classes</div>
        ) : (
          grouped.map((section) => {
            const start = cursorOffset;
            cursorOffset += section.items.length;
            return (
              <div key={section.title} className="space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-studio-muted">
                  {section.title}
                </div>
                {section.items.map((item, idx) => {
                  const flatIdx = start + idx;
                  const active = flatIdx === safeIndex;
                  const rec = recommendedSet.has(item.type);
                  return (
                    <button
                      key={`${section.title}-${item.type}`}
                      type="button"
                      data-testid={`insert-option-${item.type}`}
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => { onSelect(item.type); onClose(); }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-start transition-studio-transform duration-fast ease-studio-out ${
                        active ? 'bg-studio-accent/20 text-studio-text' : 'hover:bg-studio-card/70 text-studio-text/90'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-md bg-studio-bg/85 border border-studio-border/50 flex items-center justify-center shrink-0">
                        {objectTypeIcon(item.type, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12px] font-semibold truncate">{item.label}</span>
                          <span className="text-[10px] font-mono px-1 rounded bg-studio-card/80 text-studio-muted shrink-0">
                            {item.className}
                          </span>
                          {rec && !query.trim() && section.title.startsWith('Recommended') && (
                            <span className="text-[9px] px-1 rounded bg-studio-accent/20 text-studio-accent font-medium shrink-0">Top</span>
                          )}
                        </div>
                        <div className="text-[11px] text-studio-muted truncate">{item.description}</div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-studio-muted shrink-0" />
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
