// Production-ready Particle FX presets for Mochi Studio emitters.

import type { ParticleDef } from './advancedTypes';

export interface ParticlePreset {
  id: string;
  label: string;
  def: ParticleDef;
}

export const PARTICLE_PRESETS: ParticlePreset[] = [
  {
    id: 'fire',
    label: 'Campfire',
    def: {
      rate: 95,
      lifetime: 0.85,
      speed: 3.4,
      spread: 0.45,
      size: 0.32,
      color: '#ff9d2e',
      endColor: '#ef4444',
      gravity: 1.8,
      shape: 'spark',
      opacity: 0.92,
      blending: 'additive',
      enabled: true
    }
  },
  {
    id: 'smoke',
    label: 'Smoke Plume',
    def: {
      rate: 38,
      lifetime: 2.6,
      speed: 1.8,
      spread: 0.7,
      size: 0.55,
      color: '#94a3b8',
      endColor: '#334155',
      gravity: 0.4,
      shape: 'smoke',
      opacity: 0.48,
      blending: 'normal',
      enabled: true
    }
  },
  {
    id: 'magic',
    label: 'Magic Aura',
    def: {
      rate: 70,
      lifetime: 1.5,
      speed: 2.2,
      spread: 1.8,
      size: 0.22,
      color: '#a855f7',
      endColor: '#38bdf8',
      gravity: 0.6,
      shape: 'spark',
      opacity: 0.95,
      blending: 'additive',
      enabled: true
    }
  },
  {
    id: 'waterfall',
    label: 'Water Mist',
    def: {
      rate: 120,
      lifetime: 1.1,
      speed: 2.8,
      spread: 1.4,
      size: 0.28,
      color: '#bae6fd',
      endColor: '#38bdf8',
      gravity: -3.2,
      shape: 'droplet',
      opacity: 0.6,
      blending: 'normal',
      enabled: true
    }
  },
  {
    id: 'snow',
    label: 'Snowfall',
    def: {
      rate: 110,
      lifetime: 4.0,
      speed: 0.8,
      spread: 3.8,
      size: 0.16,
      color: '#f8fafc',
      endColor: '#cbd5e1',
      gravity: -1.1,
      shape: 'droplet',
      opacity: 0.85,
      blending: 'normal',
      enabled: true
    }
  },
  {
    id: 'portal',
    label: 'Portal Vortex',
    def: {
      rate: 140,
      lifetime: 1.2,
      speed: 4.6,
      spread: 2.2,
      size: 0.24,
      color: '#22d3ee',
      endColor: '#818cf8',
      gravity: 0,
      shape: 'spark',
      opacity: 0.95,
      blending: 'additive',
      enabled: true
    }
  }
];
