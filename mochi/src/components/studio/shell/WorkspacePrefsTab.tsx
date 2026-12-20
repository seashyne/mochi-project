// Configurable Studio Editor & Controls Preferences tab inside the Workspace
// & Settings dialog. Every control is live-wired to the 3D viewport, camera rig,
// snapping defaults, startup workspace preset, and crash-recovery autosave timer.

import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  AUTOSAVE_INTERVAL_CHOICES,
  GRID_SNAP_CHOICES,
  ROTATION_SNAP_CHOICES,
  SCALE_SNAP_CHOICES,
  useStudioPreferences
} from '@/store/useStudioPreferences';
import { WORKSPACE_PRESETS, type WorkspacePresetId } from '../layout/layoutPresets';

const sliderVars = (value: number, min: number, max: number): React.CSSProperties =>
  ({ '--control-value': value, '--attr-min': min, '--attr-max': max }) as React.CSSProperties;

const pill = (active: boolean) =>
  `flex-1 py-1.5 px-2 rounded-[var(--studio-radius-control)] border text-xs font-medium text-center transition-studio-transform duration-fast ease-studio-out tabular-nums ${
    active
      ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-semibold'
      : 'border-studio-border/70 bg-studio-bg text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
  }`;

const SwitchRow: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-1.5">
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

export const WorkspacePrefsTab: React.FC = () => {
  const prefs = useStudioPreferences();
  const update = prefs.updatePreferences;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-studio-text">Editor, Camera &amp; Auto-Save</h3>
          <p className="text-[11px] text-studio-muted">
            Changes apply live to the 3D viewport and save automatically
          </p>
        </div>
        <button
          type="button"
          onClick={prefs.resetPreferences}
          className="inline-flex items-center gap-1.5 studio-control border border-studio-border bg-studio-card text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">Camera &amp; Navigation</div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] text-studio-muted">
              <span>Orbit Sensitivity</span>
              <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
                {prefs.orbitSensitivity.toFixed(1)}x
              </span>
            </span>
            <input
              type="range" min="0.4" max="2.0" step="0.1" value={prefs.orbitSensitivity}
              style={sliderVars(prefs.orbitSensitivity, 0.4, 2.0)}
              onChange={(e) => update({ orbitSensitivity: Number(e.target.value) })}
              className="studio-slider"
            />
          </label>

          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] text-studio-muted">
              <span>Fly Speed</span>
              <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
                {prefs.flySpeed} m/s
              </span>
            </span>
            <input
              type="range" min="4" max="36" step="2" value={prefs.flySpeed}
              style={sliderVars(prefs.flySpeed, 4, 36)}
              onChange={(e) => update({ flySpeed: Number(e.target.value) })}
              className="studio-slider"
            />
          </label>

          <label className="block space-y-1">
            <span className="flex items-center justify-between text-[11px] text-studio-muted">
              <span>Camera FOV</span>
              <span className="px-1.5 py-[1px] rounded bg-studio-bg text-studio-text font-semibold tabular-nums">
                {prefs.cameraFov}&deg;
              </span>
            </span>
            <input
              type="range" min="45" max="90" step="1" value={prefs.cameraFov}
              style={sliderVars(prefs.cameraFov, 45, 90)}
              onChange={(e) => update({ cameraFov: Number(e.target.value) })}
              className="studio-slider"
            />
          </label>
        </div>

        <SwitchRow
          label="Invert Orbit Vertical (Y)"
          hint="Flip vertical mouse pitch when orbiting with right-drag"
          checked={prefs.invertOrbitY}
          onChange={(invertOrbitY) => update({ invertOrbitY })}
        />
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">Viewport &amp; Snapping Defaults</div>

        <div className="divide-y divide-studio-border/40">
          <SwitchRow
            label="Show Ground Grid"
            hint="Render the 64x64 reference grid on the ground plane"
            checked={prefs.showGrid}
            onChange={(showGrid) => update({ showGrid })}
          />
          <SwitchRow
            label="Realtime Viewport Shadows"
            hint="Disable on low-power GPUs to boost frame rate while building"
            checked={prefs.shadowsEnabled}
            onChange={(shadowsEnabled) => update({ shadowsEnabled })}
          />
          <SwitchRow
            label="Floating Viewport HUD"
            hint="Show the top gizmo & camera preset bar over the 3D scene"
            checked={prefs.showViewportHud}
            onChange={(showViewportHud) => update({ showViewportHud })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-studio-border/40">
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-studio-muted">Grid Step (m)</div>
            <div className="flex items-center gap-1">
              {GRID_SNAP_CHOICES.map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-pressed={prefs.defaultGridSnap === step}
                  onClick={() => update({ defaultGridSnap: step })}
                  className={pill(prefs.defaultGridSnap === step)}
                >
                  {step}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-studio-muted">Rotate Step (&deg;)</div>
            <div className="flex items-center gap-1">
              {ROTATION_SNAP_CHOICES.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  aria-pressed={prefs.defaultRotationSnap === deg}
                  onClick={() => update({ defaultRotationSnap: deg })}
                  className={pill(prefs.defaultRotationSnap === deg)}
                >
                  {deg}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-studio-muted">Scale Step</div>
            <div className="flex items-center gap-1">
              {SCALE_SNAP_CHOICES.map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-pressed={prefs.defaultScaleSnap === step}
                  onClick={() => update({ defaultScaleSnap: step })}
                  className={pill(prefs.defaultScaleSnap === step)}
                >
                  {step}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">Project Recovery &amp; Startup</div>
        <SwitchRow
          label="Auto-Save Crash Recovery"
          hint="Periodically save unsaved changes to local storage"
          checked={prefs.autosaveEnabled}
          onChange={(autosaveEnabled) => update({ autosaveEnabled })}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-studio-muted">Auto-Save Interval</div>
            <div className="flex items-center gap-1.5">
              {AUTOSAVE_INTERVAL_CHOICES.map((item) => (
                <button
                  key={item.sec}
                  type="button"
                  disabled={!prefs.autosaveEnabled}
                  aria-pressed={prefs.autosaveIntervalSec === item.sec}
                  onClick={() => update({ autosaveIntervalSec: item.sec })}
                  className={`${pill(prefs.autosaveIntervalSec === item.sec)} disabled:opacity-40`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-[11px] font-medium text-studio-muted">Default Startup Workspace</span>
            <select
              value={prefs.defaultStartupWorkspace}
              onChange={(e) => update({ defaultStartupWorkspace: e.target.value as WorkspacePresetId })}
              className="w-full studio-control bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent"
            >
              {WORKSPACE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>
      </section>
    </div>
  );
};
