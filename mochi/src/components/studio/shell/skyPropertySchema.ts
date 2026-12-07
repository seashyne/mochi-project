// Declarative property schema for the Sky service: HDR Skybox selector,
// Celestial Sun/Moon/Clouds/Stars controls, and Custom Sky color overrides.

import type { EnvironmentState } from '@/engine/environment/environmentTypes';
import { getSkyboxPreset } from '@/engine/environment/skyboxPresets';
import type { PropertyGroupDef } from './propertyControls';

export function buildSkyPropertyGroups(
  environment: EnvironmentState,
  change: (patch: Partial<EnvironmentState>) => void
): PropertyGroupDef[] {
  const preset = getSkyboxPreset(environment.skyboxId);
  const customSkyActive = Boolean(
    environment.skyZenithColor || environment.skyHorizonColor || environment.cloudColor
  );

  return [
    {
      title: 'Skybox',
      rows: [
        {
          key: 'skyboxId',
          label: 'Texture',
          control: {
            type: 'skybox',
            value: environment.skyboxId,
            onChange: (skyboxId) => {
              const nextPreset = getSkyboxPreset(skyboxId);
              change({
                skyboxId,
                fogColor: nextPreset.fogColor,
                fogDensity: nextPreset.fogDensity,
                customSkyboxUrl: undefined,
                customSkyboxAccessId: undefined,
                customSkyboxFormat: undefined
              });
            },
            customSkyboxUrl: environment.customSkyboxUrl,
            customSkyboxAccessId: environment.customSkyboxAccessId,
            customSkyboxFormat: environment.customSkyboxFormat,
            onCustomSkyboxChange: (patch) => change(patch)
          }
        },
        {
          key: 'skyboxName',
          label: 'Name',
          control: {
            type: 'readonly',
            value: environment.customSkyboxUrl
              ? `Custom (${(environment.customSkyboxFormat ?? 'exr').toUpperCase()})`
              : preset.label
          }
        },
        {
          key: 'skyboxAsset',
          label: 'Asset',
          control: { type: 'readonly', value: environment.customSkyboxUrl || preset.environment }
        }
      ]
    },
    {
      title: 'Celestial',
      rows: [
        {
          key: 'celestialEnabled',
          label: 'SunMoonClouds',
          control: {
            type: 'toggle',
            value: environment.celestialEnabled !== false,
            onChange: (celestialEnabled) => change({ celestialEnabled })
          }
        },
        {
          key: 'cloudCover',
          label: 'CloudCover',
          control: {
            type: 'slider',
            value: environment.cloudCover ?? 0.45,
            min: 0,
            max: 1,
            step: 0.05,
            onChange: (cloudCover) => change({ cloudCover })
          }
        },
        {
          key: 'cloudSpeed',
          label: 'CloudSpeed',
          control: {
            type: 'slider',
            value: environment.cloudSpeed ?? 1,
            min: 0,
            max: 3,
            step: 0.1,
            onChange: (cloudSpeed) => change({ cloudSpeed })
          }
        },
        {
          key: 'moonPhase',
          label: 'MoonPhase',
          control: {
            type: 'slider',
            value: environment.moonPhase ?? 0.5,
            min: 0,
            max: 1,
            step: 0.05,
            onChange: (moonPhase) => change({ moonPhase })
          }
        },
        {
          key: 'sunSize',
          label: 'SunSize',
          control: {
            type: 'slider',
            value: environment.sunSize ?? 1,
            min: 0.3,
            max: 2.5,
            step: 0.1,
            onChange: (sunSize) => change({ sunSize })
          }
        },
        {
          key: 'moonSize',
          label: 'MoonSize',
          control: {
            type: 'slider',
            value: environment.moonSize ?? 1,
            min: 0.3,
            max: 2.5,
            step: 0.1,
            onChange: (moonSize) => change({ moonSize })
          }
        },
        {
          key: 'starIntensity',
          label: 'StarIntensity',
          control: {
            type: 'slider',
            value: environment.starIntensity ?? 1,
            min: 0,
            max: 2,
            step: 0.05,
            onChange: (starIntensity) => change({ starIntensity })
          }
        },
        { key: 'sunIntensity', label: 'SunIntensity', control: { type: 'readonly', value: preset.sunIntensity.toFixed(2) } },
        { key: 'sunColor', label: 'SunColor', control: { type: 'readonly', value: preset.sunColor } }
      ]
    },
    {
      title: 'Custom Sky',
      rows: [
        {
          key: 'customSkyColors',
          label: 'CustomColors',
          control: {
            type: 'toggle',
            value: customSkyActive,
            onChange: (enabled) =>
              change(
                enabled
                  ? {
                      skyZenithColor: environment.skyZenithColor ?? '#2b6fd4',
                      skyHorizonColor: environment.skyHorizonColor ?? '#b9dcff'
                    }
                  : {
                      skyZenithColor: undefined,
                      skyHorizonColor: undefined,
                      cloudColor: undefined
                    }
              )
          }
        },
        {
          key: 'skyZenithColor',
          label: 'SkyZenithColor',
          control: {
            type: 'color',
            value: environment.skyZenithColor ?? '#2b6fd4',
            onChange: (skyZenithColor) => change({ skyZenithColor })
          }
        },
        {
          key: 'skyHorizonColor',
          label: 'SkyHorizonColor',
          control: {
            type: 'color',
            value: environment.skyHorizonColor ?? '#b9dcff',
            onChange: (skyHorizonColor) => change({ skyHorizonColor })
          }
        },
        {
          key: 'cloudColor',
          label: 'CloudColor',
          control: {
            type: 'color',
            value: environment.cloudColor ?? '#ffffff',
            onChange: (cloudColor) => change({ cloudColor })
          }
        }
      ]
    }
  ];
}
