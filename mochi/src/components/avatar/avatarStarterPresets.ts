// Curated starter avatar color presets (zero fake store IDs; pure humanoid color palettes).

import { DEFAULT_AVATAR_COLORS, type UserAvatarColors } from '../../engine/avatar/avatarBuilder';
import type { ClothingTranslations } from '../../i18n/clothingTypes';

export interface AvatarStarterPreset {
  id: string;
  labelKey: keyof ClothingTranslations;
  colors: Pick<
    UserAvatarColors,
    'headColor' | 'torsoColor' | 'leftArmColor' | 'rightArmColor' | 'leftLegColor' | 'rightLegColor'
  >;
}

export const AVATAR_STARTER_PRESETS: AvatarStarterPreset[] = [
  {
    id: 'cobalt',
    labelKey: 'presetCobalt',
    colors: {
      headColor: '#f5d0a9',
      torsoColor: '#3b82f6',
      leftArmColor: '#f5d0a9',
      rightArmColor: '#f5d0a9',
      leftLegColor: '#1e293b',
      rightLegColor: '#1e293b'
    }
  },
  {
    id: 'stealth',
    labelKey: 'presetStealth',
    colors: {
      headColor: '#d4d8e0',
      torsoColor: '#23262c',
      leftArmColor: '#30333c',
      rightArmColor: '#30333c',
      leftLegColor: '#141519',
      rightLegColor: '#141519'
    }
  },
  {
    id: 'emerald',
    labelKey: 'presetEmerald',
    colors: {
      headColor: '#f6d5b0',
      torsoColor: '#10b981',
      leftArmColor: '#f6d5b0',
      rightArmColor: '#f6d5b0',
      leftLegColor: '#1f2937',
      rightLegColor: '#1f2937'
    }
  },
  {
    id: 'solar',
    labelKey: 'presetSolar',
    colors: {
      headColor: '#fcd34d',
      torsoColor: '#f97316',
      leftArmColor: '#fcd34d',
      rightArmColor: '#fcd34d',
      leftLegColor: '#27272a',
      rightLegColor: '#27272a'
    }
  },
  {
    id: 'sakura',
    labelKey: 'presetSakura',
    colors: {
      headColor: '#fde2d0',
      torsoColor: '#ec4899',
      leftArmColor: '#fde2d0',
      rightArmColor: '#fde2d0',
      leftLegColor: '#312e81',
      rightLegColor: '#312e81'
    }
  },
  {
    id: 'classic',
    labelKey: 'presetClassic',
    colors: {
      headColor: DEFAULT_AVATAR_COLORS.headColor,
      torsoColor: DEFAULT_AVATAR_COLORS.torsoColor,
      leftArmColor: DEFAULT_AVATAR_COLORS.leftArmColor,
      rightArmColor: DEFAULT_AVATAR_COLORS.rightArmColor,
      leftLegColor: DEFAULT_AVATAR_COLORS.leftLegColor,
      rightLegColor: DEFAULT_AVATAR_COLORS.rightLegColor
    }
  }
];

export function matchesPreset(colors: Partial<UserAvatarColors>, preset: AvatarStarterPreset): boolean {
  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const c = preset.colors;
  return (
    norm(colors.headColor) === norm(c.headColor) &&
    norm(colors.torsoColor) === norm(c.torsoColor) &&
    norm(colors.leftArmColor) === norm(c.leftArmColor) &&
    norm(colors.rightArmColor) === norm(c.rightArmColor) &&
    norm(colors.leftLegColor) === norm(c.leftLegColor) &&
    norm(colors.rightLegColor) === norm(c.rightLegColor)
  );
}
