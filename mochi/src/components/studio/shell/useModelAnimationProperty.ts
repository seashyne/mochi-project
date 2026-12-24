import { useEffect, useState } from 'react';
import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';
import { getModelAnimations } from '@/engine/assets/modelLoader';
import type { StudioObject } from '@/engine/studio/types';
import type { PropertyGroupDef } from './propertyControls';

export function useModelAnimationProperty(
  object: StudioObject,
  onUpdate: (id: string, patch: Partial<StudioObject>) => void
): PropertyGroupDef | undefined {
  const url = object.type === 'model' ? object.assetUrl : undefined;
  const [loaded, setLoaded] = useState<{ url: string; names: string[] }>();
  const t = useOptionalI18n()?.t.studio ?? enStudio;
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    void getModelAnimations(url).then((clips) => {
      if (!cancelled) setLoaded({ url, names: clips.slice(0, 128).map((clip) => clip.name) });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [url]);

  if (!loaded?.names.length || loaded.url !== url) return undefined;
  return {
    title: t.modelClip,
    rows: [{
      key: 'modelAnimation',
      label: t.modelClip,
      control: {
        type: 'select',
        value: String(object.modelAnimation ?? ''),
        options: [
          { label: t.modelClipRest, value: '' },
          ...loaded.names.map((name, index) => ({ label: name || String(index + 1), value: String(index) }))
        ],
        onChange: (value) => onUpdate(object.id, { modelAnimation: value === '' ? null : Number(value) })
      }
    }]
  };
}
