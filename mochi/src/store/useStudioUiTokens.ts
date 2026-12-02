// Reactive store for Mochi Studio CSS Design Tokens: density, font scale,
// corner radius, semantic accent override, and ribbon mode. Persists cleanly
// to localStorage and writes data-studio-* attributes onto <html>.

import { create } from 'zustand';

export type StudioDensity = 'compact' | 'default' | 'comfortable';
export type StudioFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type StudioRadiusScale = 'sharp' | 'default' | 'round';
export type StudioAccentToken = 'theme' | 'sky' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';
export type StudioRibbonMode = 'full' | 'compact' | 'hidden';

export interface StudioUiTokens {
  density: StudioDensity;
  fontSize: StudioFontSize;
  radius: StudioRadiusScale;
  accent: StudioAccentToken;
  ribbonMode: StudioRibbonMode;
}

export const STORAGE_KEY_STUDIO_UI_TOKENS = 'mochi_studio_ui_tokens_v1';

export const DEFAULT_STUDIO_UI_TOKENS: StudioUiTokens = {
  density: 'default',
  fontSize: 'md',
  radius: 'default',
  accent: 'theme',
  ribbonMode: 'full'
};

export interface StudioAccentOption {
  id: StudioAccentToken;
  label: string;
  swatchRgb: string;
}

export const STUDIO_ACCENT_OPTIONS: StudioAccentOption[] = [
  { id: 'theme', label: 'Theme', swatchRgb: 'var(--studio-accent-rgb)' },
  { id: 'sky', label: 'Slate Blue', swatchRgb: '112 152 214' },
  { id: 'indigo', label: 'Indigo', swatchRgb: '138 148 214' },
  { id: 'emerald', label: 'Sage', swatchRgb: '106 178 146' },
  { id: 'amber', label: 'Sand', swatchRgb: '210 172 110' },
  { id: 'rose', label: 'Dusty Rose', swatchRgb: '208 132 146' },
  { id: 'violet', label: 'Lavender', swatchRgb: '162 146 212' }
];

const VALID_DENSITY = new Set<StudioDensity>(['compact', 'default', 'comfortable']);
const VALID_FONT = new Set<StudioFontSize>(['sm', 'md', 'lg', 'xl']);
const VALID_RADIUS = new Set<StudioRadiusScale>(['sharp', 'default', 'round']);
const VALID_ACCENT = new Set<StudioAccentToken>(['theme', 'sky', 'indigo', 'emerald', 'amber', 'rose', 'violet']);
const VALID_RIBBON = new Set<StudioRibbonMode>(['full', 'compact', 'hidden']);

export function sanitizeStudioUiTokens(raw: Partial<StudioUiTokens> | null | undefined): StudioUiTokens {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STUDIO_UI_TOKENS };
  return {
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
