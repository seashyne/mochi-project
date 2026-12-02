// Custom frameless desktop window chrome & window control cluster for Mochi Studio and Mochi Player.
// Replaces generic OS browser titlebars with an unmistakable bespoke Mochi desktop frame.

import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import { isTauri } from '../../native/tauriBridge';
import {
  closeNativeWindow,
  isNativeWindowMaximized,
  minimizeNativeWindow,
  startNativeWindowDrag,
  toggleMaximizeNativeWindow
} from '../../native/tauriWindowBridge';
import { MochiBrandMark } from './MochiBrandMark';

export interface NativeWindowControlsProps {
  forceShow?: boolean;
  compact?: boolean;
}

export const NativeWindowControls: React.FC<NativeWindowControlsProps> = ({
  forceShow = false,
  compact = false
}) => {
  const [maximized, setMaximized] = useState(false);
  const visible = forceShow || isTauri();

  useEffect(() => {
    if (!isTauri()) return;
    void isNativeWindowMaximized().then(setMaximized);
  }, []);

  if (!visible) return null;

  const btnSize = compact ? 'w-8 h-7' : 'w-10 h-9';

  return (
    <div className="flex items-center shrink-0" data-testid="native-window-controls">
      <button
        type="button"
        aria-label="Minimize window"
        onClick={() => void minimizeNativeWindow()}
        className={`${btnSize} flex items-center justify-center text-studio-muted hover:text-studio-text hover:bg-studio-card/80 transition-colors`}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        aria-label={maximized ? 'Restore window' : 'Maximize window'}
        onClick={() => void toggleMaximizeNativeWindow().then(setMaximized)}
        className={`${btnSize} flex items-center justify-center text-studio-muted hover:text-studio-text hover:bg-studio-card/80 transition-colors`}
      >
        {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
      </button>
      <button
        type="button"
        aria-label="Close window"
        onClick={() => void closeNativeWindow()}
        className={`${btnSize} flex items-center justify-center text-studio-muted hover:text-studio-on-accent hover:bg-studio-danger transition-colors`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export interface NativeWindowBarProps {
  appMode: 'studio' | 'player';
  subtitle?: string;
  version?: string;
  rightSlot?: React.ReactNode;
  forceShow?: boolean;
}

export const NativeWindowBar: React.FC<NativeWindowBarProps> = ({
  appMode,
  subtitle,
  version = appMode === 'studio' ? '26.0' : '26.1',
  rightSlot,
  forceShow = false
}) => {
  const visible = forceShow || isTauri();
  if (!visible) return null;

  const title = appMode === 'studio' ? 'MOCHI STUDIO' : 'MOCHI PLAYER';

  const handleDragMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.detail >= 2) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, select, a')) return;
    void startNativeWindowDrag();
  };

  return (
    <div
      data-testid="native-window-bar"
      data-tauri-drag-region
      onMouseDown={handleDragMouseDown}
      onDoubleClick={() => void toggleMaximizeNativeWindow()}
      className="h-9 w-full shrink-0 flex items-center justify-between bg-studio-ribbon border-b border-studio-border select-none z-50"
    >
      <div className="flex items-center gap-2 ps-3 min-w-0" data-tauri-drag-region>
        <MochiBrandMark size={20} variant={appMode} />
        <span className="text-[11px] font-bold tracking-[0.14em] text-studio-text whitespace-nowrap">
          {title}
        </span>
        <span className="px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border text-[9px] font-mono text-studio-accent">
          v{version}
        </span>
        {subtitle && (
          <span className="text-[11px] text-studio-muted truncate hidden sm:inline">
            / {subtitle}
          </span>
        )}
      </div>

      <div className="flex-1 h-full" data-tauri-drag-region />

      <div className="flex items-center gap-2">
        {rightSlot}
        <NativeWindowControls forceShow={forceShow} />
      </div>
    </div>
  );
};
