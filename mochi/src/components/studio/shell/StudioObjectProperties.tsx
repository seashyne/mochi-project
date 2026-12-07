// Compact property grid for a selected part: identity, transform, appearance and
// behaviour. Rotation is authored in degrees and stored in radians.

import React, { useState } from 'react';
import {
  OBJECT_TYPE_DEFAULTS,
  type StudioMaterial,
  type StudioObject,
  type StudioObjectType
} from '@/engine/studio/types';
import { STUDIO_MATERIAL_CATALOG } from '@/engine/studio/proceduralMaterials';
import { applySizeChange, type SizeAnchorMode } from '@/engine/studio/faceResizeMath';
import { getStudioService } from '@/engine/studio/services';
import { SCRIPT_CLASS_TYPES, scriptBadgeForType } from '@/engine/studio/scriptTargetHelpers';
import { PropertyGroupsView, type PropertyGroupDef } from './propertyControls';
import { buildWorldUiPropertyGroups } from './worldUiPropertySchema';
import { StudioTexturePickerField } from './StudioTexturePickerField';
import { StudioSizeQuickTools } from './StudioPartQuickControls';

export const NON_SPATIAL_OBJECT_TYPES = new Set<StudioObjectType>([
  'script',
  'local_script',
  'module_script',
  'folder',
  'remote_event',
  'remote_function',
  'bindable_event'
]);

export const NON_SCRIPTABLE_OBJECT_TYPES = new Set<StudioObjectType>([
  'folder',
  'remote_event',
  'remote_function',
  'bindable_event'
]);

const MATERIAL_OPTIONS: { value: StudioMaterial; label: string }[] = [
  { value: 'plastic', label: 'Plastic' },
  { value: 'neon', label: 'Neon' },
  { value: 'metal', label: 'Metal' },
  { value: 'glass', label: 'Glass' },
  { value: 'wood', label: 'Wood' }
];

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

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

