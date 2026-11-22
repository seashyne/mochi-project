// Mochi Multi-Theme Store (Obsidian Dark, Quartz Light, plus unlockable Theme Store packs)
// Preserves backward compatibility with dark/light toggling while adding live preview and ownership sync.

import { create } from 'zustand';
import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  FREE_THEME_IDS,
  ThemePresetId,
  getThemePreset,
  isThemePresetId
} from '../theme/themeCatalog';

export type MochiTheme = 'dark' | 'light';

interface ThemeState {
  theme: MochiTheme;
  activePresetId: ThemePresetId;
  previewPresetId: ThemePresetId | null;
  ownedPresetIds: ThemePresetId[];
  setTheme: (theme: MochiTheme) => void;
  toggleTheme: () => void;
  selectPreset: (presetId: ThemePresetId) => void;
  startPreview: (presetId: ThemePresetId) => void;
  stopPreview: () => void;
  syncOwnedThemes: (itemIds: string[]) => void;
  markThemeOwned: (presetId: ThemePresetId) => void;
  initTheme: () => void;
}

const THEME_STORAGE_KEY = 'mochi_theme';
const PRESET_STORAGE_KEY = 'mochi_theme_preset_v1';

function applyPresetToDocument(presetId: ThemePresetId): MochiTheme {
  const preset = getThemePreset(presetId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.mochiTheme = preset.id;
    if (preset.scheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
      root.style.colorScheme = 'light';
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', preset.palette.bg);
  }
  return preset.scheme;
}

function savePreference(scheme: MochiTheme, presetId: ThemePresetId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, scheme);
    localStorage.setItem(PRESET_STORAGE_KEY, presetId);
  } catch {
    // Safe fallback for restricted storage environments
  }
}

function replaceOwnedIds(extra: string[]): ThemePresetId[] {
  const set = new Set<ThemePresetId>(FREE_THEME_IDS);
  for (const id of extra) {
    if (isThemePresetId(id)) set.add(id);
  }
  return Array.from(set);
}

function mergeOwnedIds(current: ThemePresetId[], extra: string[]): ThemePresetId[] {
  const set = new Set<ThemePresetId>([...FREE_THEME_IDS, ...current]);
  for (const id of extra) {
    if (isThemePresetId(id)) set.add(id);
  }
  return Array.from(set);
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: 'dark',
  activePresetId: DEFAULT_DARK_THEME_ID,
  previewPresetId: null,
  ownedPresetIds: [...FREE_THEME_IDS],

  setTheme: (theme: MochiTheme) => {
    const current = getThemePreset(get().activePresetId);
    const targetPresetId =
      current.scheme === theme
        ? current.id
        : theme === 'light'
          ? DEFAULT_LIGHT_THEME_ID
          : DEFAULT_DARK_THEME_ID;
    const scheme = applyPresetToDocument(targetPresetId);
    savePreference(scheme, targetPresetId);
    set({ theme: scheme, activePresetId: targetPresetId, previewPresetId: null });
  },

  toggleTheme: () => {
    const effective = getThemePreset(get().previewPresetId ?? get().activePresetId);
    const next: MochiTheme = effective.scheme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  selectPreset: (presetId: ThemePresetId) => {
    const safeId = isThemePresetId(presetId) ? presetId : DEFAULT_DARK_THEME_ID;
    const scheme = applyPresetToDocument(safeId);
    savePreference(scheme, safeId);
    set({ theme: scheme, activePresetId: safeId, previewPresetId: null });
  },

  startPreview: (presetId: ThemePresetId) => {
    if (!isThemePresetId(presetId)) return;
    const scheme = applyPresetToDocument(presetId);
    set({ theme: scheme, previewPresetId: presetId });
  },

  stopPreview: () => {
    const active = get().activePresetId;
    const scheme = applyPresetToDocument(active);
    set({ theme: scheme, previewPresetId: null });
  },

  syncOwnedThemes: (itemIds: string[]) => {
    const owned = replaceOwnedIds(itemIds);
    const { activePresetId, previewPresetId } = get();
    const isCurrentOwned = owned.includes(activePresetId);
    const fallbackId =
      getThemePreset(activePresetId).scheme === 'light'
        ? DEFAULT_LIGHT_THEME_ID
        : DEFAULT_DARK_THEME_ID;
    const nextActive = isCurrentOwned ? activePresetId : fallbackId;
    if (!isCurrentOwned) {
      savePreference(getThemePreset(nextActive).scheme, nextActive);
      if (!previewPresetId) applyPresetToDocument(nextActive);
    }
    const effective = getThemePreset(previewPresetId ?? nextActive);
    set({
      ownedPresetIds: owned,
      activePresetId: nextActive,
      theme: effective.scheme
    });
  },

  markThemeOwned: (presetId: ThemePresetId) => {
    set((state) => ({
      ownedPresetIds: mergeOwnedIds(state.ownedPresetIds, [presetId])
    }));
  },

  initTheme: () => {
    if (typeof window === 'undefined') return;
    let resolvedId: ThemePresetId = DEFAULT_DARK_THEME_ID;
    try {
      const savedPreset = localStorage.getItem(PRESET_STORAGE_KEY);
      const savedScheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (isThemePresetId(savedPreset)) {
        resolvedId = savedPreset;
      } else if (savedScheme === 'light') {
        resolvedId = DEFAULT_LIGHT_THEME_ID;
      }
    } catch {
      // Ignore storage access errors
    }
    const scheme = applyPresetToDocument(resolvedId);
    set({ theme: scheme, activePresetId: resolvedId, previewPresetId: null });
  }
}));
