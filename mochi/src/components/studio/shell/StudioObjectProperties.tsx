// Property grid for the selected part: identity, transform, appearance and
// behaviour.
//
// The row schema lives in objectPropertySchema.ts. This component renders it
// and marks the shared fields the current selection disagrees on, so the grid
// never presents one part's value as if it were the selection's.

import React, { useState } from 'react';
import type { StudioObject } from '@/engine/studio/types';
import type { SizeAnchorMode } from '@/engine/studio/faceResizeMath';
import type { SharedFieldKey } from '@/engine/studio/sharedPropertyFields';
import { PropertyGroupsView } from './propertyControls';
import { buildObjectPropertyGroups } from './objectPropertySchema';
import { useStudioMixedCopy } from './useStudioMixedCopy';
import { useModelAnimationProperty } from './useModelAnimationProperty';

export {
  COLOR_PRESETS,
  NON_SCRIPTABLE_OBJECT_TYPES,
  NON_SPATIAL_OBJECT_TYPES,
  buildObjectPropertyGroups
} from './objectPropertySchema';

export interface StudioObjectPropertiesProps {
  object: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
  filter?: string;
  onOpenMaterialLibrary?: () => void;
  /** Shared fields the current multi-selection disagrees on. */
  mixedKeys?: ReadonlySet<SharedFieldKey>;
}

export const StudioObjectProperties: React.FC<StudioObjectPropertiesProps> = ({
  object,
  onUpdate,
  filter = '',
  onOpenMaterialLibrary,
  mixedKeys
}) => {
  const [sizeAnchor, setSizeAnchor] = useState<SizeAnchorMode>('pos');
  const mixedCopy = useStudioMixedCopy();
  const modelAnimation = useModelAnimationProperty(object, onUpdate);
  const groups = buildObjectPropertyGroups(object, onUpdate, {
    onOpenMaterialLibrary,
    sizeAnchor,
    onSizeAnchorChange: setSizeAnchor
  });
  if (modelAnimation) groups.push(modelAnimation);

  return (
    <PropertyGroupsView
      groups={groups}
      filter={filter}
      mixedKeys={mixedKeys}
      mixedLabel={mixedCopy.label}
      mixedTitle={mixedCopy.title}
    />
  );
};
