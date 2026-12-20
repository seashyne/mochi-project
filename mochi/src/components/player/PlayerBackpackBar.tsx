// Player hotbar (slots 1-9) and collapsible Backpack drawer (~) bound to BackpackRuntime.

import React, { useState, useSyncExternalStore } from 'react';
import { Backpack, Wrench } from 'lucide-react';
import type { BackpackRuntime, BackpackToolSnapshot } from '../../engine/runtime/backpackRuntime';
import { useI18n } from '../../i18n/context';

export interface PlayerBackpackBarProps {
  backpack?: BackpackRuntime | null;
}

const EMPTY_TOOLS: BackpackToolSnapshot[] = [];
const subscribeNoop = () => () => {};
const getEmptySnapshot = () => EMPTY_TOOLS;

export const PlayerBackpackBar: React.FC<PlayerBackpackBarProps> = ({ backpack }) => {
  const { t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const tools = useSyncExternalStore(
    backpack ? backpack.subscribe : subscribeNoop,
    backpack ? backpack.getSnapshot : getEmptySnapshot,
    backpack ? backpack.getSnapshot : getEmptySnapshot
  );

  if (!backpack || tools.length === 0) return null;

  const hotbar = tools.slice(0, 9);
  const equipped = tools.find((tool) => tool.equipped);

  return (
    <div className="mochi-hud-enter-bottom absolute bottom-3 inset-x-0 z-20 flex flex-col items-center gap-2 pointer-events-none px-3">
      {equipped?.toolTip && (
        <div className="mochi-hud-pill px-3 py-1 rounded-full text-[11px] font-semibold mochi-hud-text">
          {equipped.toolTip}
          {equipped.canBeDropped ? ` · ${t.pages.backpackDropHint}` : ''}
        </div>
      )}

      {drawerOpen && tools.length > 9 && (
        <div className="mochi-hud-pill pointer-events-auto p-2 rounded-2xl grid grid-cols-5 gap-1.5 max-w-md">
          {tools.slice(9).map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => backpack.equipTool(tool.id)}
              className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-[11px] font-semibold transition-mochi-ui ${
                tool.equipped
                  ? 'bg-[color:var(--player-active)] border-[color:var(--player-accent)] mochi-hud-text shadow-md'
                  : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text mochi-hud-hover'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="truncate max-w-[68px]">{tool.name}</span>
            </button>
          ))}
        </div>
      )}

      <div
        role="toolbar"
        aria-label={t.pages.backpackTitle}
        className="mochi-hud-pill pointer-events-auto inline-flex items-center gap-1.5 p-1.5 rounded-2xl"
      >
        {hotbar.map((tool, index) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => backpack.equipSlot(index)}
            aria-pressed={tool.equipped}
            title={tool.toolTip || tool.name}
            className={`relative flex flex-col items-center justify-center w-14 h-14 rounded-xl border transition-mochi-ui ${
              tool.equipped
                ? 'bg-[color:var(--player-active)] border-[color:var(--player-accent)] mochi-hud-text shadow-[0_0_16px_color-mix(in_oklab,var(--player-accent)_30%,transparent)] -translate-y-0.5'
                : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text mochi-hud-hover'
            } ${!tool.enabled ? 'opacity-50' : ''}`}
          >
            <span className="absolute top-1 start-1.5 text-[10px] font-mono font-bold mochi-hud-text-sub">
              {index + 1}
            </span>
            <Wrench className="w-4 h-4 mb-0.5 shrink-0" aria-hidden="true" />
            <span className="text-[10px] font-semibold truncate max-w-[48px] px-0.5">
              {tool.name}
            </span>
          </button>
        ))}

        {tools.length > 9 && (
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            title={`${t.pages.backpackTitle} (~)`}
            className={`flex flex-col items-center justify-center w-12 h-14 rounded-xl border transition-colors ${
              drawerOpen
                ? 'bg-[color:var(--player-active)] border-[color:var(--player-accent)] mochi-hud-text'
                : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text-sub mochi-hud-hover'
            }`}
          >
            <Backpack className="w-4 h-4 mb-0.5" aria-hidden="true" />
            <span className="text-[10px] font-mono font-bold">~</span>
          </button>
        )}
      </div>
    </div>
  );
};
