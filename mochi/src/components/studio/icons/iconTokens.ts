// Semantic CSS-variable colour palette for Mochi Studio duotone & isometric icons.
// All fills and strokes derive from --studio-*-rgb tokens so icons automatically
// adapt across Dark, Light, and custom workspace accent themes.

export interface StudioIconProps {
  className?: string;
}

export const T = {
  accent: 'var(--studio-accent-rgb)',
  info: 'var(--studio-info-rgb)',
  success: 'var(--studio-success-rgb)',
  warning: 'var(--studio-warning-rgb)',
  danger: 'var(--studio-danger-rgb)',
  violet: 'var(--studio-violet-rgb)',
  text: 'var(--studio-text-rgb)',
  muted: 'var(--studio-muted-rgb)',
  block: 'var(--studio-type-block-rgb)',
  sphere: 'var(--studio-type-sphere-rgb)',
  cylinder: 'var(--studio-type-cylinder-rgb)',
  ramp: 'var(--studio-type-ramp-rgb)',
  platform: 'var(--studio-type-platform-rgb)',
  coin: 'var(--studio-type-coin-rgb)',
  jump: 'var(--studio-type-jump-rgb)',
  hazard: 'var(--studio-type-hazard-rgb)',
  spawn: 'var(--studio-type-spawn-rgb)',
  agent: 'var(--studio-type-agent-rgb)',
  model: 'var(--studio-type-model-rgb)'
} as const;

/** Solid CSS color from a Studio RGB token variable. */
export const solid = (token: string): string => `rgb(${token})`;

/** High-clarity translucent CSS color from a Studio RGB token variable for crisp duotone facets. */
export const tint = (token: string, alpha: number): string =>
  `rgb(${token} / ${Math.min(0.85, Number((alpha * 1.28).toFixed(2)))})`;