export function buildObjectPropertyGroups(
  object: StudioObject,
  onUpdate: (id: string, updates: Partial<StudioObject>) => void,
  onOpenMaterialLibrary?: () => void,
  sizeAnchor: SizeAnchorMode = 'pos',
  onSizeAnchorChange?: (mode: SizeAnchorMode) => void
): PropertyGroupDef[] {
  const set = (updates: Partial<StudioObject>) => onUpdate(object.id, updates);
  const rotationDegrees = {
    x: Math.round(object.rotation.x * RAD_TO_DEG * 10) / 10,
    y: Math.round(object.rotation.y * RAD_TO_DEG * 10) / 10,
    z: Math.round(object.rotation.z * RAD_TO_DEG * 10) / 10
  };
  const isSpatial = !NON_SPATIAL_OBJECT_TYPES.has(object.type);

  const groups: PropertyGroupDef[] = [
    {
      title: 'Data',
      rows: [
        {
          key: 'name',
          label: 'Name',
          control: { type: 'text', value: object.name, onChange: (name) => set({ name }) }
        },
        {
          key: 'className',
          label: 'ClassName',
          control: { type: 'readonly', value: OBJECT_TYPE_DEFAULTS[object.type]?.label ?? object.type }
        },
        {
          key: 'parent',
          label: 'Parent',
          control: {
            type: 'readonly',
            value: object.parentId
              ? object.parentId
              : getStudioService(object.serviceId ?? 'workspace')?.name ?? 'Workspace'
          }
        }
      ]
    }
  ];

  if (isSpatial) {
    groups.push(
      {
        title: 'Transform',
        rows: [
          {
            key: 'position',
            label: 'Position',
            control: {
              type: 'vector3',
              value: object.position,
              step: 0.25,
              resetValue: 0,
              onChange: (position) => set({ position })
            }
          },
          {
            key: 'rotation',
            label: 'Orientation',
            control: {
              type: 'vector3',
              value: rotationDegrees,
              step: 5,
              resetValue: 0,
              onChange: (degrees) =>
                set({
                  rotation: {
                    x: degrees.x * DEG_TO_RAD,
                    y: degrees.y * DEG_TO_RAD,
                    z: degrees.z * DEG_TO_RAD
                  }
                })
            }
          },
          {
            key: 'size',
            label: 'Size',
            control: {
              type: 'vector3',
              value: object.scale,
              step: 0.25,
              min: 0.05,
              resetValue: 1,
              onChange: (scale) => set(applySizeChange(object, scale, sizeAnchor, 0.05))
            },
            extraBelow: (
              <StudioSizeQuickTools
                object={object}
                onUpdate={set}
                anchorMode={sizeAnchor}
                onAnchorModeChange={onSizeAnchorChange}
              />
            )
          }
        ]
      },
      {
        title: 'Appearance',
        rows: [
          {
            key: 'color',
            label: 'Color',
            control: { type: 'swatches', value: object.color, presets: COLOR_PRESETS, onChange: (color) => set({ color }) }
          },
          {
            key: 'material',
            label: 'Material',
            control: {
              type: 'select',
              value: object.material ?? 'plastic',
              options: MATERIAL_OPTIONS,
              onChange: (material) => set({ material: material as StudioMaterial })
            },
            selectOptionsOverride: STUDIO_MATERIAL_CATALOG.map((m) => ({ value: m.value, label: m.label }))
          },
          {
            key: 'texture',
            label: 'Texture',
            control: {
              type: 'readonly',
              value: object.materialTexture || (object.textureAccessId || object.textureUrl ? 'Uploaded texture' : 'None')
            },
            renderOverride: () => (
              <StudioTexturePickerField object={object} onUpdate={set} onOpenLibrary={onOpenMaterialLibrary} />
            )
          },
          {
            key: 'transparency',
            label: 'Transparency',
            control: { type: 'slider', value: object.transparency ?? 0, min: 0, max: 1, step: 0.05, onChange: (transparency) => set({ transparency }) }
          },
          {
            key: 'castShadow',
            label: 'CastShadow',
            control: { type: 'toggle', value: object.castShadow !== false, onChange: (castShadow) => set({ castShadow }) }
          }
        ]
      },
      {
        title: 'Behavior',
        rows: [
          { key: 'anchored', label: 'Anchored', control: { type: 'toggle', value: object.anchored !== false, onChange: (anchored) => set({ anchored }) } },
          { key: 'canCollide', label: 'CanCollide', control: { type: 'toggle', value: object.canCollide !== false, onChange: (canCollide) => set({ canCollide }) } },
          { key: 'canQuery', label: 'CanQuery', control: { type: 'toggle', value: object.canQuery !== false, onChange: (canQuery) => set({ canQuery }) } },
          {
            key: 'tags',
            label: 'Tags',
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
      }
    );
  }

  groups.push(...buildWorldUiPropertyGroups(object, set));

  if (SCRIPT_CLASS_TYPES.has(object.type)) {
    const scriptRows: PropertyGroupDef['rows'] = [
      {
        key: 'runContext',
        label: 'RunContext',
        control: { type: 'readonly', value: scriptBadgeForType(object.type) }
      }
    ];
    if (object.type !== 'module_script') {
      scriptRows.push({
        key: 'enabled',
        label: 'Enabled',
        control: {
          type: 'toggle',
          value: object.visible !== false,
          onChange: (enabled) => set({ visible: enabled })
        }
      });
    }
    groups.push({ title: 'Script', rows: scriptRows });
  }

  return groups;
}

export const StudioObjectProperties: React.FC<{
  object: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
  filter?: string;
  onOpenMaterialLibrary?: () => void;
}> = ({ object, onUpdate, filter = '', onOpenMaterialLibrary }) => {
  const [sizeAnchor, setSizeAnchor] = useState<SizeAnchorMode>('pos');
  return (
    <PropertyGroupsView
      groups={buildObjectPropertyGroups(object, onUpdate, onOpenMaterialLibrary, sizeAnchor, setSizeAnchor)}
      filter={filter}
    />
  );
};
