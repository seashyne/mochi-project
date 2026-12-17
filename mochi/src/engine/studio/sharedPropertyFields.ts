// Shared-field policy for multi-select editing in the Studio Properties dock.
// A shared field is one whose value every selected part can carry: the grid
// marks the row mixed when the selection disagrees, and one edit writes the
// whole selection. Effective values normalise the Studio defaults so "unset"
// and "explicitly default" never read as a difference.
//
// This module is the only place that decides which part fields are shared.
// The property grid reads it to flag mixed rows, and the batch update path
// reads it to decide whether an edit fans out to the whole selection.

import type { StudioObject } from './types';

export const SHARED_FIELD_KEYS = [
  'color', 'material', 'transparency', 'visible', 'castShadow',
  'anchored', 'canCollide', 'canQuery', 'canTouch', 'locked',
  'reflectance', 'friction', 'elasticity', 'tags', 'attributes',
  'materialTexture', 'textureAccessId', 'textureUrl',
  'normalTextureAccessId', 'normalTextureUrl',
  'roughnessTextureAccessId', 'roughnessTextureUrl',
  'metalnessTextureAccessId', 'metalnessTextureUrl',
  'aoTextureAccessId', 'aoTextureUrl',
  'neutral', 'spawnZone'
] as const;

export type SharedFieldKey = (typeof SHARED_FIELD_KEYS)[number];

/** The texture slots a part can carry, in the order the picker shows them. */
export const SHARED_TEXTURE_FIELD_KEYS: readonly SharedFieldKey[] = [
  'materialTexture', 'textureAccessId', 'textureUrl',
  'normalTextureAccessId', 'normalTextureUrl',
  'roughnessTextureAccessId', 'roughnessTextureUrl',
  'metalnessTextureAccessId', 'metalnessTextureUrl',
  'aoTextureAccessId', 'aoTextureUrl'
];

const SHARED_FIELD_SET: ReadonlySet<string> = new Set(SHARED_FIELD_KEYS);

export function isSharedFieldKey(key: string): key is SharedFieldKey {
  return SHARED_FIELD_SET.has(key);
}

const NULLABLE_TEXTURE_KEYS = new Set<SharedFieldKey>([
  'textureAccessId', 'textureUrl',
  'normalTextureAccessId', 'normalTextureUrl',
  'roughnessTextureAccessId', 'roughnessTextureUrl',
  'metalnessTextureAccessId', 'metalnessTextureUrl',
  'aoTextureAccessId', 'aoTextureUrl'
]);

/** Attribute maps compare by content, not by key order. */
function attributeSignature(object: StudioObject): string {
  const attributes = object.attributes ?? {};
  return JSON.stringify(Object.keys(attributes).sort().map((key) => [key, attributes[key]]));
}

/**
 * Value the Studio shows for a shared field, defaults included. The defaults
 * mirror what the property grid renders, so an unset field and an explicitly
 * default field never read as a difference.
 */
export function sharedFieldValue(object: StudioObject, key: SharedFieldKey): unknown {
  switch (key) {
    case 'material':
      return object.material ?? 'plastic';
    case 'transparency':
      return object.transparency ?? 0;
    case 'visible':
      return object.visible !== false;
    case 'castShadow':
      return object.castShadow !== false;
    case 'anchored':
      return object.anchored !== false;
    case 'canCollide':
      return object.canCollide !== false;
    case 'canQuery':
      return object.canQuery !== false;
    case 'canTouch':
      return object.canTouch !== false;
    case 'locked':
      return Boolean(object.locked);
    case 'reflectance':
      return object.reflectance ?? 0;
    case 'friction':
      return object.friction ?? 0.5;
    case 'elasticity':
      return object.elasticity ?? 0;
    case 'tags':
      return (object.tags ?? []).join(', ');
    case 'attributes':
      return attributeSignature(object);
    case 'neutral':
      return object.neutral !== false;
    case 'spawnZone':
      return object.spawnZone ?? '';
    case 'materialTexture':
      return object.materialTexture ?? '';
    default:
      if (NULLABLE_TEXTURE_KEYS.has(key)) {
        return (object[key] as string | null | undefined) ?? '';
      }
      return object[key];
  }
}

/** True when the selected parts disagree on this shared field. */
export function isSharedFieldMixed(objects: StudioObject[], key: SharedFieldKey): boolean {
  if (objects.length < 2) return false;
  const first = sharedFieldValue(objects[0], key);
  return objects.some((object) => sharedFieldValue(object, key) !== first);
}

/** Every shared field the current selection disagrees on. */
export function mixedSharedFieldKeys(objects: StudioObject[]): Set<SharedFieldKey> {
  const mixed = new Set<SharedFieldKey>();
  if (objects.length < 2) return mixed;
  for (const key of SHARED_FIELD_KEYS) {
    if (isSharedFieldMixed(objects, key)) mixed.add(key);
  }
  return mixed;
}
