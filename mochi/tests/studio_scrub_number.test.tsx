// Unit tests for interactive X/Y/Z drag-to-scrub numeric controls in Studio Properties.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  computeScrubbedValue,
  ScrubAxisInput,
  ScrubVector3Field
} from '../src/components/studio/shell/ScrubNumberField';
import { StudioObjectProperties } from '../src/components/studio/shell/StudioObjectProperties';
import { part } from './shellFixtures';

describe('computeScrubbedValue', () => {
  it('scales smoothly on normal horizontal drag', () => {
    const next = computeScrubbedValue({ startValue: 10, deltaX: 24, step: 0.25 });
    expect(next).toBe(11);
  });

  it('applies 0.1x fine precision when Shift is held', () => {
    const next = computeScrubbedValue({ startValue: 10, deltaX: 60, step: 1, shiftKey: true });
    expect(next).toBe(11);
  });

  it('applies 5x fast multiplier when Alt is held', () => {
    const next = computeScrubbedValue({ startValue: 0, deltaX: 12, step: 1, altKey: true });
    expect(next).toBe(10);
  });

  it('snaps strictly to step multiples when Ctrl is held', () => {
    const next = computeScrubbedValue({ startValue: 0.1, deltaX: 14, step: 5, ctrlKey: true });
    expect(next).toBe(10);
  });

  it('clamps to min and max bounds and avoids negative zero', () => {
    const clampedMin = computeScrubbedValue({ startValue: 1, deltaX: -500, step: 0.25, min: 0.05 });
    expect(clampedMin).toBe(0.05);

    const clampedMax = computeScrubbedValue({ startValue: 1, deltaX: 500, step: 0.25, max: 10 });
    expect(clampedMax).toBe(10);

    const zero = computeScrubbedValue({ startValue: -0.0001, deltaX: 0, step: 0.1, decimals: 2 });
    expect(Object.is(zero, -0)).toBe(false);
    expect(zero).toBe(0);
  });
});

describe('ScrubVector3Field & ScrubAxisInput rendering', () => {
  it('renders X, Y, Z scrub handles with ew-resize cursor and slider semantics', () => {
    const html = renderToString(
      <ScrubVector3Field
        value={{ x: 1.5, y: 2.25, z: -3 }}
        step={0.25}
        resetValue={0}
        onChange={vi.fn()}
      />
    );

    expect(html).toContain('data-testid="scrub-axis-x-handle"');
    expect(html).toContain('data-testid="scrub-axis-y-handle"');
    expect(html).toContain('data-testid="scrub-axis-z-handle"');
    expect(html).toContain('cursor-ew-resize');
    expect(html).toContain('role="slider"');
    expect(html).toContain('value="1.5"');
    expect(html).toContain('value="2.25"');
    expect(html).toContain('value="-3"');
    expect(html).toContain('Double-click: reset to 0');
  });

  it('renders scalar ScrubAxisInput with suffix and ew-resize cursor', () => {
    const html = renderToString(
      <ScrubAxisInput value={45} step={1} suffix="deg" onChange={vi.fn()} />
    );
    expect(html).toContain('value="45"');
    expect(html).toContain('deg');
    expect(html).toContain('cursor-ew-resize');
  });

  it('wires Position, Orientation and Size scrub handles with safe reset defaults', () => {
    const html = renderToString(
      <StudioObjectProperties
        object={part({ rotation: { x: 0, y: Math.PI / 2, z: 0 } })}
        onUpdate={vi.fn()}
      />
    );
    expect(html).toContain('value="90"');
    expect(html).toContain('Double-click: reset to 0');
    expect(html).toContain('Double-click: reset to 1');
  });
});
