// Mochi Multi-Theme Store (Obsidian Dark, Quartz Light, System sync, and Theme Store packs)
// Preserves dark/light compatibility while adding System mode, live preview, cross-tab sync, and ownership sync.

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
export type MochiThemePreference = 'system' | 'dark' | 'light';

interface ThemeState {
  theme: MochiTheme;
  preference: MochiThemePreference;
  activePresetId: ThemePresetId;
  previewPresetId: ThemePresetId | null;
  ownedPresetIds: ThemePresetId[];
  setTheme: (theme: MochiTheme) => void;
  setThemePreference: (preference: MochiThemePreference) => void;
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
let listenersAttached = false;

export function getSystemColorScheme(): MochiTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }
  return 'dark';
}

function applyPresetToDocument(presetId: ThemePresetId, preference: MochiThemePreference): MochiTheme {
  const preset = getThemePreset(presetId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.mochiTheme = preset.id;
    root.dataset.mochiSchemeMode = preference;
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
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) metaScheme.setAttribute('content', preference === 'system' ? 'light dark' : preset.scheme);
  }
  return preset.scheme;
}

function savePreference(preference: MochiThemePreference, presetId: ThemePresetId): void {
  if (typeof window === 'undefined') return;
  try {
    if (preference === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, preference);
    localStorage.setItem(PRESET_STORAGE_KEY, presetId);
  } catch {
    // Safe fallback for restricted storage environments
  }
}

function resolveFromStorage(): { preference: MochiThemePreference; presetId: ThemePresetId } {
  let preference: MochiThemePreference = 'system';
  let presetId: ThemePresetId | null = null;
  if (typeof window !== 'undefined') {
    try {
      const savedScheme = localStorage.getItem(THEME_STORAGE_KEY);
      const savedPreset = localStorage.getItem(PRESET_STORAGE_KEY);
      if (savedScheme === 'light' || savedScheme === 'dark') preference = savedScheme;
      if (isThemePresetId(savedPreset)) presetId = savedPreset;
    } catch {
      // Ignore storage access errors
    }
  }
  const resolvedScheme = preference === 'system' ? getSystemColorScheme() : preference;
  const fallback = resolvedScheme === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
  if (presetId && (preference === 'system' ? getThemePreset(presetId).scheme === resolvedScheme : true)) {
    return { preference, presetId };
  }
  return { preference, presetId: presetId ?? fallback };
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
  preference: 'system',
  activePresetId: DEFAULT_DARK_THEME_ID,
  previewPresetId: null,
  ownedPresetIds: [...FREE_THEME_IDS],

  setThemePreference: (preference: MochiThemePreference) => {
    const resolved = preference === 'system' ? getSystemColorScheme() : preference;
    const current = getThemePreset(get().activePresetId);
    const targetPresetId =
      current.scheme === resolved
        ? current.id
        : resolved === 'light'
          ? DEFAULT_LIGHT_THEME_ID
          : DEFAULT_DARK_THEME_ID;
    const scheme = applyPresetToDocument(targetPresetId, preference);
    savePreference(preference, targetPresetId);
    set({ theme: scheme, preference, activePresetId: targetPresetId, previewPresetId: null });
  },

  setTheme: (theme: MochiTheme) => {
    get().setThemePreference(theme);
  },

  toggleTheme: () => {
    const effective = getThemePreset(get().previewPresetId ?? get().activePresetId);
    const next: MochiTheme = effective.scheme === 'dark' ? 'light' : 'dark';
    get().setThemePreference(next);
  },

  selectPreset: (presetId: ThemePresetId) => {
    const safeId = isThemePresetId(presetId) ? presetId : DEFAULT_DARK_THEME_ID;
    const targetScheme = getThemePreset(safeId).scheme;
    const nextPref: MochiThemePreference =
      get().preference === 'system' && targetScheme === getSystemColorScheme() ? 'system' : targetScheme;
    const scheme = applyPresetToDocument(safeId, nextPref);
    savePreference(nextPref, safeId);
    set({ theme: scheme, preference: nextPref, activePresetId: safeId, previewPresetId: null });
  },

  startPreview: (presetId: ThemePresetId) => {
    if (!isThemePresetId(presetId)) return;
    const scheme = applyPresetToDocument(presetId, get().preference);
    set({ theme: scheme, previewPresetId: presetId });
  },

  stopPreview: () => {
    const active = get().activePresetId;
    const scheme = applyPresetToDocument(active, get().preference);
    set({ theme: scheme, previewPresetId: null });
  },

  syncOwnedThemes: (itemIds: string[]) => {
    const owned = replaceOwnedIds(itemIds);
    const { activePresetId, previewPresetId, preference } = get();
    const isCurrentOwned = owned.includes(activePresetId);
    const fallbackId =
      getThemePreset(activePresetId).scheme === 'light'
        ? DEFAULT_LIGHT_THEME_ID
        : DEFAULT_DARK_THEME_ID;
    const nextActive = isCurrentOwned ? activePresetId : fallbackId;
    if (!isCurrentOwned) {
      savePreference(preference, nextActive);
      if (!previewPresetId) applyPresetToDocument(nextActive, preference);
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
    const { preference, presetId } = resolveFromStorage();
    const scheme = applyPresetToDocument(presetId, preference);
    set({ theme: scheme, preference, activePresetId: presetId, previewPresetId: null });

    if (!listenersAttached) {
      listenersAttached = true;
      try {
        const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
        mq?.addEventListener?.('change', () => {
          const state = get();
          if (state.preference !== 'system' || state.previewPresetId) return;
          const sys = getSystemColorScheme();
          const cur = getThemePreset(state.activePresetId);
          const nextId =
            cur.scheme === sys
              ? cur.id
              : sys === 'light'
                ? DEFAULT_LIGHT_THEME_ID
                : DEFAULT_DARK_THEME_ID;
          const applied = applyPresetToDocument(nextId, 'system');
          set({ theme: applied, activePresetId: nextId });
        });
      } catch {
        // Ignore matchMedia listener errors
      }
      window.addEventListener('storage', (event) => {
        if (event.key !== THEME_STORAGE_KEY && event.key !== PRESET_STORAGE_KEY) return;
        const synced = resolveFromStorage();
        const applied = applyPresetToDocument(synced.presetId, synced.preference);
        set({
          theme: applied,
          preference: synced.preference,
          activePresetId: synced.presetId,
          previewPresetId: null
        });
      });
    }
  }
}));
