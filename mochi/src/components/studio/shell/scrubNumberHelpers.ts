// Pure numeric scrubbing, clamping, and draft-commit helpers for ScrubNumberField.

export interface ScrubDeltaParams {
  startValue: number;
  deltaX: number;
  step: number;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  min?: number;
  max?: number;
  decimals?: number;
}

export function roundAndClampNumber(
  value: number,
  min?: number,
  max?: number,
  decimals = 2
): number {
  let next = value;
  if (typeof min === 'number') next = Math.max(min, next);
  if (typeof max === 'number') next = Math.min(max, next);
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(next * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function computeScrubbedValue({
  startValue,
  deltaX,
  step,
  shiftKey = false,
  altKey = false,
  ctrlKey = false,
  min,
  max,
  decimals = 2
}: ScrubDeltaParams): number {
  const safeStep = step > 0 ? step : 0.1;
  const speedMultiplier = shiftKey ? 0.1 : altKey ? 5 : 1;
  const rawDelta = (deltaX / 6) * safeStep * speedMultiplier;
  let next = startValue + rawDelta;

  if (ctrlKey) {
    next = Math.round(next / safeStep) * safeStep;
  }
  return roundAndClampNumber(next, min, max, decimals);
}

/** Parses and clamps a buffered numeric draft on Enter/Blur; reverts on empty/invalid input. */
export function commitNumericDraft(
  raw: string,
  fallback: number,
  min?: number,
  max?: number,
  decimals = 2
): number {
  const trimmed = raw.trim();
  if (trimmed === '') return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  return roundAndClampNumber(parsed, min, max, decimals);
}
