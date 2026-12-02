// One-click Atmosphere, Time-of-Day, Bloom, and Color Grading presets for Studio.

import type { EnvironmentState } from './environmentTypes';

export interface AtmosphereMoodPreset {
  id: string;
  label: string;
  patch: Partial<EnvironmentState>;
}

export const ATMOSPHERE_MOOD_PRESETS: AtmosphereMoodPreset[] = [
  {
    id: 'noon_clear',
    label: 'Noon Clear',
    patch: {
      skyboxId: 'day_clear',
      exposure: 1.05,
      sunAzimuth: 135,
      sunElevation: 62,
      ambientIntensity: 0.7,
      brightness: 1.05,
      fogEnabled: false,
      fogColor: '#a8c0d8',
      fogDensity: 0.002,
      bloomEnabled: false,
      bloomIntensity: 0.25,
      bloomThreshold: 0.88,
      saturation: 1.05,
      contrast: 1.0,
      tintColor: '#ffffff',
      cloudCover: 0.45,
      starIntensity: 1,
      skyZenithColor: undefined,
      skyHorizonColor: undefined,
      cloudColor: undefined
    }
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    patch: {
      skyboxId: 'sunset',
      exposure: 1.15,
      sunAzimuth: 245,
      sunElevation: 14,
      ambientIntensity: 0.55,
      brightness: 1.1,
      ambientColor: '#ffd4a3',
      outdoorAmbientColor: '#4c3549',
      fogEnabled: true,
      fogColor: '#e09a6c',
      fogDensity: 0.0045,
      bloomEnabled: true,
      bloomIntensity: 0.55,
      bloomThreshold: 0.76,
      saturation: 1.18,
      contrast: 1.08,
      tintColor: '#fff1e0',
      cloudCover: 0.55,
      starIntensity: 1,
      skyZenithColor: undefined,
      skyHorizonColor: undefined,
      cloudColor: undefined
    }
  },
  {
    id: 'cyber_night',
    label: 'Cyber Night',
    patch: {
      skyboxId: 'night_stars',
      exposure: 0.9,
      sunAzimuth: 45,
      sunElevation: 28,
      ambientIntensity: 0.35,
      brightness: 0.6,
      ambientColor: '#38bdf8',
      outdoorAmbientColor: '#1e1b4b',
      fogEnabled: true,
      fogColor: '#0f172a',
      fogDensity: 0.008,
      bloomEnabled: true,
      bloomIntensity: 1.1,
      bloomThreshold: 0.58,
      saturation: 1.25,
      contrast: 1.15,
      tintColor: '#dbeafe',
      cloudCover: 0.25,
      starIntensity: 1.4,
      skyZenithColor: undefined,
      skyHorizonColor: undefined,
      cloudColor: undefined
    }
  },
  {
    id: 'misty_forest',
    label: 'Misty Forest',
    patch: {
      skyboxId: 'day_haze',
      exposure: 0.95,
      sunAzimuth: 95,
      sunElevation: 36,
      ambientIntensity: 0.8,
      brightness: 0.85,
      ambientColor: '#cbd5e1',
      outdoorAmbientColor: '#334e44',
      fogEnabled: true,
      fogColor: '#94b8ad',
      fogDensity: 0.012,
      bloomEnabled: true,
      bloomIntensity: 0.35,
      bloomThreshold: 0.82,
      saturation: 0.92,
      contrast: 1.02,
      tintColor: '#ecfdf5',
      cloudCover: 0.7,
      starIntensity: 1,
      skyZenithColor: undefined,
      skyHorizonColor: undefined,
      cloudColor: undefined
    }
  },
  {
    id: 'volcanic',
    label: 'Volcanic',
    patch: {
      skyboxId: 'night_moon',
      exposure: 0.85,
      sunAzimuth: 20,
      sunElevation: 12,
      ambientIntensity: 0.4,
      brightness: 0.7,
      ambientColor: '#fb923c',
      outdoorAmbientColor: '#2c1210',
      fogEnabled: true,
      fogColor: '#3a1b14',
      fogDensity: 0.014,
      bloomEnabled: true,
      bloomIntensity: 0.95,
      bloomThreshold: 0.62,
      saturation: 1.22,
      contrast: 1.18,
      tintColor: '#ffe4d6',
      cloudCover: 0.65,
      starIntensity: 0.3,
      skyZenithColor: '#1f0b0e',
      skyHorizonColor: '#9a3412',
      cloudColor: '#7c2d12'
    }
  },
  {
    id: 'nebula_custom',
    label: 'Nebula Sky',
    patch: {
      skyboxId: 'night_stars',
      exposure: 1.05,
      sunAzimuth: 165,
      sunElevation: 24,
      ambientIntensity: 0.55,
      brightness: 0.85,
      ambientColor: '#c4b5fd',
      outdoorAmbientColor: '#1e1b4b',
      fogEnabled: true,
      fogColor: '#2e1065',
      fogDensity: 0.004,
      bloomEnabled: true,
      bloomIntensity: 0.75,
      bloomThreshold: 0.7,
      saturation: 1.2,
      contrast: 1.08,
      tintColor: '#f5f3ff',
      cloudCover: 0.4,
      starIntensity: 1.8,
      skyZenithColor: '#1e1045',
      skyHorizonColor: '#7c3aed',
      cloudColor: '#c084fc'
    }
  }
];
