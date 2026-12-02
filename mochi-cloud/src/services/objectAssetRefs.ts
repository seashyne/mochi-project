// Extracts asset access ids referenced by scene objects so a draft save can
// verify that every referenced upload exists and is readable by the author.

export interface ObjectAssetRef {
  objectId: string;
  accessId: string;
  field:
    | 'textureAccessId'
    | 'normalTextureAccessId'
    | 'roughnessTextureAccessId'
    | 'metalnessTextureAccessId'
    | 'aoTextureAccessId'
    | 'assetAccessId'
    | 'customSkyboxAccessId';
}

const REF_FIELDS: Array<Exclude<ObjectAssetRef['field'], 'customSkyboxAccessId'>> = [
  'textureAccessId',
  'normalTextureAccessId',
  'roughnessTextureAccessId',
  'metalnessTextureAccessId',
  'aoTextureAccessId',
  'assetAccessId'
];

export function collectObjectAssetRefs(manifest: unknown): ObjectAssetRef[] {
  if (!manifest || typeof manifest !== 'object') return [];
  const root = manifest as Record<string, unknown>;
  const refs: ObjectAssetRef[] = [];
  const seen = new Set<string>();

  const env = root.environment;
  if (env && typeof env === 'object') {
    const skyAccess = (env as Record<string, unknown>).customSkyboxAccessId;
    if (typeof skyAccess === 'string' && skyAccess.trim()) {
      const accessId = skyAccess.trim();
      seen.add(`environment:customSkyboxAccessId:${accessId}`);
      refs.push({ objectId: 'environment', accessId, field: 'customSkyboxAccessId' });
    }
  }

  const objects = root.objects;
  if (!Array.isArray(objects)) return refs;

  objects.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const object = entry as Record<string, unknown>;
    const objectId =
      typeof object.id === 'string' && object.id.trim() ? object.id.trim() : `object_${index}`;

    for (const field of REF_FIELDS) {
      const value = object[field];
      if (typeof value !== 'string' || !value.trim()) continue;
      const accessId = value.trim();
      const dedupeKey = `${objectId}:${field}:${accessId}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      refs.push({ objectId, accessId, field });
    }
  });

  return refs;
}

export function formatRefFailure(ref: ObjectAssetRef, reason: string): string {
  return `${ref.objectId}.${ref.field} -> ${ref.accessId}: ${reason}`;
}
