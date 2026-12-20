// World & Physics + Avatar & Camera tabs for ExperienceSettingsModal.
// Every parameter applies live to PhysicsWorld, CharacterPhysicsController,
// PlaytestPlayer avatar scale, and FollowCamera when Playtest or Player starts.

import React from 'react';
import {
  EXPERIENCE_PHYSICS_PRESETS,
  type ExperienceAvatarType,
  type ExperienceCameraMode,
  type ExperienceSettings
} from '@/engine/studio/experienceSettings';

const sliderVars = (value: number, min: number, max: number): React.CSSProperties =>
  ({ '--control-value': value, '--attr-min': min, '--attr-max': max }) as React.CSSProperties;

const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (next: number) => void;
}> = ({ label, value, min, max, step, unit, onChange }) => (
  <label className="block space-y-1">
    <span className="flex items-center justify-between text-[11px] text-studio-muted">
      <span>{label}</span>
      <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
        {value}{unit}
      </span>
    </span>
    <input
      type="range" min={min} max={max} step={step} value={value}
      style={sliderVars(value, min, max)}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider"
    />
  </label>
);

const ToggleRow: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <div className="min-w-0">
      <div className="text-xs font-medium text-studio-text">{label}</div>
      <div className="text-[11px] text-studio-muted">{hint}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full border transition-studio-transform duration-fast ease-studio-out relative shrink-0 ${
        checked ? 'bg-studio-accent/80 border-studio-accent' : 'bg-studio-bg border-studio-border'
      }`}
    >
      <span
        className={`absolute top-[2px] w-3.5 h-3.5 rounded-full bg-studio-text shadow-sm transition-studio-transform duration-fast ease-studio-out ${
          checked ? 'start-[18px]' : 'start-[2px]'
        }`}
      />
    </button>
  </div>
);

export const ExpWorldPhysicsTab: React.FC<{
  settings: ExperienceSettings;
  onChange: (patch: Partial<ExperienceSettings>) => void;
}> = ({ settings, onChange }) => (
  <div className="space-y-4">
    <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-studio-text">Physics Presets</span>
        <span className="text-[11px] text-studio-muted">Applies live in Playtest</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {EXPERIENCE_PHYSICS_PRESETS.map((preset) => {
          const active =
            Math.abs(settings.gravity - preset.patch.gravity) < 0.2 &&
            Math.abs(settings.walkSpeed - preset.patch.walkSpeed) < 0.2 &&
            Math.abs(settings.jumpPower - preset.patch.jumpPower) < 0.2;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`exp-physics-preset-${preset.id}`}
              aria-pressed={active}
              onClick={() => onChange(preset.patch)}
              className={`p-2.5 rounded-xl border text-start space-y-0.5 transition-studio-transform duration-fast ease-studio-out ${
                active
                  ? 'border-studio-accent bg-studio-accent/16 text-studio-text shadow-sm'
                  : 'border-studio-border/70 bg-studio-bg/80 text-studio-muted hover:text-studio-text hover:border-studio-accent/50'
              }`}
            >
              <div className="text-xs font-semibold text-studio-text truncate">{preset.label}</div>
              <div className="text-[10px] text-studio-muted line-clamp-2">{preset.subtitle}</div>
            </button>
          );
        })}
      </div>
    </section>

    <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
      <div className="text-xs font-semibold text-studio-text">Gravity &amp; Movement</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <SliderField label="Gravity" value={settings.gravity} min={4} max={40} step={0.5} unit=" m/s²" onChange={(gravity) => onChange({ gravity })} />
        <SliderField label="Walk Speed" value={settings.walkSpeed} min={3} max={24} step={0.5} unit=" m/s" onChange={(walkSpeed) => onChange({ walkSpeed })} />
        <SliderField label="Jump Power" value={settings.jumpPower} min={4} max={24} step={0.5} unit=" m/s" onChange={(jumpPower) => onChange({ jumpPower })} />
        <SliderField label="Sprint Multiplier" value={settings.sprintMultiplier} min={1.0} max={2.5} step={0.05} unit="x" onChange={(sprintMultiplier) => onChange({ sprintMultiplier })} />
        <SliderField label="Max Walkable Slope" value={settings.maxSlopeAngle} min={20} max={70} step={1} unit="°" onChange={(maxSlopeAngle) => onChange({ maxSlopeAngle })} />
        <SliderField label="Respawn Delay" value={settings.respawnTimeSec} min={0} max={10} step={1} unit="s" onChange={(respawnTimeSec) => onChange({ respawnTimeSec })} />
      </div>
      <div className="pt-2 border-t border-studio-border/40">
        <SliderField label="Fall Respawn Height (Y)" value={settings.fallRespawnY} min={-200} max={-5} step={5} unit="m" onChange={(fallRespawnY) => onChange({ fallRespawnY })} />
      </div>
    </section>
  </div>
);

export const ExpAvatarCameraTab: React.FC<{
  settings: ExperienceSettings;
  onChange: (patch: Partial<ExperienceSettings>) => void;
}> = ({ settings, onChange }) => {
  const avatarOpts: { id: ExperienceAvatarType; label: string; desc: string }[] = [
    { id: 'player_choice', label: 'Player Choice', desc: 'Use each player avatar' },
    { id: 'standard', label: 'Standard Rig', desc: 'Uniform articulated humanoid' },
    { id: 'stylized', label: 'Stylized Mochi', desc: 'Compact rounded proportions' }
  ];
  const cameraOpts: { id: ExperienceCameraMode; label: string; desc: string }[] = [
    { id: 'classic', label: 'Classic Third-Person', desc: 'Orbit & zoom freely' },
    { id: 'lock_first_person', label: 'Lock First-Person', desc: 'Locked close POV' },
    { id: 'orbital', label: 'Orbital Follow', desc: 'Smooth follow chase cam' }
  ];

  return (
    <div className="space-y-4">
      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">Avatar Rig &amp; Proportions</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {avatarOpts.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={settings.avatarType === opt.id}
              onClick={() => onChange({ avatarType: opt.id })}
              className={`p-2.5 rounded-xl border text-start space-y-0.5 transition-studio-transform duration-fast ease-studio-out ${
                settings.avatarType === opt.id
                  ? 'border-studio-accent bg-studio-accent/16 text-studio-text font-semibold'
                  : 'border-studio-border/70 bg-studio-bg/80 text-studio-muted hover:text-studio-text'
              }`}
            >
              <div className="text-xs text-studio-text">{opt.label}</div>
              <div className="text-[10px] font-normal text-studio-muted">{opt.desc}</div>
            </button>
          ))}
        </div>
        <SliderField label="Avatar Scale" value={settings.avatarScale} min={0.5} max={2.0} step={0.05} unit="x" onChange={(avatarScale) => onChange({ avatarScale })} />
        <ToggleRow label="Player-to-Player Collisions" hint="Prevent players from walking through each other" checked={settings.allowPlayerCollisions} onChange={(allowPlayerCollisions) => onChange({ allowPlayerCollisions })} />
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">Player Camera Rules</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {cameraOpts.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={settings.cameraMode === opt.id}
              onClick={() => onChange({ cameraMode: opt.id })}
              className={`p-2.5 rounded-xl border text-start space-y-0.5 transition-studio-transform duration-fast ease-studio-out ${
                settings.cameraMode === opt.id
                  ? 'border-studio-accent bg-studio-accent/16 text-studio-text font-semibold'
                  : 'border-studio-border/70 bg-studio-bg/80 text-studio-muted hover:text-studio-text'
              }`}
            >
              <div className="text-xs text-studio-text">{opt.label}</div>
              <div className="text-[10px] font-normal text-studio-muted">{opt.desc}</div>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SliderField label="Camera Min Zoom" value={settings.cameraMinZoom} min={0.5} max={10} step={0.5} unit="m" onChange={(cameraMinZoom) => onChange({ cameraMinZoom, cameraMaxZoom: Math.max(settings.cameraMaxZoom, cameraMinZoom + 2) })} />
          <SliderField label="Camera Max Zoom" value={settings.cameraMaxZoom} min={6} max={80} step={1} unit="m" onChange={(cameraMaxZoom) => onChange({ cameraMaxZoom })} />
        </div>
        <ToggleRow label="Allow Shift-Lock Camera" hint="Let players toggle over-the-shoulder lock mode with Shift" checked={settings.allowShiftLock} onChange={(allowShiftLock) => onChange({ allowShiftLock })} />
      </section>
    </div>
  );
};
