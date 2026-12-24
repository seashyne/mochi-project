// Shop category tabs: kept out of ShopPage so the page stays under the cap.

import type { CosmeticSlot } from '../../api/shopTypes';

export type ShopCategoryKey = 'shopCatAll' | 'shopCatHat' | 'shopCatShirt' | 'shopCatPants' | 'shopCatFace' | 'shopCatHair' | 'shopCatBack' | 'shopCatEmote' | 'skinSlot' | 'headDecalSlot' | 'wristSlot' | 'waistSlot' | 'emotePackSlot';

export interface ShopCategory {
  id: 'all' | CosmeticSlot;
  keyName: ShopCategoryKey;
}

export const CATEGORY_KEYS: ShopCategory[] = [
  { id: 'all', keyName: 'shopCatAll' },
  { id: 'hat', keyName: 'shopCatHat' },
  { id: 'shirt', keyName: 'shopCatShirt' },
  { id: 'pants', keyName: 'shopCatPants' },
  { id: 'face', keyName: 'shopCatFace' },
  { id: 'hair', keyName: 'shopCatHair' },
  { id: 'back', keyName: 'shopCatBack' },
  { id: 'skin', keyName: 'skinSlot' },
  { id: 'headDecal', keyName: 'headDecalSlot' },
  { id: 'wrist', keyName: 'wristSlot' },
  { id: 'waist', keyName: 'waistSlot' },
  { id: 'emote_pack', keyName: 'emotePackSlot' },
  { id: 'emote', keyName: 'shopCatEmote' }
];
