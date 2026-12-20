// Tool Grip Editor (`tool`) and 6-part Character Dummy Rig Editor (`agent`).

import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { StudioObject, StudioVec3 } from '../../engine/studio/types';
import {
  CHARACTER_RIG_POSE_PRESETS,
  DEFAULT_CHARACTER_RIG,
  normalizeCharacterRig,
  TOOL_GRIP_PRESETS,
  type CharacterRigDef,
  type CharacterRigPoseId
} from '../../engine/studio/rigTypes';
import type { HumanoidPart, UserAvatarColors } from '../../engine/avatar/avatarBuilder';

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';
const inputClass =
  'w-full px-2 py-1 text-[11px] rounded-lg bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent';

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

export interface ToolInspectorProps {
  obj: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
}

export const StudioToolInspector: React.FC<ToolInspectorProps> = ({ obj, onUpdate }) => {
  const offset = obj.gripOffset ?? { x: 0, y: -0.75, z: 0.35 };
  const rot = obj.gripRotation ?? { x: 0, y: 0, z: 0 };

  const setOffset = (axis: keyof StudioVec3, value: number) =>
    onUpdate(obj.id, { gripOffset: { ...offset, [axis]: value } });
  const setRotDeg = (axis: keyof StudioVec3, deg: number) =>
    onUpdate(obj.id, { gripRotation: { ...rot, [axis]: Number((deg * RAD).toFixed(4)) } });

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <span className={labelClass}>Grip Presets</span>
        <div className="grid grid-cols-3 gap-1">
          {TOOL_GRIP_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onUpdate(obj.id, {
                  gripOffset: { ...preset.gripOffset },
                  gripRotation: { ...preset.gripRotation }
                })
              }
              className="px-2 py-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className={labelClass}>Grip Offset (X / Y / Z)</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['x', 'y', 'z'] as const).map((axis) => (
            <label key={axis} className="space-y-0.5 block">
              <span className="text-[9px] font-mono text-studio-muted uppercase">{axis}</span>
              <input
                type="number"
                step={0.05}
                min={-3}
                max={3}
                value={Number(offset[axis].toFixed(2))}
                onChange={(e) => setOffset(axis, Number(e.target.value) || 0)}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className={labelClass}>Grip Rotation (deg)</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['x', 'y', 'z'] as const).map((axis) => (
            <label key={axis} className="space-y-0.5 block">
              <span className="text-[9px] font-mono text-studio-muted uppercase">{axis}</span>
              <input
                type="number"
                step={5}
                min={-180}
                max={180}
                value={Math.round(rot[axis] * DEG)}
                onChange={(e) => setRotDeg(axis, Number(e.target.value) || 0)}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      </div>

      <label className="space-y-1 block">
        <span className={labelClass}>Tooltip Text</span>
        <input
          type="text"
          value={obj.toolTip ?? ''}
          placeholder="Press 1-9 to equip, F to use"
          onChange={(e) => onUpdate(obj.id, { toolTip: e.target.value })}
          className={inputClass}
        />
      </label>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-[10px] font-mono text-studio-text cursor-pointer">
          <span>Can Drop</span>
          <input
            type="checkbox"
            checked={obj.canBeDropped !== false}
            onChange={(e) => onUpdate(obj.id, { canBeDropped: e.target.checked })}
            className="accent-studio-accent"
          />
        </label>
        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-studio-bg border border-studio-border text-[10px] font-mono text-studio-text cursor-pointer">
          <span>Needs Handle</span>
          <input
            type="checkbox"
            checked={obj.requiresHandle !== false}
            onChange={(e) => onUpdate(obj.id, { requiresHandle: e.target.checked })}
            className="accent-studio-accent"
          />
        </label>
      </div>
    </div>
  );
};

const COLOR_SLOTS: { key: keyof UserAvatarColors; label: string }[] = [
  { key: 'headColor', label: 'Head' },
  { key: 'torsoColor', label: 'Torso' },
  { key: 'leftArmColor', label: 'L-Arm' },
  { key: 'rightArmColor', label: 'R-Arm' },
  { key: 'leftLegColor', label: 'L-Leg' },
  { key: 'rightLegColor', label: 'R-Leg' }
];

