// Interactive drag-to-scrub numeric & Vector3 inputs for Studio Properties.
// Drag horizontally on the X/Y/Z axis handle (or drag from an unfocused field) to scrub values smoothly:
// Shift = fine precision (0.1x), Alt = fast (5x), Ctrl/Cmd = snap to step, Esc = cancel drag.

import React, { useEffect, useRef, useState } from 'react';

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
  if (typeof min === 'number') next = Math.max(min, next);
  if (typeof max === 'number') next = Math.min(max, next);

  const factor = Math.pow(10, decimals);
  const rounded = Math.round(next * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export interface ScrubAxisInputProps {
  axisLabel?: string;
  axisColorClass?: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  decimals?: number;
  suffix?: string;
  resetValue?: number;
  testId?: string;
}

const DRAG_THRESHOLD_PX = 3;

export const ScrubAxisInput: React.FC<ScrubAxisInputProps> = ({
  axisLabel,
  axisColorClass = 'text-studio-muted',
  value,
  onChange,
  step = 0.1,
  min,
  max,
  decimals = 2,
  suffix,
  resetValue,
  testId
}) => {
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const dragRef = useRef<{
    startX: number;
    startValue: number;
    moved: boolean;
    fromHandle: boolean;
  } | null>(null);

  const factor = Math.pow(10, decimals);
  const formattedValue = Number.isFinite(value) ? Math.round(value * factor) / factor : 0;

  useEffect(() => {
    if (!isScrubbing) return undefined;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [isScrubbing]);

  const startScrubSession = (clientX: number, fromHandle: boolean) => {
    const startValue = formattedValue;
    dragRef.current = { startX: clientX, startValue, moved: fromHandle, fromHandle };
    if (fromHandle) setIsScrubbing(true);

    const handleMove = (moveEvent: PointerEvent) => {
      const state = dragRef.current;
      if (!state) return;
      const deltaX = moveEvent.clientX - state.startX;
      if (!state.moved && Math.abs(deltaX) < DRAG_THRESHOLD_PX) return;
      if (!state.moved) {
        state.moved = true;
        setIsScrubbing(true);
      }
      const next = computeScrubbedValue({
        startValue: state.startValue,
        deltaX,
        step,
        shiftKey: moveEvent.shiftKey,
        altKey: moveEvent.altKey,
        ctrlKey: moveEvent.ctrlKey || moveEvent.metaKey,
        min,
        max,
        decimals
      });
      onChangeRef.current(next);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
      window.removeEventListener('keydown', handleKey);
      setIsScrubbing(false);
    };

    const handleUp = () => {
      const state = dragRef.current;
      dragRef.current = null;
      cleanup();
      if (state && !state.moved && !state.fromHandle) {
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };

    const handleCancel = () => {
      const state = dragRef.current;
      dragRef.current = null;
      cleanup();
      if (state) onChangeRef.current(state.startValue);
    };

    const handleKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') {
        keyEvent.preventDefault();
        handleCancel();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    window.addEventListener('keydown', handleKey);
  };

  return (
    <div
      data-testid={testId}
      data-scrubbing={isScrubbing ? 'true' : undefined}
      className={`studio-control flex items-center gap-1 min-w-0 bg-studio-bg border transition-colors ${
        isScrubbing
          ? 'border-studio-accent bg-studio-accent/10 ring-1 ring-studio-accent/40'
          : 'border-studio-border focus-within:border-studio-accent'
      }`}
    >
      {axisLabel && (
        <span
          role="slider"
          aria-label={`Drag to adjust ${axisLabel}`}
          aria-valuenow={formattedValue}
          data-testid={testId ? `${testId}-handle` : undefined}
          title={`Drag left/right to scrub ${axisLabel} (Shift: fine, Alt: fast, Ctrl: snap${
            typeof resetValue === 'number' ? `, Double-click: reset to ${resetValue}` : ''
          })`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            startScrubSession(event.clientX, true);
          }}
          onDoubleClick={(event) => {
            if (typeof resetValue !== 'number') return;
            event.preventDefault();
            onChange(resetValue);
          }}
          className={`px-1 -ms-0.5 rounded text-[var(--studio-text-xs)] font-bold shrink-0 cursor-ew-resize select-none hover:bg-studio-card/80 transition-colors ${axisColorClass}`}
        >
          {axisLabel}
        </span>
      )}
      <input
        ref={inputRef}
        type="number"
        value={isFocused ? draft : formattedValue}
        step={step}
        min={min}
        max={max}
        onPointerDown={(event) => {
          if (isFocused || event.button !== 0) return;
          event.preventDefault();
          startScrubSession(event.clientX, false);
        }}
        onFocus={() => {
          setIsFocused(true);
          setDraft(String(formattedValue));
        }}
        onBlur={() => {
          setIsFocused(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            inputRef.current?.blur();
          } else if (event.key === 'Escape') {
            setDraft(String(formattedValue));
            inputRef.current?.blur();
          }
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const next = Number(raw);
          if (raw !== '' && Number.isFinite(next)) {
            let clamped = next;
            if (typeof min === 'number') clamped = Math.max(min, clamped);
            if (typeof max === 'number') clamped = Math.min(max, clamped);
            onChange(clamped);
          }
        }}
        className={`w-full min-w-0 bg-transparent text-[var(--studio-text-sm)] tabular-nums text-studio-text focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
          isFocused ? 'cursor-text' : 'cursor-ew-resize'
        }`}
      />
      {suffix && <span className="text-[11px] text-studio-muted shrink-0 select-none">{suffix}</span>}
    </div>
  );
};

const AXIS_COLORS = ['text-studio-danger', 'text-studio-success', 'text-studio-info'];

export interface ScrubVector3FieldProps {
  value: { x: number; y: number; z: number };
  onChange: (value: { x: number; y: number; z: number }) => void;
  step?: number;
  min?: number;
  max?: number;
  resetValue?: number;
}

export const ScrubVector3Field: React.FC<ScrubVector3FieldProps> = ({
  value,
  onChange,
  step = 0.1,
  min,
  max,
  resetValue
}) => (
  <div className="studio-vec3-grid">
    {(['x', 'y', 'z'] as const).map((axis, index) => (
      <ScrubAxisInput
        key={axis}
        testId={`scrub-axis-${axis}`}
        axisLabel={axis.toUpperCase()}
        axisColorClass={AXIS_COLORS[index]}
        value={value[axis]}
        step={step}
        min={min}
        max={max}
        decimals={2}
        resetValue={resetValue}
        onChange={(next) => onChange({ ...value, [axis]: next })}
      />
    ))}
  </div>
);
