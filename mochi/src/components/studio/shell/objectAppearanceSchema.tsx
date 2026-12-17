// Appearance and Behavior property rows for a part.
//
// These rows back the shared fields: the value belongs to the part, but a
// multi-selection can carry one value for all of them. The sharedKeys tag on
// each row tells the grid which fields to watch, so a row whose value differs
// across the selection is marked mixed instead of silently showing one part.

import {
  type StudioMaterial,
  type StudioObject
} from '@/engine/studio/types';
import { STUDIO_MATERIAL_CATALOG } from '@/engine/studio/proceduralMaterials';
import { SHARED_TEXTURE_FIELD_KEYS } from '@/engine/studio/sharedPropertyFields';
import type { PropertyGroupDef } from './propertyControls';
import { StudioTexturePickerField } from './StudioTexturePickerField';

const MATERIAL_OPTIONS: { value: StudioMaterial; label: string }[] = [
  { value: 'plastic', label: 'Plastic' },
  { value: 'neon', label: 'Neon' },
  { value: 'metal', label: 'Metal' },
  { value: 'glass', label: 'Glass' },
  { value: 'wood', label: 'Wood' }
];

/** Material hues offered in the swatch row, mirroring the insert palette. */
export const COLOR_PRESETS = [
  '#6366f1',
  '#38bdf8',
  '#00a2ff',
  '#fbbf24',
  '#10b981',
  '#ef4444',
  '#ec4899',
  '#f97316'
];

export function buildAppearanceGroup(
  object: StudioObject,
  set: (updates: Partial<StudioObject>) => void,
  onOpenMaterialLibrary?: () => void
): PropertyGroupDef {
  return {
    title: 'Appearance',
    rows: [
      {
        key: 'color',
        label: 'Color',
        sharedKeys: ['color'],
        control: {
          type: 'swatches',
          value: object.color,
          presets: COLOR_PRESETS,
          onChange: (color) => set({ color })
        }
      },
      {
        key: 'material',
        label: 'Material',
        sharedKeys: ['material'],
        control: {
          type: 'select',
          value: object.material ?? 'plastic',
          options: MATERIAL_OPTIONS,
          onChange: (material) => set({ material: material as StudioMaterial })
        },
        selectOptionsOverride: STUDIO_MATERIAL_CATALOG.map((m) => ({
          value: m.value,
          label: m.label
        }))
      },
      {
        key: 'texture',
        label: 'Texture',
        sharedKeys: [...SHARED_TEXTURE_FIELD_KEYS],
        control: {
          type: 'readonly',
          value:
            object.materialTexture ||
            (object.textureAccessId || object.textureUrl ? 'Uploaded texture' : 'None')
        },
        renderOverride: () => (
          <StudioTexturePickerField
            object={object}
            onUpdate={set}
            onOpenLibrary={onOpenMaterialLibrary}
          />
        )
      },
      {
        key: 'transparency',
        label: 'Transparency',
        sharedKeys: ['transparency'],
        control: {
          type: 'slider',
          value: object.transparency ?? 0,
          min: 0,
          max: 1,
          step: 0.05,
          onChange: (transparency) => set({ transparency })
        }
      },
      {
        key: 'castShadow',
        label: 'CastShadow',
        sharedKeys: ['castShadow'],
        control: {
          type: 'toggle',
          value: object.castShadow !== false,
          onChange: (castShadow) => set({ castShadow })
        }
      }
    ]
  };
}

export function buildBehaviorGroup(
  object: StudioObject,
  set: (updates: Partial<StudioObject>) => void
): PropertyGroupDef {
  return {
    title: 'Behavior',
    rows: [
      {
        key: 'anchored',
        label: 'Anchored',
        sharedKeys: ['anchored'],
        control: {
          type: 'toggle',
          value: object.anchored !== false,
          onChange: (anchored) => set({ anchored })
        }
      },
      {
        key: 'canCollide',
        label: 'CanCollide',
        sharedKeys: ['canCollide'],
        control: {
          type: 'toggle',
          value: object.canCollide !== false,
          onChange: (canCollide) => set({ canCollide })
        }
      },
      {
        key: 'canQuery',
        label: 'CanQuery',
        sharedKeys: ['canQuery'],
        control: {
          type: 'toggle',
          value: object.canQuery !== false,
          onChange: (canQuery) => set({ canQuery })
        }
      },
      {
        key: 'tags',
        label: 'Tags',
        sharedKeys: ['tags'],
        control: {
          type: 'text',
          value: object.tags ? object.tags.join(', ') : '',
          onChange: (tags) =>
            set({ tags: tags.split(',').map((s) => s.trim()).filter((s) => s.length > 0) })
        }
      },
      {
        key: 'attributes',
        label: 'Attributes',
        sharedKeys: ['attributes'],
        control: {
          type: 'text',
          value: object.attributes ? JSON.stringify(object.attributes) : '{}',
          onChange: (attr) => {
            try {
              set({ attributes: JSON.parse(attr) });
            } catch (e) {}
          }
        }
      }
    ]
  };
}
