// Inspector property groups for M23 3D World UI & VFX Studio objects
// (ProximityPrompt, BillboardGui, SurfaceGui, Highlight).

import {
  normalizeBillboardGui,
  normalizeHighlight,
  normalizeProximityPrompt,
  normalizeSurfaceGui,
  type HighlightDepthMode,
  type SurfaceFace
} from '@/engine/studio/advancedTypes';
import type { StudioObject } from '@/engine/studio/types';
import type { PropertyGroupDef } from './propertyControls';

const FACE_OPTIONS: { value: SurfaceFace; label: string }[] = [
  { value: 'Front', label: 'Front' },
  { value: 'Back', label: 'Back' },
  { value: 'Left', label: 'Left' },
  { value: 'Right', label: 'Right' },
  { value: 'Top', label: 'Top' },
  { value: 'Bottom', label: 'Bottom' }
];

const DEPTH_OPTIONS: { value: HighlightDepthMode; label: string }[] = [
  { value: 'AlwaysOnTop', label: 'AlwaysOnTop' },
  { value: 'Occluded', label: 'Occluded' }
];

export function buildWorldUiPropertyGroups(
  object: StudioObject,
  set: (updates: Partial<StudioObject>) => void
): PropertyGroupDef[] {
  if (object.type === 'proximity_prompt') {
    const def = normalizeProximityPrompt(object.proximityPrompt);
    const patch = (u: Partial<typeof def>) => set({ proximityPrompt: { ...def, ...u } });
    return [{
      title: 'ProximityPrompt',
      rows: [
        { key: 'pp_enabled', label: 'Enabled', control: { type: 'toggle', value: def.enabled, onChange: (enabled) => patch({ enabled }) } },
        { key: 'pp_action', label: 'ActionText', control: { type: 'text', value: def.actionText, onChange: (actionText) => patch({ actionText }) } },
        { key: 'pp_object', label: 'ObjectText', control: { type: 'text', value: def.objectText, onChange: (objectText) => patch({ objectText }) } },
        { key: 'pp_dist', label: 'MaxDistance', control: { type: 'slider', value: def.maxDistance, min: 1, max: 50, step: 0.5, onChange: (maxDistance) => patch({ maxDistance }) } },
        { key: 'pp_hold', label: 'HoldDuration', control: { type: 'slider', value: def.holdDuration, min: 0, max: 5, step: 0.1, onChange: (holdDuration) => patch({ holdDuration }) } },
        { key: 'pp_key', label: 'KeyCode', control: { type: 'text', value: def.keyboardKeyCode, onChange: (keyboardKeyCode) => patch({ keyboardKeyCode }) } },
        { key: 'pp_los', label: 'LineOfSight', control: { type: 'toggle', value: def.requiresLineOfSight, onChange: (requiresLineOfSight) => patch({ requiresLineOfSight }) } }
      ]
    }];
  }

  if (object.type === 'billboard_gui') {
    const def = normalizeBillboardGui(object.billboardGui);
    const patch = (u: Partial<typeof def>) => set({ billboardGui: { ...def, ...u } });
    return [{
      title: 'BillboardGui',
      rows: [
        { key: 'bb_enabled', label: 'Enabled', control: { type: 'toggle', value: def.enabled, onChange: (enabled) => patch({ enabled }) } },
        { key: 'bb_text', label: 'Text', control: { type: 'text', value: def.text ?? '', onChange: (text) => patch({ text }) } },
        { key: 'bb_dist', label: 'MaxDistance', control: { type: 'slider', value: def.maxDistance, min: 5, max: 300, step: 5, onChange: (maxDistance) => patch({ maxDistance }) } },
        { key: 'bb_top', label: 'AlwaysOnTop', control: { type: 'toggle', value: def.alwaysOnTop, onChange: (alwaysOnTop) => patch({ alwaysOnTop }) } },
        {
          key: 'bb_offset',
          label: 'StudsOffset',
          control: {
            type: 'vector3',
            value: { x: def.studsOffset[0], y: def.studsOffset[1], z: def.studsOffset[2] },
            step: 0.25,
            onChange: (v) => patch({ studsOffset: [v.x, v.y, v.z] })
          }
        }
      ]
    }];
  }

  if (object.type === 'surface_gui') {
    const def = normalizeSurfaceGui(object.surfaceGui);
    const patch = (u: Partial<typeof def>) => set({ surfaceGui: { ...def, ...u } });
    return [{
      title: 'SurfaceGui',
      rows: [
        { key: 'sg_enabled', label: 'Enabled', control: { type: 'toggle', value: def.enabled, onChange: (enabled) => patch({ enabled }) } },
        { key: 'sg_face', label: 'Face', control: { type: 'select', value: def.face, options: FACE_OPTIONS, onChange: (face) => patch({ face: face as SurfaceFace }) } },
        { key: 'sg_text', label: 'Text', control: { type: 'text', value: def.text ?? '', onChange: (text) => patch({ text }) } },
        { key: 'sg_pps', label: 'PixelsPerStud', control: { type: 'slider', value: def.pixelsPerStud, min: 10, max: 200, step: 5, onChange: (pixelsPerStud) => patch({ pixelsPerStud }) } },
        { key: 'sg_bg', label: 'Background', control: { type: 'color', value: def.backgroundColor ?? '#1e293b', onChange: (backgroundColor) => patch({ backgroundColor }) } },
        { key: 'sg_fg', label: 'TextColor', control: { type: 'color', value: def.textColor ?? '#ffffff', onChange: (textColor) => patch({ textColor }) } }
      ]
    }];
  }

  if (object.type === 'highlight') {
    const def = normalizeHighlight(object.highlight);
    const patch = (u: Partial<typeof def>) => set({ highlight: { ...def, ...u } });
    return [{
      title: 'Highlight',
      rows: [
        { key: 'hl_enabled', label: 'Enabled', control: { type: 'toggle', value: def.enabled, onChange: (enabled) => patch({ enabled }) } },
        { key: 'hl_fill', label: 'FillColor', control: { type: 'color', value: def.fillColor, onChange: (fillColor) => patch({ fillColor }) } },
        { key: 'hl_out', label: 'OutlineColor', control: { type: 'color', value: def.outlineColor, onChange: (outlineColor) => patch({ outlineColor }) } },
        { key: 'hl_ft', label: 'FillTransp.', control: { type: 'slider', value: def.fillTransparency, min: 0, max: 1, step: 0.05, onChange: (fillTransparency) => patch({ fillTransparency }) } },
        { key: 'hl_ot', label: 'OutlineTransp.', control: { type: 'slider', value: def.outlineTransparency, min: 0, max: 1, step: 0.05, onChange: (outlineTransparency) => patch({ outlineTransparency }) } },
        { key: 'hl_depth', label: 'DepthMode', control: { type: 'select', value: def.depthMode, options: DEPTH_OPTIONS, onChange: (depthMode) => patch({ depthMode: depthMode as HighlightDepthMode }) } }
      ]
    }];
  }

  if (object.type === 'tool') {
    const grip = object.gripOffset ?? { x: 0, y: -0.75, z: 0.35 };
    return [{
      title: 'Tool',
      rows: [
        { key: 'tool_tip', label: 'ToolTip', control: { type: 'text', value: object.toolTip ?? '', onChange: (toolTip) => set({ toolTip }) } },
        { key: 'tool_drop', label: 'CanBeDropped', control: { type: 'toggle', value: object.canBeDropped !== false, onChange: (canBeDropped) => set({ canBeDropped }) } },
        { key: 'tool_handle', label: 'RequiresHandle', control: { type: 'toggle', value: object.requiresHandle !== false, onChange: (requiresHandle) => set({ requiresHandle }) } },
        {
          key: 'tool_grip',
          label: 'GripPos',
          control: {
            type: 'vector3',
            value: { x: grip.x, y: grip.y, z: grip.z },
            step: 0.05,
            onChange: (v) => set({ gripOffset: v })
          }
        }
      ]
    }];
  }

  if (object.type === 'seat' || object.type === 'vehicle_seat') {
    const rows: PropertyGroupDef['rows'] = [
      { key: 'seat_disabled', label: 'Disabled', control: { type: 'toggle', value: object.seatDisabled === true, onChange: (v) => set({ seatDisabled: v }) } }
    ];
    if (object.type === 'vehicle_seat') {
      rows.push(
        { key: 'v_speed', label: 'MaxSpeed', control: { type: 'slider', value: object.maxSpeed ?? 28, min: 1, max: 120, step: 1, onChange: (maxSpeed) => set({ maxSpeed }) } },
        { key: 'v_torque', label: 'Torque', control: { type: 'slider', value: object.torque ?? 18, min: 1, max: 80, step: 1, onChange: (torque) => set({ torque }) } },
        { key: 'v_turn', label: 'TurnSpeed', control: { type: 'slider', value: object.turnSpeed ?? 2.4, min: 0.2, max: 10, step: 0.1, onChange: (turnSpeed) => set({ turnSpeed }) } }
      );
    }
    return [{ title: object.type === 'vehicle_seat' ? 'VehicleSeat' : 'Seat', rows }];
  }

  return [];
}
