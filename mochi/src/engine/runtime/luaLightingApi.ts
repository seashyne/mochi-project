// Live Lua `Lighting` service API.
// Reads and mutates EnvironmentState, SceneEnvironment, and PostProcessingPipeline
// so scripts can drive day/night cycles, ambient mood, fog, selective bloom, and color grading.

import {
  clampNumber,
  EnvironmentState,
  STARTER_ENVIRONMENT
} from '../environment/environmentTypes';
import type { SceneEnvironment } from '../environment/SceneEnvironment';
import {
  clockTimeFromEnvironment,
  environmentPatchForClockTime
} from '../environment/timeOfDay';
import {
  DEFAULT_POST_PROCESSING_CONFIG,
  normalizePostProcessingConfig,
  type PostProcessingConfig,
  type PostProcessingPipeline
} from '../rendering/PostProcessingPipeline';
import { defineAlias, lastFunction } from './luaProxyUtils';
import { parseColor } from './types';

export interface LightingApiOptions {
  environment?: SceneEnvironment | null;
  state?: EnvironmentState;
  pipeline?: PostProcessingPipeline | null;
  onStateChange?: (state: EnvironmentState) => void;
}

export function createLightingApi(
  environmentOrOptions?: SceneEnvironment | LightingApiOptions | null,
  initialState?: EnvironmentState,
  pipelineArg?: PostProcessingPipeline | null
): Record<string, unknown> {
  const isOptions =
    environmentOrOptions !== null &&
    typeof environmentOrOptions === 'object' &&
    !('applyLighting' in environmentOrOptions);

  const environment: SceneEnvironment | null = isOptions
    ? ((environmentOrOptions as LightingApiOptions).environment ?? null)
    : ((environmentOrOptions as SceneEnvironment | null) ?? null);

  let state: EnvironmentState = {
    ...(isOptions
      ? ((environmentOrOptions as LightingApiOptions).state ?? environment?.getState() ?? STARTER_ENVIRONMENT)
      : (initialState ?? environment?.getState() ?? STARTER_ENVIRONMENT))
  };

  const pipeline: PostProcessingPipeline | null = isOptions
    ? ((environmentOrOptions as LightingApiOptions).pipeline ?? null)
    : (pipelineArg ?? null);

  const onStateChange = isOptions
    ? (environmentOrOptions as LightingApiOptions).onStateChange
    : undefined;

  let postConfig: PostProcessingConfig = normalizePostProcessingConfig({
    ...(pipeline ? pipeline.getConfig() : DEFAULT_POST_PROCESSING_CONFIG),
    ...(state.bloomEnabled !== undefined ? { bloomEnabled: state.bloomEnabled } : {}),
    ...(state.bloomIntensity !== undefined ? { bloomIntensity: state.bloomIntensity } : {}),
    ...(state.bloomThreshold !== undefined ? { bloomThreshold: state.bloomThreshold } : {}),
    ...(state.saturation !== undefined ? { saturation: state.saturation } : {}),
    ...(state.contrast !== undefined ? { contrast: state.contrast } : {}),
    ...(state.tintColor !== undefined ? { tintColor: state.tintColor } : {})
  });
  pipeline?.setConfig(postConfig);

  const changedListeners = new Set<(prop: string) => void>();
  const propListeners = new Map<string, Set<() => void>>();

  const notify = (prop: string) => {
    for (const fn of [...changedListeners]) {
      try { fn(prop); } catch { /* ignore */ }
    }
    const set = propListeners.get(prop);
    if (set) {
      for (const fn of [...set]) {
        try { fn(); } catch { /* ignore */ }
      }
    }
  };

  const commitState = (patch: Partial<EnvironmentState>, prop: string) => {
    state = { ...state, ...patch };
    environment?.applyLighting(state);
    onStateChange?.(state);
    notify(prop);
  };

  const commitPost = (patch: Partial<PostProcessingConfig>, prop: string) => {
    postConfig = normalizePostProcessingConfig({ ...postConfig, ...patch });
    pipeline?.setConfig(postConfig);
    notify(prop);
  };

  const api: Record<string, unknown> = {
    Name: 'Lighting',
    ClassName: 'Lighting'
  };

  defineAlias(api, ['Ambient', 'ambientColor'], () => state.ambientColor, (val) => {
    commitState({ ambientColor: parseColor(val, state.ambientColor) }, 'Ambient');
  });

  defineAlias(api, ['OutdoorAmbient', 'outdoorAmbientColor'], () => state.outdoorAmbientColor, (val) => {
    commitState({ outdoorAmbientColor: parseColor(val, state.outdoorAmbientColor) }, 'OutdoorAmbient');
  });

  defineAlias(api, ['Brightness', 'brightness'], () => state.brightness, (val) => {
    commitState({ brightness: clampNumber(val, 0, 4, state.brightness) }, 'Brightness');
  });

  defineAlias(
    api,
    ['DiffuseScale', 'EnvironmentDiffuseScale', 'diffuseScale'],
    () => state.diffuseScale,
    (val) => {
      commitState({ diffuseScale: clampNumber(val, 0, 2, state.diffuseScale) }, 'EnvironmentDiffuseScale');
    }
  );

  defineAlias(
    api,
    ['SpecularScale', 'EnvironmentSpecularScale', 'specularScale'],
    () => state.specularScale,
    (val) => {
      commitState({ specularScale: clampNumber(val, 0, 2, state.specularScale) }, 'EnvironmentSpecularScale');
    }
  );

  defineAlias(api, ['ClockTime', 'clockTime'], () => clockTimeFromEnvironment(state), (val) => {
    const hours = clampNumber(val, 0, 24, clockTimeFromEnvironment(state));
    commitState(environmentPatchForClockTime(hours), 'ClockTime');
  });

  defineAlias(api, ['Exposure', 'ExposureCompensation', 'exposure'], () => state.exposure, (val) => {
    commitState({ exposure: clampNumber(val, 0.1, 4, state.exposure) }, 'ExposureCompensation');
  });

  defineAlias(api, ['AmbientIntensity', 'ambientIntensity'], () => state.ambientIntensity, (val) => {
    commitState({ ambientIntensity: clampNumber(val, 0, 3, state.ambientIntensity) }, 'AmbientIntensity');
  });

  defineAlias(api, ['FogEnabled', 'fogEnabled'], () => state.fogEnabled, (val) => {
    commitState({ fogEnabled: Boolean(val) }, 'FogEnabled');
  });

  defineAlias(api, ['FogColor', 'fogColor'], () => state.fogColor, (val) => {
    commitState({ fogColor: parseColor(val, state.fogColor) }, 'FogColor');
  });

  defineAlias(api, ['FogDensity', 'fogDensity'], () => state.fogDensity, (val) => {
    commitState({ fogDensity: clampNumber(val, 0, 0.2, state.fogDensity) }, 'FogDensity');
  });

  defineAlias(api, ['BloomEnabled', 'bloomEnabled'], () => postConfig.bloomEnabled, (val) => {
    commitPost({ bloomEnabled: Boolean(val) }, 'BloomEnabled');
  });

  defineAlias(api, ['BloomIntensity', 'bloomIntensity'], () => postConfig.bloomIntensity, (val) => {
    commitPost({ bloomIntensity: Number(val) }, 'BloomIntensity');
  });

  defineAlias(api, ['BloomThreshold', 'bloomThreshold'], () => postConfig.bloomThreshold, (val) => {
    commitPost({ bloomThreshold: Number(val) }, 'BloomThreshold');
  });

  defineAlias(api, ['Contrast', 'contrast'], () => postConfig.contrast, (val) => {
    commitPost({ contrast: Number(val) }, 'Contrast');
  });

  defineAlias(api, ['Saturation', 'saturation'], () => postConfig.saturation, (val) => {
    commitPost({ saturation: Number(val) }, 'Saturation');
  });

  defineAlias(api, ['TintColor', 'tintColor'], () => postConfig.tintColor, (val) => {
    commitPost({ tintColor: parseColor(val, postConfig.tintColor) }, 'TintColor');
  });

  defineAlias(api, ['CelestialEnabled', 'celestialEnabled'], () => state.celestialEnabled !== false, (val) => {
    commitState({ celestialEnabled: Boolean(val) }, 'CelestialEnabled');
  });

  defineAlias(api, ['CloudCover', 'cloudCover'], () => state.cloudCover ?? 0.45, (val) => {
    commitState({ cloudCover: clampNumber(val, 0, 1, state.cloudCover ?? 0.45) }, 'CloudCover');
  });

  defineAlias(api, ['CloudSpeed', 'cloudSpeed'], () => state.cloudSpeed ?? 1.0, (val) => {
    commitState({ cloudSpeed: clampNumber(val, 0, 4, state.cloudSpeed ?? 1.0) }, 'CloudSpeed');
  });

  defineAlias(api, ['MoonPhase', 'moonPhase'], () => state.moonPhase ?? 0.5, (val) => {
    commitState({ moonPhase: clampNumber(val, 0, 1, state.moonPhase ?? 0.5) }, 'MoonPhase');
  });

  defineAlias(api, ['SunSize', 'sunSize'], () => state.sunSize ?? 1.0, (val) => {
    commitState({ sunSize: clampNumber(val, 0.2, 3, state.sunSize ?? 1.0) }, 'SunSize');
  });

  defineAlias(api, ['MoonSize', 'moonSize'], () => state.moonSize ?? 1.0, (val) => {
    commitState({ moonSize: clampNumber(val, 0.2, 3, state.moonSize ?? 1.0) }, 'MoonSize');
  });

  defineAlias(api, ['SkyZenithColor', 'skyZenithColor'], () => state.skyZenithColor ?? '', (val) => {
    const next = val === null || val === undefined || val === '' ? undefined : parseColor(val, state.skyZenithColor ?? '#2b6fd4');
    commitState({ skyZenithColor: next }, 'SkyZenithColor');
  });

  defineAlias(api, ['SkyHorizonColor', 'skyHorizonColor'], () => state.skyHorizonColor ?? '', (val) => {
    const next = val === null || val === undefined || val === '' ? undefined : parseColor(val, state.skyHorizonColor ?? '#b9dcff');
    commitState({ skyHorizonColor: next }, 'SkyHorizonColor');
  });

  defineAlias(api, ['CloudColor', 'cloudColor'], () => state.cloudColor ?? '', (val) => {
    const next = val === null || val === undefined || val === '' ? undefined : parseColor(val, state.cloudColor ?? '#ffffff');
    commitState({ cloudColor: next }, 'CloudColor');
  });

  defineAlias(api, ['StarIntensity', 'starIntensity'], () => state.starIntensity ?? 1.0, (val) => {
    commitState({ starIntensity: clampNumber(val, 0, 2, state.starIntensity ?? 1.0) }, 'StarIntensity');
  });

  api.Changed = {
    Connect: (...args: unknown[]) => {
      const fn = lastFunction(args) as ((prop: string) => void) | undefined;
      if (!fn) return { Disconnect: () => undefined };
      changedListeners.add(fn);
      return { Disconnect: () => changedListeners.delete(fn) };
    }
  };

  api.GetPropertyChangedSignal = (...raw: unknown[]) => {
    const args = raw[0] === api ? raw.slice(1) : raw;
    const key = String(args[0] ?? '');
    return {
      Connect: (...cArgs: unknown[]) => {
        const fn = lastFunction(cArgs) as (() => void) | undefined;
        if (!fn) return { Disconnect: () => undefined };
        let set = propListeners.get(key);
        if (!set) {
          set = new Set();
          propListeners.set(key, set);
        }
        set.add(fn);
        return { Disconnect: () => set?.delete(fn) };
      }
    };
  };

  api.getState = () => ({ ...state });
  api.getPostProcessingConfig = () => ({ ...postConfig });

  return api;
}
