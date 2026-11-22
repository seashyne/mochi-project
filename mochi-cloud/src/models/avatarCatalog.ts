// Curated 7-slot avatar accessory & emote catalog + identifier validation (M31)

export type AccessoryKind = 'hat' | 'shirt' | 'hair' | 'face' | 'back' | 'pants' | 'emote';

export interface AvatarCatalogItem {
  id: string;
  kind: AccessoryKind;
  name: string;
  style: string;
  color: string;
}

export const AVATAR_CATALOG: AvatarCatalogItem[] = [
  { id: 'hat_cyber_beanie', kind: 'hat', name: 'Cyber Beanie', style: 'beanie', color: '#00e5ff' },
  { id: 'hat_cap_classic', kind: 'hat', name: 'Classic Cap', style: 'cap', color: '#ef4444' },
  { id: 'hat_crown_royal', kind: 'hat', name: 'Royal Crown', style: 'crown', color: '#fbbf24' },
  { id: 'hat_halo_neon', kind: 'hat', name: 'Neon Halo', style: 'halo', color: '#a3e635' },
  { id: 'hat_horns_imp', kind: 'hat', name: 'Imp Horns', style: 'horns', color: '#f43f5e' },
  { id: 'hat_bucket_studio', kind: 'hat', name: 'Studio Bucket', style: 'bucket', color: '#8b5cf6' },
  { id: 'shirt_space_cadet', kind: 'shirt', name: 'Space Cadet', style: 'decal', color: '#e0e7ff' },
  { id: 'shirt_stripes_racer', kind: 'shirt', name: 'Racer Stripes', style: 'stripes', color: '#f8fafc' },
  { id: 'shirt_hoodie_zip', kind: 'shirt', name: 'Zip Hoodie', style: 'hoodie', color: '#334155' },
  { id: 'shirt_vest_tech', kind: 'shirt', name: 'Tech Vest', style: 'vest', color: '#0ea5e9' },
  { id: 'shirt_tee_plain', kind: 'shirt', name: 'Plain Tee', style: 'tee', color: '#facc15' },
  { id: 'shirt_jacket_denim', kind: 'shirt', name: 'Denim Jacket', style: 'jacket', color: '#3b82f6' },
  { id: 'hair_spikes', kind: 'hair', name: 'Neon Spikes', style: 'spikes', color: '#0ea5e9' },
  { id: 'hair_afro', kind: 'hair', name: 'Classic Afro', style: 'afro', color: '#1f2937' },
  { id: 'hair_ponytail', kind: 'hair', name: 'Action Ponytail', style: 'ponytail', color: '#a855f7' },
  { id: 'face_visor', kind: 'face', name: 'Cyber Visor', style: 'visor', color: '#38bdf8' },
  { id: 'face_shades', kind: 'face', name: 'Pixel Shades', style: 'shades', color: '#0f172a' },
  { id: 'face_smile', kind: 'face', name: 'Star Smile', style: 'smile', color: '#f43f5e' },
  { id: 'back_wings', kind: 'back', name: 'Holo Wings', style: 'wings', color: '#22d3ee' },
  { id: 'back_pack', kind: 'back', name: 'Jet Backpack', style: 'pack', color: '#f97316' },
  { id: 'back_katana', kind: 'back', name: 'Twin Blades', style: 'katana', color: '#e2e8f0' },
  { id: 'pants_cargo', kind: 'pants', name: 'Tactical Cargo', style: 'cargo', color: '#334155' },
  { id: 'pants_stripe', kind: 'pants', name: 'Track Stripe', style: 'stripe', color: '#2563eb' },
  { id: 'pants_shorts', kind: 'pants', name: 'Builder Shorts', style: 'shorts', color: '#0f766e' },
  { id: 'emote_wave', kind: 'emote', name: 'Friendly Wave', style: 'wave', color: '#38bdf8' },
  { id: 'emote_dance', kind: 'emote', name: 'Victory Dance', style: 'dance', color: '#a855f7' },
  { id: 'emote_cheer', kind: 'emote', name: 'Jump Cheer', style: 'cheer', color: '#fbbf24' },
  { id: 'emote_spin', kind: 'emote', name: '360 Spin', style: 'spin', color: '#34d399' }
];

export function getCatalogItem(id: string): AvatarCatalogItem | undefined {
  return AVATAR_CATALOG.find((item) => item.id === id);
}

export function isValidAccessoryId(id: string, kind: AccessoryKind): boolean {
  const item = getCatalogItem(id);
  return Boolean(item && item.kind === kind);
}

export function listCatalogByKind(kind: AccessoryKind): AvatarCatalogItem[] {
  return AVATAR_CATALOG.filter((item) => item.kind === kind);
}
