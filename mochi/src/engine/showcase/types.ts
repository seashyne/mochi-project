// Types for the Advanced Showcase character
export type CharacterPart = 'head' | 'torso' | 'arm_left' | 'arm_right' | 'leg_left' | 'leg_right';

export interface CharacterRigConfig {
  version: string;
  parts: Record<CharacterPart, { position: [number, number, number] }>;
}
