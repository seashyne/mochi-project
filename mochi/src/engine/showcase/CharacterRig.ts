// Core Rig System for the Showcase character
import { CharacterPart, CharacterRigConfig } from './types';

export class ModularRig {
  private config: CharacterRigConfig;

  constructor(config: CharacterRigConfig) {
    this.config = config;
  }

  public getPartPosition(part: CharacterPart) {
    return this.config.parts[part].position;
  }
}
