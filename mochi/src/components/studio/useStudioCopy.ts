import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';
import type { TerrainBiomeId, TerrainMaterialId, TerrainTool } from '@/engine/studio/advancedTypes';

export function useStudioCopy() {
  return useOptionalI18n()?.t.studio ?? enStudio;
}

export function terrainLabel(t: typeof enStudio, id: TerrainBiomeId | TerrainMaterialId | TerrainTool) {
  const key = `terrain${id[0].toUpperCase()}${id.slice(1)}` as `terrain${Capitalize<typeof id>}`;
  return t[key];
}
