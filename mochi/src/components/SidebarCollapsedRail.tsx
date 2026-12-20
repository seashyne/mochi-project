// Icon-only portal rail shown when the sidebar drawer is collapsed on desktop.

import React from 'react';
import { Settings } from 'lucide-react';
import type { SidebarNavItem } from './sidebarSections';

export interface SidebarCollapsedRailProps {
  label: string;
  items: SidebarNavItem[];
  moreItems?: SidebarNavItem[];
  activeSection: string;
  settingsLabel?: string;
  onSelectSection: (section: string) => void;
}

export const SidebarCollapsedRail: React.FC<SidebarCollapsedRailProps> = ({
  label,
  items,
  moreItems = [],
  activeSection,
  settingsLabel,
  onSelectSection
}) => {
  const renderIconButton = (item: SidebarNavItem) => {
    const active = activeSection === item.id;
    const isPlus = item.highlight === 'plus';
    return (
      <button
        key={item.id}
        type="button"
        title={item.label}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        onClick={() => onSelectSection(item.id)}
        className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
          active
            ? 'bg-[var(--mochi-card)] text-[color:var(--mochi-text)]'
            : isPlus
              ? 'text-amber-500 dark:text-amber-300 hover:bg-amber-500/10'
              : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute -start-1.5 top-2 bottom-2 w-[3px] rounded-full bg-[var(--mochi-blue)]"
          />
        )}
        <item.Icon className="w-[18px] h-[18px]" aria-hidden="true" />
        {Boolean(item.badge && item.badge > 0) && (
          <span
            aria-hidden="true"
            className="absolute top-2 end-2 w-2 h-2 rounded-full bg-[var(--mochi-blue)] ring-2 ring-[var(--mochi-sidebar)]"
          />
        )}
      </button>
    );
  };

  return (
    <aside
      aria-label={label}
      className="mochi-sidebar-portal mochi-sidebar-portal-collapsed mochi-sidebar-scroll shrink-0 h-full overflow-y-auto hidden md:flex flex-col items-center justify-between py-3 select-none"
    >
      <nav className="flex flex-col items-center gap-1" aria-label={label}>
        {items.map(renderIconButton)}
        {moreItems.length > 0 && (
          <div className="w-6 h-px my-1.5 bg-[var(--mochi-border)]" aria-hidden="true" />
        )}
        {moreItems.map(renderIconButton)}
      </nav>

      {settingsLabel && (
        <button
          type="button"
          title={settingsLabel}
          aria-label={settingsLabel}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          onClick={() => onSelectSection('settings')}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            activeSection === 'settings'
              ? 'bg-[var(--mochi-card)] text-[color:var(--mochi-text)]'
              : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)]'
          }`}
        >
          {activeSection === 'settings' && (
            <span
              aria-hidden="true"
              className="absolute -start-1.5 top-2 bottom-2 w-[3px] rounded-full bg-[var(--mochi-blue)]"
            />
          )}
          <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
};
