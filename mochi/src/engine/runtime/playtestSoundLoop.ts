// Runtime manager for 3D Spatial Sound objects authored in Studio (`type: 'sound'`).
// Triggers `playOnStart` emitters on session start and re-fires `looped` spatial
// emitters at `loopIntervalSec` with 3D listener attenuation via AudioBus.

import type { AudioBus } from './audioBus';
import { normalizeSound, type SoundDef } from '../studio/soundTypes';
import type { StudioObject } from '../studio/types';

interface ActiveSoundEmitter {
  id: string;
  position: { x: number; y: number; z: number };
  def: SoundDef;
  cooldown: number;
}

export class PlaytestSoundLoop {
  private emitters: ActiveSoundEmitter[] = [];

  constructor(private readonly audio: AudioBus) {}

  mount(objects: StudioObject[]): void {
    this.emitters = [];
    for (const obj of objects) {
      if (obj.type !== 'sound') continue;
      const def = normalizeSound(obj.sound);
      if (def.audioUrl) void this.audio.loadSample(def.audioUrl);
      const entry: ActiveSoundEmitter = {
        id: obj.id,
        position: { ...obj.position },
        def,
        cooldown: def.loopIntervalSec
      };
      this.emitters.push(entry);
      if (def.playOnStart) this.fire(entry);
    }
  }

  update(dt: number, listenerPos: { x: number; y: number; z: number }): void {
    if (dt <= 0 || this.emitters.length === 0) return;
    for (const entry of this.emitters) {
      if (!entry.def.looped) continue;
      entry.cooldown -= dt;
      if (entry.cooldown <= 0) {
        entry.cooldown = entry.def.loopIntervalSec;
        if (entry.def.spatial) {
          const dist = Math.hypot(
            entry.position.x - listenerPos.x,
            entry.position.y - listenerPos.y,
            entry.position.z - listenerPos.z
          );
          if (dist > entry.def.maxDistance) continue;
        }
        this.fire(entry);
      }
    }
  }

  get count(): number {
    return this.emitters.length;
  }

  private fire(entry: ActiveSoundEmitter): void {
    const opts = {
      bus: entry.def.bus,
      volume: entry.def.volume,
      ...(entry.def.spatial ? { position: entry.position } : {})
    };
    if (entry.def.audioUrl) {
      this.audio.playSample(entry.def.audioUrl, opts);
    } else {
      this.audio.play(entry.def.soundId, opts);
    }
  }

  dispose(): void {
    this.emitters = [];
  }
}
