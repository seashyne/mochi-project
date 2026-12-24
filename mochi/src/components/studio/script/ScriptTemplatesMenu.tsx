// Categorized Templates & Snippets popover for the Script IDE toolbar.

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { BUILTIN_SNIPPETS } from '../editor/luaSnippets';
import { STUDIO_SCRIPT_COOKBOOK } from '../studioScriptCookbook';

export interface ScriptTemplatesMenuProps {
  onApplyTemplate: (label: string, code: string) => void;
}

export const ScriptTemplatesMenu: React.FC<ScriptTemplatesMenuProps> = ({ onApplyTemplate }) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1 px-2 py-1 rounded-md bg-studio-card/80 hover:bg-studio-card border border-studio-border/70 text-[11px] font-medium text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
      >
        <Sparkles className="w-3 h-3 text-studio-accent" />
        <span>Templates</span>
        <ChevronDown className="w-3 h-3" />
      </button>

      {open && (
        <div className="absolute end-0 mt-1 w-64 max-h-80 overflow-y-auto studio-scroll rounded-lg bg-studio-panel border border-studio-border shadow-xl z-40 p-1.5 space-y-2">
          <div>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted">
              Gameplay Recipes
            </div>
            {STUDIO_SCRIPT_COOKBOOK.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => {
                  onApplyTemplate(recipe.label, recipe.code);
                  setOpen(false);
                }}
                className="w-full text-start px-2 py-1.5 rounded-md hover:bg-studio-accent/15 text-[11px] text-studio-text transition-studio-transform duration-fast ease-studio-out"
              >
                {recipe.label}
              </button>
            ))}
          </div>
          <div className="border-t border-studio-border/50 pt-1.5">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-studio-muted">
              Luau Snippets
            </div>
            {BUILTIN_SNIPPETS.map((snippet) => (
              <button
                key={snippet.id}
                type="button"
                onClick={() => {
                  onApplyTemplate(snippet.detail, snippet.rawCode);
                  setOpen(false);
                }}
                className="w-full text-start px-2 py-1.5 rounded-md hover:bg-studio-accent/15 text-[11px] text-studio-text transition-studio-transform duration-fast ease-studio-out"
              >
                {snippet.detail}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
