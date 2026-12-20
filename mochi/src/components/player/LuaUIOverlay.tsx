// React 19 Declarative Overlay for Lua-driven Visual Novel Dialogues & HUD Cards

import React, { useEffect, useState } from 'react';
import { MessageSquare, Sparkles, ChevronRight, X } from 'lucide-react';
import {
  defaultReactLuaStore,
  ReactLuaUIStore
} from '../../engine/lua/reactLuaBridge';
import { LuaDialogueOptions, LuaHudElement, LuaHudSize } from '../../engine/lua/types';
import { HUD_FONT_STACK } from './hudFonts';

const HUD_SIZE_CLASS: Record<LuaHudSize, string> = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-lg'
};

export interface LuaUIOverlayProps {
  store?: ReactLuaUIStore;
}

export const LuaUIOverlay: React.FC<LuaUIOverlayProps> = ({
  store = defaultReactLuaStore
}) => {
  const [dialogue, setDialogue] = useState<LuaDialogueOptions | null>(store.getDialogue());
  const [hudElements, setHudElements] = useState<LuaHudElement[]>(store.getHudElements());

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setDialogue(store.getDialogue());
      setHudElements(store.getHudElements());
    });
    return unsub;
  }, [store]);

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-4 overflow-hidden">
      {/* Top Right HUD Cards (State-driven) */}
      <div className="self-end flex flex-col gap-2 max-w-xs pointer-events-auto">
        {hudElements.map((el) => (
          <div
            key={el.id}
            className="mochi-hud-pill px-3.5 py-2 rounded-xl flex items-center justify-between gap-3 min-w-[140px] transition-mochi-ui animate-mochi-rise-in"
          >
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider mochi-hud-text-sub">
                {el.title}
              </p>
              {el.value !== undefined && (
                <p
                  className={`font-bold mochi-hud-text ${HUD_SIZE_CLASS[el.size ?? 'md']}`}
                  style={{ fontFamily: HUD_FONT_STACK[el.font ?? 'mono'] }}
                >
                  {el.value}
                </p>
              )}
            </div>
            {el.progress !== undefined && (
              <div className="w-12 h-1.5 rounded-full bg-[color:var(--player-hover)] overflow-hidden">
                <div
                  className="h-full w-full origin-left rounded-full transition-studio-transform duration-base"
                  style={{
                    transform: `scaleX(${Math.min(100, Math.max(0, el.progress * 100)) / 100})`,
                    backgroundColor: 'var(--player-accent)'
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bottom Dialogue Box (Visual Novel / Story style) */}
      {dialogue && (
        <div className="w-full max-w-3xl mx-auto pointer-events-auto animate-mochi-rise-in">
          <div className="mochi-dialog-surface p-5 rounded-2xl space-y-4">
            {/* Speaker Header */}
            <div className="flex items-center justify-between border-b border-[color:var(--player-hud-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[color:var(--player-accent-soft)] flex items-center justify-center mochi-hud-accent-text">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
                <span className="font-bold text-sm tracking-wide mochi-hud-text">
                  {dialogue.speaker || 'Narrator'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => store.hideDialogue()}
                className="p-1 rounded-lg mochi-hud-text-sub hover:mochi-hud-text hover:bg-[color:var(--player-hover)] transition-colors"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dialogue Text */}
            <div className="flex items-start gap-4">
              {dialogue.avatar && (
                <img
                  src={dialogue.avatar}
                  alt={dialogue.speaker || 'Avatar'}
                  className="w-14 h-14 rounded-xl border border-[color:var(--player-hud-border)] object-cover shrink-0 shadow-md"
                />
              )}
              <p className="text-sm sm:text-base mochi-hud-text leading-relaxed font-sans">
                {dialogue.text}
              </p>
            </div>

            {/* Interactive Choices */}
            {dialogue.choices && dialogue.choices.length > 0 ? (
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dialogue.choices.map((choice, idx) => (
                  <button
                    key={`${choice}_${idx}`}
                    type="button"
                    onClick={() => store.selectChoice(idx)}
                    className="p-2.5 px-4 rounded-xl bg-[color:var(--player-hover)] hover:bg-[color:var(--player-accent-soft)] hover:border-[color:var(--player-accent)] border border-[color:var(--player-hud-border)] text-xs sm:text-sm font-medium text-start mochi-hud-text transition-mochi-ui flex items-center justify-between group cursor-pointer"
                  >
                    <span className="truncate">{choice}</span>
                    <ChevronRight className="w-3.5 h-3.5 mochi-hud-text-sub group-hover:mochi-hud-accent-text group-hover:translate-x-0.5 transition-mochi-ui" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => store.hideDialogue()}
                  className="mochi-hud-btn mochi-hud-accent-btn px-4 py-1.5 rounded-xl text-xs font-bold transition-mochi-ui cursor-pointer"
                >
                  <span>Next</span>
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
