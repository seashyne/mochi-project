// Shared duotone/isometric icon mapping for scene objects so the Explorer,
// Ribbon, and Object Palette render identical, recognizable 3D glyphs per type.

import React from 'react';
import type { StudioObjectType } from '@/engine/studio/types';
import {
  IconAgent,
  IconBillboardGui,
  IconBindableEvent,
  IconBlock,
  IconCoin,
  IconConstraint,
  IconCornerWedge,
  IconCylinder,
  IconFolder,
  IconHazard,
  IconHighlight,
  IconJumpPad,
  IconLight3D,
  IconLocalScript,
  IconModel,
  IconModuleScript,
  IconParticle,
  IconPlatform,
  IconProximityPrompt,
  IconRemoteEvent,
  IconRemoteFunction,
  IconScriptServer,
  IconSeat,
  IconSound3D,
  IconSpawn,
  IconSphere,
  IconSurfaceGui,
  IconTerrain,
  IconTool,
  IconTruss,
  IconVehicleSeat,
  IconWedge
} from '@/design-system/studio/icons';

export function objectTypeIcon(type: StudioObjectType, className = 'w-4 h-4'): React.ReactNode {
  switch (type) {
    case 'block':
      return <IconBlock className={className} />;
    case 'sphere':
      return <IconSphere className={className} />;
    case 'cylinder':
      return <IconCylinder className={className} />;
    case 'ramp':
      return <IconWedge className={className} />;
    case 'corner_wedge':
      return <IconCornerWedge className={className} />;
    case 'truss':
      return <IconTruss className={className} />;
    case 'platform':
      return <IconPlatform className={className} />;
    case 'coin':
      return <IconCoin className={className} />;
    case 'jump_pad':
      return <IconJumpPad className={className} />;
    case 'hazard':
      return <IconHazard className={className} />;
    case 'spawn':
      return <IconSpawn className={className} />;
    case 'agent':
      return <IconAgent className={className} />;
    case 'model':
      return <IconModel className={className} />;
    case 'folder':
      return <IconFolder className={className} />;
    case 'terrain':
      return <IconTerrain className={className} />;
    case 'constraint':
      return <IconConstraint className={className} />;
    case 'particle':
      return <IconParticle className={className} />;
    case 'sound':
      return <IconSound3D className={className} />;
    case 'light':
      return <IconLight3D className={className} />;
    case 'tool':
      return <IconTool className={className} />;
    case 'seat':
      return <IconSeat className={className} />;
    case 'vehicle_seat':
      return <IconVehicleSeat className={className} />;
    case 'script':
      return <IconScriptServer className={className} />;
    case 'local_script':
      return <IconLocalScript className={className} />;
    case 'module_script':
      return <IconModuleScript className={className} />;
    case 'remote_event':
      return <IconRemoteEvent className={className} />;
    case 'remote_function':
      return <IconRemoteFunction className={className} />;
    case 'bindable_event':
      return <IconBindableEvent className={className} />;
    case 'proximity_prompt':
      return <IconProximityPrompt className={className} />;
    case 'billboard_gui':
      return <IconBillboardGui className={className} />;
    case 'surface_gui':
      return <IconSurfaceGui className={className} />;
    case 'highlight':
      return <IconHighlight className={className} />;
    default:
      return <IconBlock className={className} />;
  }
}
