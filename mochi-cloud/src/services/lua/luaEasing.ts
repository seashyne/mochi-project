// Easing curves and the critically damped spring behind the authoritative
// server TweenService. Ported from the client easing prelude so a tween authored
// for either side produces the same motion.

export const EASING_STYLES = ['Linear', 'Sine', 'Quad', 'Cubic', 'Quart', 'Quint', 'Bounce', 'Elastic', 'Back'];
export const EASING_DIRECTIONS = ['In', 'Out', 'InOut'];
export const PLAYBACK_STATES = ['Begin', 'Delayed', 'Playing', 'Paused', 'Completed', 'Cancelled'];

function easeIn(style: string, t: number): number {
  switch (style) {
    case 'Sine':
      return 1 - Math.cos((t * Math.PI) / 2);
    case 'Quad':
      return t * t;
    case 'Cubic':
      return t ** 3;
    case 'Quart':
      return t ** 4;
    case 'Quint':
      return t ** 5;
    case 'Back': {
      const c1 = 1.70158;
      return (c1 + 1) * t ** 3 - c1 * t ** 2;
    }
    case 'Elastic': {
      if (t === 0 || t === 1) return t;
      const c4 = (2 * Math.PI) / 3;
      return -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * c4);
    }
    case 'Bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      let x = 1 - t;
      if (x < 1 / d1) return 1 - n1 * x * x;
      if (x < 2 / d1) {
        x -= 1.5 / d1;
        return 1 - (n1 * x * x + 0.75);
      }
      if (x < 2.5 / d1) {
        x -= 2.25 / d1;
        return 1 - (n1 * x * x + 0.9375);
      }
      x -= 2.625 / d1;
      return 1 - (n1 * x * x + 0.984375);
    }
    default:
      return t * t;
  }
}

function easeOut(style: string, t: number): number {
  if (style === 'Bounce') return 1 - easeIn('Bounce', 1 - t);
  if (style === 'Elastic') {
    if (t === 0 || t === 1) return t;
    const c4 = (2 * Math.PI) / 3;
    return 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  }
  return 1 - easeIn(style, 1 - t);
}

/** Eased value for a normalised alpha; unknown styles fall back to Quad/Out. */
export function easeValue(style: unknown, direction: unknown, alpha: number): number {
  const name = typeof style === 'string' && EASING_STYLES.includes(style) ? style : 'Quad';
  const dir = typeof direction === 'string' && EASING_DIRECTIONS.includes(direction) ? direction : 'Out';
  const t = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  if (name === 'Linear') return t;
  if (dir === 'In') return easeIn(name, t);
  if (dir === 'InOut') return t < 0.5 ? easeIn(name, t * 2) / 2 : 1 - easeIn(name, (1 - t) * 2) / 2;
  return easeOut(name, t);
}

/** Unity-style critically damped spring; never overshoots the target. */
export function dampScalar(
  current: number,
  target: number,
  velocity: number,
  smoothTime: number,
  maxSpeed: number,
  dt: number
): [number, number] {
  const smooth = Math.max(0.0001, smoothTime);
  const omega = 2 / smooth;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x ** 3);
  let change = current - target;
  const maxChange = maxSpeed * smooth;
  if (maxChange > 0 && Number.isFinite(maxChange)) {
    change = Math.max(-maxChange, Math.min(maxChange, change));
  }
  const temp = (velocity + omega * change) * dt;
  let nextVelocity = (velocity - omega * temp) * decay;
  let output = current - change + (change + temp) * decay;
  if ((target - current > 0) === (output > target)) {
    output = target;
    nextVelocity = 0;
  }
  return [output, nextVelocity];
}
