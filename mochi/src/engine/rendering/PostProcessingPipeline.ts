// WebGL2 post-processing pipeline: selective UnrealBloomPass for emissive/neon
// surfaces plus a lightweight single-pass color grading shader (contrast,
// saturation, tint), guarded by the frame render budget (1,500 draw calls / 1.5M tris).

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { clampNumber, normalizeHexColor } from '../environment/environmentTypes';
import {
  DEFAULT_RENDER_BUDGET,
  isRenderBudgetExceeded,
  readRenderStats,
  type RenderBudget,
  type RenderStats
} from '../scene/renderBudget';

export interface PostProcessingConfig {
  bloomEnabled: boolean;
  bloomIntensity: number;
  bloomRadius: number;
  bloomThreshold: number;
  contrast: number;
  saturation: number;
  tintColor: string;
}

export const DEFAULT_POST_PROCESSING_CONFIG: PostProcessingConfig = {
  bloomEnabled: true,
  bloomIntensity: 0.25,
  bloomRadius: 0.35,
  bloomThreshold: 1.15,
  contrast: 1.0,
  saturation: 1.0,
  tintColor: '#ffffff'
};

export const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.0 },
    uSaturation: { value: 1.0 },
    uTint: { value: new THREE.Color('#ffffff') }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uTint;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 color = (texel.rgb - 0.18) * uContrast + 0.18;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      color *= uTint;
      gl_FragColor = vec4(max(color, 0.0), texel.a);
    }
  `
};

export function normalizePostProcessingConfig(
  input?: Partial<PostProcessingConfig> | null
): PostProcessingConfig {
  const raw = input ?? {};
  return {
    bloomEnabled: raw.bloomEnabled !== false,
    bloomIntensity: clampNumber(raw.bloomIntensity, 0, 3, DEFAULT_POST_PROCESSING_CONFIG.bloomIntensity),
    bloomRadius: clampNumber(raw.bloomRadius, 0, 1, DEFAULT_POST_PROCESSING_CONFIG.bloomRadius),
    bloomThreshold: clampNumber(raw.bloomThreshold, 0, 2, DEFAULT_POST_PROCESSING_CONFIG.bloomThreshold),
    contrast: clampNumber(raw.contrast, 0.5, 2, DEFAULT_POST_PROCESSING_CONFIG.contrast),
    saturation: clampNumber(raw.saturation, 0, 2, DEFAULT_POST_PROCESSING_CONFIG.saturation),
    tintColor: normalizeHexColor(raw.tintColor, DEFAULT_POST_PROCESSING_CONFIG.tintColor)
  };
}

export function isColorGradingNeutral(config: PostProcessingConfig): boolean {
  return (
    Math.abs(config.contrast - 1.0) < 1e-3 &&
    Math.abs(config.saturation - 1.0) < 1e-3 &&
    config.tintColor.toLowerCase() === '#ffffff'
  );
}

export class PostProcessingPipeline {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradingPass: ShaderPass | null = null;
  private config: PostProcessingConfig;
  private budget: RenderBudget = { ...DEFAULT_RENDER_BUDGET };
  private budgetThrottled = false;
  private userBloomAllowed = true;
  private userBloomScale = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    initialConfig?: Partial<PostProcessingConfig>
  ) {
    this.config = normalizePostProcessingConfig(initialConfig);
    this.initComposer();
  }

  private initComposer(): void {
    try {
      const dpr = typeof this.renderer.getPixelRatio === 'function' ? this.renderer.getPixelRatio() : 1;
      const cssW = this.renderer.domElement?.clientWidth || this.renderer.domElement?.width || 800;
      const cssH = this.renderer.domElement?.clientHeight || this.renderer.domElement?.height || 450;
      const bufW = Math.max(1, Math.floor(cssW * dpr));
      const bufH = Math.max(1, Math.floor(cssH * dpr));
      // 4x hardware MSAA in WebGL2 keeps edges razor-sharp even while bloom/grading runs.
      const samples = this.renderer.capabilities?.isWebGL2 ? 4 : 0;
      const renderTarget = new THREE.WebGLRenderTarget(bufW, bufH, {
        type: THREE.HalfFloatType,
        samples
      });
      const composer = new EffectComposer(this.renderer, renderTarget);
      composer.setPixelRatio(dpr);
      composer.setSize(cssW, cssH);
      composer.addPass(new RenderPass(this.scene, this.camera));

      // Half-resolution bloom target keeps WebGL2 fillrate well inside budget.
      const bloomRes = new THREE.Vector2(
        Math.max(1, Math.floor(bufW / 2)),
        Math.max(1, Math.floor(bufH / 2))
      );
      const bloomPass = new UnrealBloomPass(
        bloomRes,
        this.config.bloomIntensity,
        this.config.bloomRadius,
        this.config.bloomThreshold
      );
      composer.addPass(bloomPass);

      const gradingPass = new ShaderPass(COLOR_GRADING_SHADER);
      composer.addPass(gradingPass);
      composer.addPass(new OutputPass());

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.gradingPass = gradingPass;
      this.syncPasses();
    } catch {
      // Headless or mock renderer without full WebGLRenderTarget support.
      this.composer = null;
      this.bloomPass = null;
      this.gradingPass = null;
    }
  }

  public getConfig(): PostProcessingConfig {
    return { ...this.config };
  }

  public setConfig(patch: Partial<PostProcessingConfig>): PostProcessingConfig {
    this.config = normalizePostProcessingConfig({ ...this.config, ...patch });
    this.syncPasses();
    return this.getConfig();
  }

  public setUserBloomOverride(allowed: boolean, scale = 1): void {
    this.userBloomAllowed = allowed;
    this.userBloomScale = Number.isFinite(scale) ? Math.max(0, Math.min(3, scale)) : 1;
    this.syncPasses();
  }

  public getEffectiveBloomIntensity(): number {
    return this.isBloomActive() ? this.config.bloomIntensity * this.userBloomScale : 0;
  }

  public setBudget(budget: Partial<RenderBudget>): void {
    this.budget = { ...this.budget, ...budget };
  }

  /** Evaluates frame render stats and throttles bloom when the WebGL2 budget is exceeded. */
  public evaluateBudget(stats?: RenderStats): boolean {
    const current = stats ?? (this.renderer?.info ? readRenderStats(this.renderer) : null);
    this.budgetThrottled = current ? isRenderBudgetExceeded(current, this.budget) : false;
    this.syncPasses();
    return !this.budgetThrottled;
  }

  public isBudgetThrottled(): boolean {
    return this.budgetThrottled;
  }

  public isBloomActive(): boolean {
    return (
      this.config.bloomEnabled &&
      this.userBloomAllowed &&
      this.config.bloomIntensity * this.userBloomScale > 0 &&
      !this.budgetThrottled
    );
  }

  public isGradingActive(): boolean {
    return !isColorGradingNeutral(this.config);
  }

  private syncPasses(): void {
    if (this.bloomPass) {
      this.bloomPass.enabled = this.isBloomActive();
      this.bloomPass.strength = this.config.bloomIntensity * this.userBloomScale;
      this.bloomPass.radius = this.config.bloomRadius;
      this.bloomPass.threshold = this.config.bloomThreshold;
    }
    if (this.gradingPass) {
      this.gradingPass.enabled = this.isGradingActive();
      this.gradingPass.uniforms.uContrast.value = this.config.contrast;
      this.gradingPass.uniforms.uSaturation.value = this.config.saturation;
      (this.gradingPass.uniforms.uTint.value as THREE.Color).set(this.config.tintColor);
    }
  }

  public render(): void {
    this.evaluateBudget();
    if (!this.composer || (!this.isBloomActive() && !this.isGradingActive())) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  public setSize(width: number, height: number): void {
    const dpr = typeof this.renderer.getPixelRatio === 'function' ? this.renderer.getPixelRatio() : 1;
    this.composer?.setPixelRatio(dpr);
    this.composer?.setSize(width, height);
    this.bloomPass?.resolution.set(
      Math.max(1, Math.floor((width * dpr) / 2)),
      Math.max(1, Math.floor((height * dpr) / 2))
    );
  }

  public dispose(): void {
    this.bloomPass?.dispose();
    this.gradingPass?.dispose();
    this.composer?.dispose();
    this.bloomPass = null;
    this.gradingPass = null;
    this.composer = null;
  }
}
