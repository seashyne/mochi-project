// Reactive store for Mochi Studio CSS Design Tokens: surface skin, density,
// font scale, corner radius, semantic accent override, and ribbon mode.
// Persists cleanly to localStorage and writes data-studio-* attributes onto <html>.

import { create } from 'zustand';

export type StudioSurfaceSkin = 'default' | 'obsidian' | 'midnight' | 'graphite' | 'forest' | 'daylight' | 'nordic';
export type StudioDensity = 'compact' | 'default' | 'comfortable';
export type StudioFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type StudioRadiusScale = 'sharp' | 'default' | 'round';
export type StudioAccentToken = 'theme' | 'sky' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';
export type StudioRibbonMode = 'full' | 'compact' | 'hidden';

export interface StudioUiTokens {
  surface: StudioSurfaceSkin;
  density: StudioDensity;
  fontSize: StudioFontSize;
  radius: StudioRadiusScale;
  accent: StudioAccentToken;
  ribbonMode: StudioRibbonMode;
}

export const STORAGE_KEY_STUDIO_UI_TOKENS = 'mochi_studio_ui_tokens_v1';

export const DEFAULT_STUDIO_UI_TOKENS: StudioUiTokens = {
  surface: 'default',
  density: 'default',
  fontSize: 'md',
  radius: 'default',
  accent: 'theme',
  ribbonMode: 'full'
};

export interface StudioSurfaceTheme {
  id: Exclude<StudioSurfaceSkin, 'default'>;
  name: string;
  tagline: string;
  scheme: 'dark' | 'light';
  preview: {
    bg: string;
    sidebar: string;
    panel: string;
    border: string;
    accent: string;
    text: string;
  };
}

export const STUDIO_SURFACE_THEMES: StudioSurfaceTheme[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Pro',
    tagline: 'Deep graphite IDE & cobalt accent',
    scheme: 'dark',
    preview: { bg: '#0b0d12', sidebar: '#12161e', panel: '#171c26', border: '#303a4c', accent: '#3b82f6', text: '#f3f6fc' }
  },
  {
    id: 'midnight',
    name: 'Midnight Deck',
    tagline: 'Sapphire twilight & luminous indigo',
    scheme: 'dark',
    preview: { bg: '#090d18', sidebar: '#101729', panel: '#151e34', border: '#2f4066', accent: '#6366f1', text: '#eef4ff' }
  },
  {
    id: 'graphite',
    name: 'Graphite Warm',
    tagline: 'Neutral cinema charcoal & amber',
    scheme: 'dark',
    preview: { bg: '#121214', sidebar: '#1b1b1f', panel: '#212126', border: '#3e3e48', accent: '#f59e0b', text: '#f6f6f8' }
  },
  {
    id: 'forest',
    name: 'Emerald Pine',
    tagline: 'Botanical spruce & crisp emerald',
    scheme: 'dark',
    preview: { bg: '#09110f', sidebar: '#101d19', panel: '#152621', border: '#2e4e44', accent: '#10b981', text: '#ecf9f4' }
  },
  {
    id: 'daylight',
    name: 'Quartz Daylight',
    tagline: 'Clean alabaster & crisp elevation',
    scheme: 'light',
    preview: { bg: '#ecf0f7', sidebar: '#f8fafd', panel: '#ffffff', border: '#ced7e5', accent: '#2563eb', text: '#0f172a' }
  },
  {
    id: 'nordic',
    name: 'Nordic Frost',
    tagline: 'Airy glacier slate & sky cerulean',
    scheme: 'light',
    preview: { bg: '#e4eff9', sidebar: '#f3f9fe', panel: '#fbfeff', border: '#b8d3ea', accent: '#0284c7', text: '#0c2236' }
  }
];

export function getStudioSurfaceTheme(surface: StudioSurfaceSkin): StudioSurfaceTheme | null {
  if (surface === 'default') return null;
  return STUDIO_SURFACE_THEMES.find((item) => item.id === surface) ?? null;
}

export interface StudioAccentOption {
  id: StudioAccentToken;
  label: string;
  swatchRgb: string;
}

export const STUDIO_ACCENT_OPTIONS: StudioAccentOption[] = [
  { id: 'theme', label: 'Auto', swatchRgb: 'var(--studio-accent-rgb)' },
  { id: 'sky', label: 'Blue', swatchRgb: '59 130 246' },
  { id: 'indigo', label: 'Indigo', swatchRgb: '99 102 241' },
  { id: 'emerald', label: 'Emerald', swatchRgb: '16 185 129' },
  { id: 'amber', label: 'Amber', swatchRgb: '245 158 11' },
  { id: 'rose', label: 'Rose', swatchRgb: '244 63 94' },
  { id: 'violet', label: 'Violet', swatchRgb: '139 92 246' }
];

