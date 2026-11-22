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
    <div className="absolute bottom-3 inset-x-0 z-20 flex flex-col items-center gap-2 pointer-events-none px-3">
      {equipped?.toolTip && (
        <div className="px-3 py-1 rounded-full bg-[#090b10]/85 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-slate-200 shadow-lg">
          {equipped.toolTip}
          {equipped.canBeDropped ? ` · ${t.pages.backpackDropHint}` : ''}
        </div>
      )}

      {drawerOpen && tools.length > 9 && (
        <div className="pointer-events-auto p-2 rounded-2xl bg-[#090b10]/90 border border-white/15 backdrop-blur-md shadow-2xl grid grid-cols-5 gap-1.5 max-w-md">
          {tools.slice(9).map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => backpack.equipTool(tool.id)}
              className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-[11px] font-semibold transition-all ${
                tool.equipped
                  ? 'bg-sky-500/25 border-sky-400 text-white shadow-md'
                  : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/10'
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
        className="pointer-events-auto inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#090b10]/85 border border-white/15 backdrop-blur-md shadow-2xl"
      >
        {hotbar.map((tool, index) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => backpack.equipSlot(index)}
            aria-pressed={tool.equipped}
            title={tool.toolTip || tool.name}
            className={`relative flex flex-col items-center justify-center w-14 h-14 rounded-xl border transition-all ${
              tool.equipped
                ? 'bg-sky-500/25 border-sky-400 text-white shadow-[0_0_16px_rgba(56,189,248,0.3)] -translate-y-0.5'
                : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
            } ${!tool.enabled ? 'opacity-50' : ''}`}
          >
            <span className="absolute top-1 start-1.5 text-[10px] font-mono font-bold text-slate-400">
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
                ? 'bg-sky-500/25 border-sky-400 text-white'
                : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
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
