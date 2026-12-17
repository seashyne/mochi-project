// Declarative property schema for a selected part: identity, transform,
// appearance and behaviour. Rotation is authored in degrees and stored in
// radians.
//
// The same schema serves a single selection and a multi-selection. Rows that
// back a shared field are tagged, so the grid can mark the ones the selection
// disagrees on instead of presenting one part's value as the selection's.

import {
  OBJECT_TYPE_DEFAULTS,
  type StudioObject,
  type StudioObjectType
} from '@/engine/studio/types';
import { applySizeChange, type SizeAnchorMode } from '@/engine/studio/faceResizeMath';
import { getStudioService } from '@/engine/studio/services';
import { SCRIPT_CLASS_TYPES, scriptBadgeForType } from '@/engine/studio/scriptTargetHelpers';
import type { PropertyGroupDef } from './propertyControls';
import { buildAppearanceGroup, buildBehaviorGroup } from './objectAppearanceSchema';

export { COLOR_PRESETS } from './objectAppearanceSchema';
import { buildWorldUiPropertyGroups } from './worldUiPropertySchema';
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

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export interface ObjectPropertyGroupOptions {
  onOpenMaterialLibrary?: () => void;
  sizeAnchor?: SizeAnchorMode;
  onSizeAnchorChange?: (mode: SizeAnchorMode) => void;
}

export function buildObjectPropertyGroups(
  object: StudioObject,
  onUpdate: (id: string, updates: Partial<StudioObject>) => void,
  options: ObjectPropertyGroupOptions = {}
): PropertyGroupDef[] {
  const {
    onOpenMaterialLibrary,
    sizeAnchor = 'pos',
    onSizeAnchorChange
  } = options;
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
          control: {
            type: 'readonly',
            value: OBJECT_TYPE_DEFAULTS[object.type]?.label ?? object.type
          }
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
    groups.push({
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
    });
    groups.push(buildAppearanceGroup(object, set, onOpenMaterialLibrary));
    groups.push(buildBehaviorGroup(object, set));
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
        sharedKeys: ['visible'],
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
