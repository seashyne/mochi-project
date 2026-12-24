// Maps owned shop items across all 7 slots to avatar fields the 3D runtime renders (M31)

import { AvatarCatalogItem } from '../api/types';
import { ShopItem } from '../api/shopTypes';

export type AccessoryField = 'hatId' | 'shirtId' | 'hairId' | 'faceId' | 'backId' | 'pantsId' | 'skinId' | 'headDecalId' | 'wristId' | 'waistId' | 'emoteIds' | 'emotePackId';

export interface EquippableAccessory {
  field: AccessoryField;
  id: string;
}

const SLOT_TO_FIELD: Partial<Record<string, AccessoryField>> = {
  hat: 'hatId',
  shirt: 'shirtId',
  hair: 'hairId',
  face: 'faceId',
  back: 'backId',
  pants: 'pantsId',
  skin: 'skinId',
  headDecal: 'headDecalId',
  wrist: 'wristId',
  waist: 'waistId',
  emote: 'emoteIds',
  emote_pack: 'emotePackId'
};

export function resolveEquippable(
  item: ShopItem | undefined,
  catalog: AvatarCatalogItem[]
): EquippableAccessory | null {
  const field = item?.slot ? SLOT_TO_FIELD[item.slot] : undefined;
  if (!item || !field) return null;
  const key = item.assetKey || item.id;
  const match = catalog.find((entry) => entry.id === key && entry.kind === item.slot);
  if (match) return { field, id: match.id };
  if (item.slot === 'emote_pack') return { field: 'emotePackId', id: item.id };
  if (item.id.startsWith('ugc_') || item.assetKey?.endsWith('.glb')) {
    return { field, id: item.id };
  }
  return null;
}

export function isEquipped(
  avatar: { hatId?: string; shirtId?: string; hairId?: string; faceId?: string; backId?: string; pantsId?: string; skinId?: string; headDecalId?: string; wristId?: string; waistId?: string; emoteIds?: string[]; emotePackId?: string } | null,
  accessory: EquippableAccessory | null
): boolean {
  if (!avatar || !accessory) return false;
  if (accessory.field === 'emoteIds') {
    return Array.isArray(avatar.emoteIds) && avatar.emoteIds.includes(accessory.id);
  }
  return avatar[accessory.field] === accessory.id;
}
