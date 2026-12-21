// Grouped navigation schema for the Mochi left sidebar:
// clean primary daily rail + secondary More disclosure (no duplicated account items),
// plus full categorized drawer in in-game overlay mode.

import { Home, Compass, Shirt, Users, MessageSquare, ShoppingBag, StudioCube } from './portalIcons';
import type { LucideIcon } from 'lucide-react';
import {
  Newspaper,
  Globe2,
  Palette,
  Package,
  ArrowLeftRight,
  Sparkles,
  Settings,
  Shield,
  Coins
} from 'lucide-react';
import type { TranslationDictionary } from '../i18n/types';

export interface SidebarNavItem {
  id: string;
  label: string;
  Icon: LucideIcon;
  badge?: number;
  highlight?: 'plus' | 'studio';
}

export interface SidebarNavGroup {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

export function buildPortalCoreItems(
  t: TranslationDictionary,
  counts: { friends: number; unreadThreads: number }
): SidebarNavItem[] {
  return [
    { id: 'home', label: t.nav.home, Icon: Home },
    { id: 'catalog', label: t.nav.charts, Icon: Compass },
    { id: 'avatar', label: t.nav.avatar, Icon: Shirt },
    { id: 'friends', label: t.nav.friends, Icon: Users, badge: counts.friends },
    { id: 'messages', label: t.nav.messages, Icon: MessageSquare, badge: counts.unreadThreads },
    { id: 'shop', label: t.nav.marketplace, Icon: ShoppingBag },
    { id: 'studio', label: t.nav.create, Icon: StudioCube, highlight: 'studio' }
  ];
}

export function buildPortalMoreItems(
  t: TranslationDictionary,
  isAdmin: boolean
): SidebarNavItem[] {
  const items: SidebarNavItem[] = [
    { id: 'groups', label: t.nav.groups, Icon: Globe2 },
    { id: 'inventory', label: t.nav.inventory, Icon: Package },
    { id: 'trade', label: t.nav.trade, Icon: ArrowLeftRight },
    { id: 'news', label: t.nav.news, Icon: Newspaper },
    { id: 'topup', label: t.wallet.topupNav, Icon: Coins },
    { id: 'themes', label: t.pages.themeStoreNav, Icon: Palette },
    { id: 'plus', label: t.nav.mochiPlus, Icon: Sparkles, highlight: 'plus' }
  ];
  if (isAdmin) {
    items.push({ id: 'admin', label: t.admin.navLabel, Icon: Shield });
  }
  return items;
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
        { id: 'topup', label: t.wallet.topupNav, Icon: Coins },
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
