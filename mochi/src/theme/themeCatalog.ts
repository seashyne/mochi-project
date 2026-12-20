// Official Mochi Platform Theme Catalog: palette previews, metadata, rarity, and coin pricing.
// Every preset maps 1:1 to a [data-mochi-theme="..."] block in styles/theme-presets.css
// and to a shop_items record (slot = 'theme') in mochi-cloud D1.

export type ThemeBaseScheme = 'dark' | 'light';
export type ThemeRarity = 'starter' | 'rare' | 'epic' | 'legendary';

export type ThemePresetId =
  | 'theme_obsidian_dark'
  | 'theme_quartz_light'
  | 'theme_cyber_neon'
  | 'theme_nordic_frost'
  | 'theme_sakura_mochi'
  | 'theme_emerald_matrix'
  | 'theme_sunset_synth'
  | 'theme_royal_gold';

export interface ThemeSwatchPalette {
  bg: string;
  sidebar: string;
  card: string;
  text: string;
  textSub: string;
  accent: string;
  accentSecondary: string;
  border: string;
}

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  tagline: string;
  description: string;
  scheme: ThemeBaseScheme;
  rarity: ThemeRarity;
  price: number;
  palette: ThemeSwatchPalette;
}

export const DEFAULT_DARK_THEME_ID: ThemePresetId = 'theme_obsidian_dark';
export const DEFAULT_LIGHT_THEME_ID: ThemePresetId = 'theme_quartz_light';

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'theme_obsidian_dark',
    name: 'Obsidian Dark',
    tagline: 'Signature dark gaming glass',
    description: 'Eye-friendly deep obsidian surfaces with calm royal blue highlights.',
    scheme: 'dark',
    rarity: 'starter',
    price: 0,
    palette: {
      bg: '#111214',
      sidebar: '#16171a',
      card: '#23262c',
      text: '#f2f3f5',
      textSub: '#b5bac1',
      accent: '#3b82f6',
      accentSecondary: '#60a5fa',
      border: 'rgba(255, 255, 255, 0.14)'
    }
  },
  {
    id: 'theme_quartz_light',
    name: 'Quartz Light',
    tagline: 'Crisp studio daylight',
    description: 'Clean snow-quartz workspace with high-contrast ink and soft borders.',
    scheme: 'light',
    rarity: 'starter',
    price: 0,
    palette: {
      bg: '#f3f4f6',
      sidebar: '#ebedf0',
      card: '#ffffff',
      text: '#111318',
      textSub: '#4b5262',
      accent: '#2563eb',
      accentSecondary: '#1d4ed8',
      border: 'rgba(17, 19, 24, 0.14)'
    }
  },
  {
    id: 'theme_cyber_neon',
    name: 'Cyber Neon',
    tagline: 'Electric midnight deck',
    description: 'Deep cyber navy illuminated by razor-sharp cyan and ultraviolet glow.',
    scheme: 'dark',
    rarity: 'rare',
    price: 45,
    palette: {
      bg: '#050814',
      sidebar: '#080d20',
      card: '#101833',
      text: '#e8f4ff',
      textSub: '#8eb4e6',
      accent: '#00d4ff',
      accentSecondary: '#7c3aed',
      border: 'rgba(0, 212, 255, 0.22)'
    }
  },
  {
    id: 'theme_nordic_frost',
    name: 'Nordic Frost',
    tagline: 'Glacial clarity & arctic teal',
    description: 'Airy daylight ice surfaces paired with crisp arctic sky accents.',
    scheme: 'light',
    rarity: 'rare',
    price: 50,
    palette: {
      bg: '#eaf3fa',
      sidebar: '#dceaf5',
      card: '#f9fdff',
      text: '#0f2537',
      textSub: '#355770',
      accent: '#0284c7',
      accentSecondary: '#0ea5e9',
      border: 'rgba(2, 132, 199, 0.20)'
    }
  },
  {
    id: 'theme_sakura_mochi',
    name: 'Sakura Mochi',
    tagline: 'Velvet plum & blossom pink',
    description: 'Cozy twilight plum surfaces accented with soft sakura rose highlights.',
    scheme: 'dark',
    rarity: 'epic',
    price: 55,
    palette: {
      bg: '#130b15',
      sidebar: '#1a0f1d',
      card: '#26172a',
      text: '#fceef5',
      textSub: '#d8b4cb',
      accent: '#f472b6',
      accentSecondary: '#c084fc',
      border: 'rgba(244, 114, 182, 0.22)'
    }
  },
  {
    id: 'theme_emerald_matrix',
    name: 'Emerald Forest',
    tagline: 'Nocturnal pine & glowing jade',
    description: 'Calm dark botanical surfaces with vibrant emerald telemetry accents.',
    scheme: 'dark',
    rarity: 'rare',
    price: 60,
    palette: {
      bg: '#06110d',
      sidebar: '#091813',
      card: '#10261e',
      text: '#e6f7f0',
      textSub: '#94c4b2',
      accent: '#10b981',
      accentSecondary: '#14b8a6',
      border: 'rgba(16, 185, 129, 0.22)'
    }
  },
  {
    id: 'theme_sunset_synth',
    name: 'Sunset Synth',
    tagline: 'Twilight violet & coral amber',
    description: 'Rich dusk purple surfaces warmed by coral-rose and sunset gold gradients.',
    scheme: 'dark',
    rarity: 'epic',
    price: 75,
    palette: {
      bg: '#110a1c',
      sidebar: '#170e26',
      card: '#231538',
      text: '#faf0ff',
      textSub: '#cdb4e3',
      accent: '#fb7185',
      accentSecondary: '#f59e0b',
      border: 'rgba(251, 113, 133, 0.24)'
    }
  },
  {
    id: 'theme_royal_gold',
    name: 'Royal Gold',
    tagline: 'Obsidian noir & brushed gold',
    description: 'Prestige dark espresso glass trimmed with radiant gold accents.',
    scheme: 'dark',
    rarity: 'legendary',
    price: 95,
    palette: {
      bg: '#0b0a08',
      sidebar: '#12100d',
      card: '#1d1913',
      text: '#f8f2e4',
      textSub: '#cbbba0',
      accent: '#eab308',
      accentSecondary: '#f59e0b',
      border: 'rgba(234, 179, 8, 0.26)'
    }
  }
];

export const FREE_THEME_IDS: readonly ThemePresetId[] = THEME_PRESETS.filter((p) => p.price === 0).map(
  (p) => p.id
);

const PRESET_MAP = new Map<string, ThemePreset>(THEME_PRESETS.map((preset) => [preset.id, preset]));

export function isThemePresetId(value: string | null | undefined): value is ThemePresetId {
  return typeof value === 'string' && PRESET_MAP.has(value);
}

export function getThemePreset(id: string | null | undefined): ThemePreset {
  if (id && PRESET_MAP.has(id)) return PRESET_MAP.get(id)!;
  return THEME_PRESETS[0];
}
