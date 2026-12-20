// Draggable horizontal and vertical splitter divider between layout panes.

import React, { useCallback, useRef, useState } from 'react';
import { MAX_SPLIT_RATIO, MIN_SPLIT_RATIO } from './layoutDefaults';
import type { SplitDirection } from './layoutTypes';

export interface StudioSplitterProps {
  splitId: string;
  direction: SplitDirection;
  splitRatio: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onResize: (newRatio: number) => void;
}

export const StudioSplitter: React.FC<StudioSplitterProps> = ({
  direction,
  splitRatio,
  containerRef,
  onResize
}) => {
  const isDraggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      isDraggingRef.current = true;
      setDragging(true);
      const target = e.currentTarget;
      if (typeof target.setPointerCapture === 'function') {
        try { target.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }

      const container = containerRef.current;
      if (!container) return;

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (!isDraggingRef.current || !containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();

        let rawRatio = 0.5;
        if (direction === 'horizontal') {
          const offset = moveEvent.clientX - rect.left;
          rawRatio = rect.width > 0 ? offset / rect.width : 0.5;
        } else {
          const offset = moveEvent.clientY - rect.top;
          rawRatio = rect.height > 0 ? offset / rect.height : 0.5;
        }

        const clamped = Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, rawRatio));
        onResize(Math.round(clamped * 1000) / 1000);
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        isDraggingRef.current = false;
        setDragging(false);
        if (typeof target.hasPointerCapture === 'function' && target.hasPointerCapture(upEvent.pointerId)) {
          try { target.releasePointerCapture(upEvent.pointerId); } catch { /* ignore */ }
        }
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [containerRef, direction, onResize]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      let delta = 0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        delta = -0.05;
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        delta = 0.05;
      }
      if (delta !== 0) {
        e.preventDefault();
        const next = Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, splitRatio + delta));
        onResize(Math.round(next * 100) / 100);
      }
    },
    [splitRatio, onResize]
  );

  const isHorizontal = direction === 'horizontal';

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(splitRatio * 100)}
      aria-valuemin={5}
      aria-valuemax={95}
      data-testid={isHorizontal ? 'dock-splitter-horizontal' : 'dock-splitter-vertical'}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      className={`relative z-20 shrink-0 select-none transition-studio-transform duration-fast ease-studio-out ${
        dragging ? 'bg-studio-accent' : 'bg-studio-border/80 hover:bg-studio-accent/80'
      } ${isHorizontal ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'}`}
    >
      {/* Generous invisible hit area so dividers are easy to grab without hunting */}
      <div
        className={`absolute ${
          isHorizontal ? 'inset-y-0 -inset-x-1.5' : 'inset-x-0 -inset-y-1.5'
        }`}
      />
    </div>
  );
};
