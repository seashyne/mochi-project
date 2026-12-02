// Persistent Mochi Studio workspace & editor preferences store.
// Controls camera navigation, grid/snap defaults, viewport rendering options,
// auto-save recovery interval, startup workspace preset, and Hub view/sort state.

import { create } from 'zustand';
import type { WorkspacePresetId } from '@/components/studio/layout/layoutPresets';

export type HubViewMode = 'grid' | 'list';
export type HubSortKey = 'updated' | 'name' | 'parts' | 'size';
export type AutosaveIntervalSec = 15 | 30 | 60 | 120;

export interface StudioPreferences {
  orbitSensitivity: number;
  flySpeed: number;
  cameraFov: number;
  invertOrbitY: boolean;
  showGrid: boolean;
  shadowsEnabled: boolean;
  showViewportHud: boolean;
  defaultGridSnap: number;
  defaultRotationSnap: number;
  defaultScaleSnap: number;
  autosaveEnabled: boolean;
  autosaveIntervalSec: AutosaveIntervalSec;
  defaultStartupWorkspace: WorkspacePresetId;
  hubViewMode: HubViewMode;
  hubSortBy: HubSortKey;
}

export const STORAGE_KEY_STUDIO_PREFERENCES = 'mochi_studio_preferences_v1';

export const DEFAULT_STUDIO_PREFERENCES: StudioPreferences = {
  orbitSensitivity: 1.0,
  flySpeed: 12,
  cameraFov: 50,
  invertOrbitY: false,
  showGrid: false,
  shadowsEnabled: true,
  showViewportHud: true,
  defaultGridSnap: 1,
  defaultRotationSnap: 15,
  defaultScaleSnap: 0.25,
  autosaveEnabled: true,
  autosaveIntervalSec: 30,
  defaultStartupWorkspace: 'balanced',
  hubViewMode: 'grid',
  hubSortBy: 'updated'
};

export const GRID_SNAP_CHOICES = [0.25, 0.5, 1, 2, 4] as const;
export const ROTATION_SNAP_CHOICES = [5, 15, 30, 45, 90] as const;
export const SCALE_SNAP_CHOICES = [0.1, 0.25, 0.5, 1] as const;
export const AUTOSAVE_INTERVAL_CHOICES: { sec: AutosaveIntervalSec; label: string }[] = [
  { sec: 15, label: '15s' },
  { sec: 30, label: '30s' },
  { sec: 60, label: '1m' },
  { sec: 120, label: '2m' }
];

const VALID_WORKSPACES = new Set<WorkspacePresetId>([
  'balanced', 'wide_viewport', 'map_builder', 'scripting', 'left_handed', 'zen_viewport'
]);
const VALID_AUTOSAVE = new Set<AutosaveIntervalSec>([15, 30, 60, 120]);
const VALID_SORT = new Set<HubSortKey>(['updated', 'name', 'parts', 'size']);

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeStudioPreferences(
  raw?: Partial<StudioPreferences> | null
): StudioPreferences {
  const input = raw ?? {};
  return {
    orbitSensitivity: Number(clamp(input.orbitSensitivity ?? 1, 0.4, 2.0, 1.0).toFixed(2)),
    flySpeed: Math.round(clamp(input.flySpeed ?? 12, 4, 36, 12)),
    cameraFov: Math.round(clamp(input.cameraFov ?? 50, 45, 90, 50)),
    invertOrbitY: Boolean(input.invertOrbitY ?? DEFAULT_STUDIO_PREFERENCES.invertOrbitY),
    showGrid: input.showGrid ?? DEFAULT_STUDIO_PREFERENCES.showGrid,
    shadowsEnabled: input.shadowsEnabled ?? DEFAULT_STUDIO_PREFERENCES.shadowsEnabled,
    showViewportHud: input.showViewportHud ?? DEFAULT_STUDIO_PREFERENCES.showViewportHud,
    defaultGridSnap: Number(clamp(input.defaultGridSnap ?? 1, 0.1, 16, 1).toFixed(2)),
    defaultRotationSnap: Math.round(clamp(input.defaultRotationSnap ?? 15, 1, 90, 15)),
    defaultScaleSnap: Number(clamp(input.defaultScaleSnap ?? 0.25, 0.05, 4, 0.25).toFixed(2)),
    autosaveEnabled: input.autosaveEnabled ?? DEFAULT_STUDIO_PREFERENCES.autosaveEnabled,
    autosaveIntervalSec:
      input.autosaveIntervalSec && VALID_AUTOSAVE.has(input.autosaveIntervalSec)
        ? input.autosaveIntervalSec
        : DEFAULT_STUDIO_PREFERENCES.autosaveIntervalSec,
    defaultStartupWorkspace:
      input.defaultStartupWorkspace && VALID_WORKSPACES.has(input.defaultStartupWorkspace)
        ? input.defaultStartupWorkspace
        : DEFAULT_STUDIO_PREFERENCES.defaultStartupWorkspace,
    hubViewMode: input.hubViewMode === 'list' ? 'list' : 'grid',
    hubSortBy:
      input.hubSortBy && VALID_SORT.has(input.hubSortBy)
        ? input.hubSortBy
        : DEFAULT_STUDIO_PREFERENCES.hubSortBy
  };
}

function loadPreferences(): StudioPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_STUDIO_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STUDIO_PREFERENCES);
    return raw
      ? sanitizeStudioPreferences(JSON.parse(raw) as Partial<StudioPreferences>)
      : { ...DEFAULT_STUDIO_PREFERENCES };
  } catch {
    return { ...DEFAULT_STUDIO_PREFERENCES };
  }
}

function savePreferences(prefs: StudioPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY_STUDIO_PREFERENCES, JSON.stringify(prefs));
  } catch {
    // Ignore private-mode storage quota errors.
  }
}

function pick(state: StudioPreferencesStore): StudioPreferences {
  return {
    orbitSensitivity: state.orbitSensitivity,
    flySpeed: state.flySpeed,
    cameraFov: state.cameraFov,
    invertOrbitY: state.invertOrbitY,
    showGrid: state.showGrid,
    shadowsEnabled: state.shadowsEnabled,
    showViewportHud: state.showViewportHud,
    defaultGridSnap: state.defaultGridSnap,
    defaultRotationSnap: state.defaultRotationSnap,
    defaultScaleSnap: state.defaultScaleSnap,
    autosaveEnabled: state.autosaveEnabled,
    autosaveIntervalSec: state.autosaveIntervalSec,
    defaultStartupWorkspace: state.defaultStartupWorkspace,
    hubViewMode: state.hubViewMode,
    hubSortBy: state.hubSortBy
  };
}

interface StudioPreferencesStore extends StudioPreferences {
  updatePreferences: (patch: Partial<StudioPreferences>) => void;
  resetPreferences: () => void;
}

export const useStudioPreferences = create<StudioPreferencesStore>((set, get) => ({
  ...loadPreferences(),
  updatePreferences: (patch) => {
    const next = sanitizeStudioPreferences({ ...pick(get()), ...patch });
    savePreferences(next);
    set(next);
  },
  resetPreferences: () => {
    const fresh = { ...DEFAULT_STUDIO_PREFERENCES };
    savePreferences(fresh);
    set(fresh);
  }
}));