const POSE_IDS: CharacterRigPoseId[] = ['idle', 'wave', 'guard', 'run', 'sit', 'victory'];

export const StudioCharacterRigInspector: React.FC<ToolInspectorProps> = ({ obj, onUpdate }) => {
  const rig = normalizeCharacterRig(obj.rig);
  const patchRig = (next: Partial<CharacterRigDef>) =>
    onUpdate(obj.id, { rig: { ...rig, ...next } });

  const setLimbAxis = (part: HumanoidPart, axis: keyof StudioVec3, value: number) => {
    const prev = rig.limbRotations?.[part] ?? { x: 0, y: 0, z: 0 };
    patchRig({
      limbRotations: {
        ...rig.limbRotations,
        [part]: { ...prev, [axis]: value }
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Pose Presets</span>
          <button
            type="button"
            onClick={() => onUpdate(obj.id, { rig: { ...DEFAULT_CHARACTER_RIG } })}
            className="flex items-center gap-1 text-[9px] font-mono text-studio-muted hover:text-studio-text"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Reset</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {POSE_IDS.map((poseId) => (
            <button
              key={poseId}
              type="button"
              onClick={() => patchRig({ pose: poseId, limbRotations: {} })}
              className={`px-2 py-1 rounded-lg border text-[9px] font-mono transition-studio-transform duration-fast ease-studio-out ${
                rig.pose === poseId
                  ? 'bg-studio-accent/20 border-studio-accent text-studio-text font-bold'
                  : 'bg-studio-card border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              {CHARACTER_RIG_POSE_PRESETS[poseId].label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className={labelClass}>6-Part Rig Colors</span>
        <div className="grid grid-cols-3 gap-1.5">
          {COLOR_SLOTS.map((slot) => (
            <label key={slot.key} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-studio-bg border border-studio-border text-[9px] font-mono text-studio-muted">
              <span>{slot.label}</span>
              <input
                type="color"
                value={String(rig.colors[slot.key] ?? '#ffffff')}
                onChange={(e) => patchRig({ colors: { ...rig.colors, [slot.key]: e.target.value } })}
                className="w-5 h-4 rounded bg-transparent cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className={labelClass}>Proportions</span>
        {([
          ['headScale', 'Head Scale'],
          ['torsoScale', 'Torso Scale'],
          ['armLength', 'Arm Length'],
          ['legLength', 'Leg Length']
        ] as const).map(([key, label]) => (
          <label key={key} className="block space-y-0.5">
            <span className="flex justify-between text-[9px] font-mono text-studio-muted">
              <span>{label}</span>
              <span className="text-studio-text">{rig.proportions[key].toFixed(2)}x</span>
            </span>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={rig.proportions[key]}
              onChange={(e) => patchRig({ proportions: { ...rig.proportions, [key]: Number(e.target.value) } })}
              className="w-full accent-studio-accent"
            />
          </label>
        ))}
      </div>

      <div className="space-y-1.5 pt-1 border-t border-studio-border">
        <span className={labelClass}>Manual Limb Pose</span>
        {([
          ['rightArm', 'x', 'Right Arm Pitch'],
          ['leftArm', 'x', 'Left Arm Pitch'],
          ['head', 'y', 'Head Yaw']
        ] as const).map(([part, axis, label]) => {
          const val = rig.limbRotations?.[part]?.[axis] ?? CHARACTER_RIG_POSE_PRESETS[rig.pose]?.rotations[part]?.[axis] ?? 0;
          return (
            <label key={`${part}_${axis}`} className="block space-y-0.5">
              <span className="flex justify-between text-[9px] font-mono text-studio-muted">
                <span>{label}</span>
                <span className="text-studio-text">{Math.round(val * DEG)} deg</span>
              </span>
              <input
                type="range"
                min={-3}
                max={3}
                step={0.05}
                value={val}
                onChange={(e) => setLimbAxis(part, axis, Number(e.target.value))}
                className="w-full accent-studio-accent"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
};