const VALID_SURFACE = new Set<StudioSurfaceSkin>(['default', 'obsidian', 'midnight', 'graphite', 'forest', 'daylight', 'nordic']);
const VALID_DENSITY = new Set<StudioDensity>(['compact', 'default', 'comfortable']);
const VALID_FONT = new Set<StudioFontSize>(['sm', 'md', 'lg', 'xl']);
const VALID_RADIUS = new Set<StudioRadiusScale>(['sharp', 'default', 'round']);
const VALID_ACCENT = new Set<StudioAccentToken>(['theme', 'sky', 'indigo', 'emerald', 'amber', 'rose', 'violet']);
const VALID_RIBBON = new Set<StudioRibbonMode>(['full', 'compact', 'hidden']);

export function sanitizeStudioUiTokens(raw: Partial<StudioUiTokens> | null | undefined): StudioUiTokens {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STUDIO_UI_TOKENS };
  return {
    surface: raw.surface && VALID_SURFACE.has(raw.surface) ? raw.surface : DEFAULT_STUDIO_UI_TOKENS.surface,
    density: raw.density && VALID_DENSITY.has(raw.density) ? raw.density : DEFAULT_STUDIO_UI_TOKENS.density,
    fontSize: raw.fontSize && VALID_FONT.has(raw.fontSize) ? raw.fontSize : DEFAULT_STUDIO_UI_TOKENS.fontSize,
    radius: raw.radius && VALID_RADIUS.has(raw.radius) ? raw.radius : DEFAULT_STUDIO_UI_TOKENS.radius,
    accent: raw.accent && VALID_ACCENT.has(raw.accent) ? raw.accent : DEFAULT_STUDIO_UI_TOKENS.accent,
    ribbonMode: raw.ribbonMode && VALID_RIBBON.has(raw.ribbonMode) ? raw.ribbonMode : DEFAULT_STUDIO_UI_TOKENS.ribbonMode
  };
}

export function loadStudioUiTokens(): StudioUiTokens {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_STUDIO_UI_TOKENS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STUDIO_UI_TOKENS);
    return raw ? sanitizeStudioUiTokens(JSON.parse(raw) as Partial<StudioUiTokens>) : { ...DEFAULT_STUDIO_UI_TOKENS };
  } catch {
    return { ...DEFAULT_STUDIO_UI_TOKENS };
  }
}

function saveStudioUiTokens(tokens: StudioUiTokens): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY_STUDIO_UI_TOKENS, JSON.stringify(tokens));
  } catch {
    // Ignore storage quota errors
  }
}

/** Applies CSS token selector attributes onto <html> so all studio-* CSS tokens react live. */
export function applyStudioUiTokensToRoot(tokens: StudioUiTokens): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (tokens.surface === 'default') delete root.dataset.studioSurface;
  else root.dataset.studioSurface = tokens.surface;

  if (tokens.density === 'default') delete root.dataset.studioDensity;
  else root.dataset.studioDensity = tokens.density;

  if (tokens.fontSize === 'md') delete root.dataset.studioFontSize;
  else root.dataset.studioFontSize = tokens.fontSize;

  if (tokens.radius === 'default') delete root.dataset.studioRadius;
  else root.dataset.studioRadius = tokens.radius;

  if (tokens.accent === 'theme') delete root.dataset.studioAccent;
  else root.dataset.studioAccent = tokens.accent;

  if (tokens.ribbonMode === 'full') delete root.dataset.studioRibbon;
  else root.dataset.studioRibbon = tokens.ribbonMode;
}

interface StudioUiTokensStore extends StudioUiTokens {
  initTokens: () => void;
  updateTokens: (patch: Partial<StudioUiTokens>) => void;
  resetTokens: () => void;
}

export const useStudioUiTokens = create<StudioUiTokensStore>((set, get) => ({
  ...DEFAULT_STUDIO_UI_TOKENS,
  initTokens: () => {
    const loaded = loadStudioUiTokens();
    applyStudioUiTokensToRoot(loaded);
    set(loaded);
  },
  updateTokens: (patch) => {
    const current: StudioUiTokens = {
      surface: get().surface,
      density: get().density,
      fontSize: get().fontSize,
      radius: get().radius,
      accent: get().accent,
      ribbonMode: get().ribbonMode
    };
    const next = sanitizeStudioUiTokens({ ...current, ...patch });
    applyStudioUiTokensToRoot(next);
    saveStudioUiTokens(next);
    set(next);
  },
  resetTokens: () => {
    const fresh = { ...DEFAULT_STUDIO_UI_TOKENS };
    applyStudioUiTokensToRoot(fresh);
    saveStudioUiTokens(fresh);
    set(fresh);
  }
}));
