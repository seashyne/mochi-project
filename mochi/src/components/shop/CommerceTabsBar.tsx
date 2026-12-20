// Unified Commerce Tabs Strip linking Avatar Marketplace, Theme Store, and Mochi Plus.

import React from 'react';
import { Coins, Palette, ShoppingBag, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/context';

export type CommerceSection = 'shop' | 'themes' | 'plus' | 'topup';

export interface CommerceTabsBarProps {
  active: CommerceSection;
  onNavigateTab?: (tab: CommerceSection) => void;
}

export const CommerceTabsBar: React.FC<CommerceTabsBarProps> = ({ active, onNavigateTab }) => {
  const { t } = useI18n();
  if (!onNavigateTab) return null;

  const tabs: { id: CommerceSection; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'shop', label: t.pages.shopHubItemsTab, Icon: ShoppingBag },
    { id: 'topup', label: t.wallet.topupNav, Icon: Coins },
    { id: 'themes', label: t.pages.themeStoreNav, Icon: Palette },
    { id: 'plus', label: t.nav.mochiPlus, Icon: Sparkles }
  ];

  return (
    <nav aria-label={t.nav.marketplace} className="flex flex-wrap items-center gap-1.5 border-b border-[color:var(--mochi-border)] pb-3">
      {tabs.map(({ id, label, Icon }) => {
        const isCurrent = active === id;
        return (
          <button
            key={id}
            type="button"
            aria-current={isCurrent ? 'page' : undefined}
            data-active={isCurrent}
            onClick={() => onNavigateTab(id)}
            className="mochi-tab whitespace-nowrap"
          >
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
