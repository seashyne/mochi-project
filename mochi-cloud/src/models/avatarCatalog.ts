// Curated avatar accessory catalog types and identifier helpers.
//
// The platform ships no built-in accessories: the avatar is designed around the
// R6 rig and a skin system, and creators publish real items through the
// registry (`avatar_assets`). The helpers below stay for callers that validate
// ids against the curated set; with an empty set only registry-backed creator
// assets can be equipped.

export type AccessoryKind = 'hat' | 'shirt' | 'hair' | 'face' | 'back' | 'pants' | 'emote';

export interface AvatarCatalogItem {
  id: string;
  kind: AccessoryKind;
  name: string;
  style: string;
  color: string;
}

export const AVATAR_CATALOG: AvatarCatalogItem[] = [];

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
