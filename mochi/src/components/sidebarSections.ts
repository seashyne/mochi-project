// Grouped navigation schema for the Mochi left sidebar and in-game overlay drawer.

import type { LucideIcon } from 'lucide-react';
import {
  Home,
  Compass,
  Newspaper,
  Users,
  MessageSquare,
  Globe2,
  ShoppingBag,
  Palette,
  Package,
  ArrowLeftRight,
  Sparkles,
  Settings
} from 'lucide-react';
import type { TranslationDictionary } from '../i18n/types';

export interface SidebarNavItem {
  id: string;
  label: string;
  Icon: LucideIcon;
  badge?: number;
  highlight?: 'plus';
}

export interface SidebarNavGroup {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

export function buildSidebarGroups(
  t: TranslationDictionary,
  counts: { friends: number; unreadThreads: number }
): SidebarNavGroup[] {
  return [
    {
      id: 'discover',
      title: t.pages.sidebarGroupDiscover,
      items: [
        { id: 'home', label: t.nav.home, Icon: Home },
        { id: 'catalog', label: t.nav.charts, Icon: Compass },
        { id: 'news', label: t.nav.news, Icon: Newspaper }
      ]
    },
    {
      id: 'social',
      title: t.pages.sidebarGroupSocial,
      items: [
        { id: 'friends', label: t.nav.friends, Icon: Users, badge: counts.friends },
        { id: 'messages', label: t.nav.messages, Icon: MessageSquare, badge: counts.unreadThreads },
        { id: 'groups', label: t.nav.groups, Icon: Globe2 }
      ]
    },
    {
      id: 'economy',
      title: t.pages.sidebarGroupEconomy,
      items: [
        { id: 'shop', label: t.nav.marketplace, Icon: ShoppingBag },
        { id: 'themes', label: t.pages.themeStoreNav, Icon: Palette },
        { id: 'inventory', label: t.nav.inventory, Icon: Package },
        { id: 'trade', label: t.nav.trade, Icon: ArrowLeftRight },
        { id: 'plus', label: t.nav.mochiPlus, Icon: Sparkles, highlight: 'plus' }
      ]
    },
    {
      id: 'account',
      title: t.pages.sidebarGroupAccount,
      items: [{ id: 'settings', label: t.nav.settings, Icon: Settings }]
    }
  ];
}
