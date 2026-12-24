// Top-level File / Edit / View / Test application menu bar dropdown strip.

import React from 'react';
import { Check } from 'lucide-react';
import type { MenuItem } from './menuBarCatalog';

export interface StudioMenuBarDropdownsProps {
  menus: { label: string; items: MenuItem[] }[];
  openMenu: string | null;
  onToggleMenu: (label: string | null) => void;
}

export const StudioMenuBarDropdowns: React.FC<StudioMenuBarDropdownsProps> = ({
  menus,
  openMenu,
  onToggleMenu
}) => (
  <nav aria-label="Studio menu bar" className="flex items-center gap-0.5">
    {menus.map((menu) => (
      <div key={menu.label} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={openMenu === menu.label}
          onClick={() => onToggleMenu(openMenu === menu.label ? null : menu.label)}
          className={`px-2 py-1 rounded-md text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
            openMenu === menu.label
              ? 'bg-studio-card text-studio-text'
              : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
          }`}
        >
          {menu.label}
        </button>
        {openMenu === menu.label && (
          <div className="absolute start-0 top-full mt-1.5 w-60 p-1 rounded-xl bg-studio-panel border border-studio-border/80 shadow-2xl animate-studio-pop-in">
            {menu.items.map((item, index) =>
              item.separator ? (
                <hr key={`sep-${index}`} className="my-1 border-0 h-px bg-studio-border/60" />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    item.onSelect?.();
                    onToggleMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-xs text-studio-text hover:bg-studio-accent/16 disabled:opacity-35 disabled:hover:bg-transparent transition-studio-transform duration-fast ease-studio-out"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-3.5 h-3.5 flex items-center justify-center text-studio-accent shrink-0">
                      {item.checked ? <Check className="w-3 h-3" /> : null}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <span aria-hidden="true" className="text-[10px] font-medium text-studio-muted shrink-0">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              )
            )}
          </div>
        )}
      </div>
    ))}
  </nav>
);
