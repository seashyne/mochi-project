// Local catalog preferences contain identifiers only, separate from published documents.
import React, { useState } from 'react';
import { LayoutGrid, List, Search, Star, X } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useStudioCopy } from './useStudioCopy';

type Preferences = { favorites: string[]; list: boolean };

export function readLibraryPreferences(key: string): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    return {
      favorites: Array.isArray(value.favorites)
        ? value.favorites.filter((id: unknown) => typeof id === 'string') : [],
      list: value.list === true
    };
  } catch {
    return { favorites: [], list: false };
  }
}

export function useLibrary(kind: 'models' | 'materials') {
  const userId = useAuthStore(s => s.user?.id);
  const key = `mochi.studio.${userId ?? 'guest'}.${kind}.v1`;
  const [saved, setSaved] = useState(() => ({ key, ...readLibraryPreferences(key) }));
  const prefs = saved.key === key ? saved : readLibraryPreferences(key);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  function save(next: Preferences) {
    setSaved({ ...next, key });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Memory only. */ }
  }
  const isFavorite = (id: string) => prefs.favorites.includes(id);
  const terms = query.toLowerCase().trim().split(/\s+/);
  return {
    kind, query, category, onlyFavorites, list: prefs.list, setQuery, setCategory, setOnlyFavorites,
    toggleList: () => save({ favorites: prefs.favorites, list: !prefs.list }),
    isFavorite,
    toggleFavorite(id: string) {
      save({ list: prefs.list, favorites: isFavorite(id)
        ? prefs.favorites.filter(item => item !== id) : [id, ...prefs.favorites] });
    },
    matches(id: string, group: string, label: string) {
      if ((onlyFavorites && !isFavorite(id)) || (category !== 'all' && group !== category)) return false;
      const haystack = `${label} ${group} ${id}`.toLowerCase();
      return terms.every(term => haystack.includes(term));
    },
    reset() { setQuery(''); setCategory('all'); setOnlyFavorites(false); }
  };
}

type Library = ReturnType<typeof useLibrary>;

export function LibraryFilters({ library: lib, groups, count, children }: {
  library: Library; groups: Record<string, string>; count: number; children?: React.ReactNode;
}) {
  const t = useStudioCopy();
  const placeholder = lib.kind === 'models' ? t.librarySearchModels : t.librarySearchMaterials;
  const layout = lib.list ? t.libraryGrid : t.libraryList;
  return (
    <div className="studio-library-filters">
      <div className="flex gap-1 items-center">
        <div className="studio-catalog-search">
          <Search size={14} />
          <input data-testid={`studio-${lib.kind}-search`} value={lib.query}
            onChange={event => lib.setQuery(event.target.value)}
            placeholder={placeholder} aria-label={placeholder} />
          {lib.query && <button type="button" aria-label={t.libraryClearSearch} onClick={() => lib.setQuery('')}>
            <X size={14} />
          </button>}
        </div>
        {children}
      </div>
      <div className="flex gap-1 items-center">
        <select aria-label={t.libraryCategory} className="studio-catalog-group" value={lib.category}
          onChange={event => lib.setCategory(event.target.value)}>
          {Object.entries(groups).map(([id, name]) => (
            <option key={id} data-testid={`studio-${lib.kind}-cat-${id}`} value={id}>{name}</option>
          ))}
        </select>
        <span className="px-1 text-studio-muted tabular-nums" aria-live="polite">{count}</span>
        <button className="studio-library-action" type="button" title={t.libraryFavorites} aria-label={t.libraryFavorites}
          aria-pressed={lib.onlyFavorites} onClick={() => lib.setOnlyFavorites(!lib.onlyFavorites)}>
          <Star size={15} fill={lib.onlyFavorites ? 'currentColor' : 'none'} />
        </button>
        <button className="studio-library-action" type="button" title={layout} aria-label={layout}
          onClick={lib.toggleList}>{lib.list ? <LayoutGrid size={15} /> : <List size={15} />}</button>
      </div>
    </div>
  );
}

export function FavoriteButton({ library, id, name }: { library: Library; id: string; name: string }) {
  const t = useStudioCopy();
  const active = library.isFavorite(id);
  const label = (active ? t.libraryUnfavorite : t.libraryFavorite) + ' ' + name;
  return (
    <button type="button" className="studio-library-action studio-library-star" aria-pressed={active}
      onClick={() => library.toggleFavorite(id)} aria-label={label} title={label}>
      <Star size={14} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}

export function LibraryEmpty({ reset }: { reset: () => void }) {
  const t = useStudioCopy();
  return (
    <div className="text-center p-3 text-studio-muted">
      <p>{t.libraryEmpty}</p>
      <button className="p-1 text-studio-accent underline" type="button" onClick={reset}>{t.libraryReset}</button>
    </div>
  );
}
