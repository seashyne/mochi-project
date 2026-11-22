// Character Showcase E2E Test Suite
// Verifies Character locomotion and rig functionality.

import { describe, it, expect, beforeEach } from 'vitest';
import {
  ProceduralHumanoidRigHarness,
  DecoupledPhysicsTickerHarness
} from './e2e_3d_web_harness';

describe('Character Showcase E2E: Locomotion & Rig Functionality', () => {
  const starterConfig = {
    headColor: '#fcd34d',
    torsoColor: '#0284c7',
    leftArmColor: '#fcd34d',
    rightArmColor: '#fcd34d',
    leftLegColor: '#1e293b',
    rightLegColor: '#1e293b'
  };

  describe('Rig Functionality', () => {
    let rig: ProceduralHumanoidRigHarness;

    beforeEach(() => {
      rig = new ProceduralHumanoidRigHarness(starterConfig);
    });

    it('T1_Rig_01: Should construct all anatomical segments', () => {
      const parts = Object.keys(rig.parts);
      expect(parts).toContain('head');
      expect(parts).toContain('torso');
      expect(parts).toContain('leftArm');
      expect(parts).toContain('rightArm');
      expect(parts).toContain('leftLeg');
      expect(parts).toContain('rightLeg');
    });

    it('T1_Rig_02: Should transition animation states', () => {
      rig.stepAnimation(0.25, 'walk');
      expect(rig.state).toBe('walk');
      rig.stepAnimation(0, 'jump');
      expect(rig.state).toBe('jump');
    });
  });

  describe('Locomotion', () => {
    let ticker: DecoupledPhysicsTickerHarness;

    beforeEach(() => {
      ticker = new DecoupledPhysicsTickerHarness();
    });

    it('T1_Loco_01: Should advance physics state', () => {
      let ticksRan = 0;
      ticker.advanceFrame(0.03334, () => {
        ticksRan++;
      });
      expect(ticksRan).toBe(2);
    });
  });
});
