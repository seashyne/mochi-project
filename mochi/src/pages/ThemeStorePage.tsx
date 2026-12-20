// Mochi Theme Store page: browse curated platform themes, live-preview across the app,
// purchase with server-authoritative Mochi Coins, and apply immediately.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Palette, RefreshCw, Search, Sparkles } from 'lucide-react';
import { ThemePlusBanner } from '../components/theme/ThemePlusBanner';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';
import { useThemeStore } from '../store/useThemeStore';
import { CoinIcon } from '../components/common/CoinIcon';
import { shopApi } from '../api/shop';
import { ShopItem } from '../api/shopTypes';
import { THEME_PRESETS, ThemePreset } from '../theme/themeCatalog';
import { ThemePreviewCard } from '../components/theme/ThemePreviewCard';
import { ThemeBuyModal } from '../components/theme/ThemeBuyModal';
import { WalletModal } from '../components/shop/WalletModal';
import { CommerceTabsBar, type CommerceSection } from '../components/shop/CommerceTabsBar';
import { PageHeader } from '../components/pages/PageHeader';

export interface ThemeStorePageProps {
  onOpenAuth?: () => void;
  onNavigateTab?: (tab: CommerceSection) => void;
}

type ThemeFilter = 'all' | 'dark' | 'light' | 'owned';
type ThemeSort = 'featured' | 'price_asc' | 'price_desc';

export const ThemeStorePage: React.FC<ThemeStorePageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const { t } = useI18n();
  const p = t.pages;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const isPlusMember = useSocialStore((s) => s.isPlusMember);

  const activePresetId = useThemeStore((s) => s.activePresetId);
  const previewPresetId = useThemeStore((s) => s.previewPresetId);
  const ownedPresetIds = useThemeStore((s) => s.ownedPresetIds);
  const selectPreset = useThemeStore((s) => s.selectPreset);
  const startPreview = useThemeStore((s) => s.startPreview);
  const stopPreview = useThemeStore((s) => s.stopPreview);
  const syncOwnedThemes = useThemeStore((s) => s.syncOwnedThemes);
  const markThemeOwned = useThemeStore((s) => s.markThemeOwned);

  const [filter, setFilter] = useState<ThemeFilter>('all');
  const [sortBy, setSortBy] = useState<ThemeSort>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [buyingPreset, setBuyingPreset] = useState<ThemePreset | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchThemeStoreData = useCallback(async () => {
    setLoading(true);
    try {
      const items = await shopApi.listItems({ slot: 'theme', limit: 30 });
      setShopItems(items);
      if (token) {
        const [inv, wallet] = await Promise.all([
          shopApi.getInventory(token),
          shopApi.getWallet(token).catch(() => null)
        ]);
        syncOwnedThemes(inv.map((entry) => entry.itemId));
        if (wallet && typeof wallet.balance === 'number') {
          updateUser({ coins: wallet.balance });
        }
      }
    } catch {
      // Fall back gracefully to built-in catalog metadata while keeping UI responsive
    } finally {
      setLoading(false);
    }
  }, [token, syncOwnedThemes, updateUser]);

  useEffect(() => {
    void fetchThemeStoreData();
  }, [fetchThemeStoreData]);

  const priceById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of shopItems) map.set(item.id, item.price);
    return map;
  }, [shopItems]);

  const resolvePrice = useCallback(
    (preset: ThemePreset) => priceById.get(preset.id) ?? preset.price,
    [priceById]
  );

  const ownedSet = useMemo(() => {
    const base = new Set<string>(ownedPresetIds);
    if (isPlusMember) {
      for (const preset of THEME_PRESETS) base.add(preset.id);
    }
    return base;
  }, [ownedPresetIds, isPlusMember]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = THEME_PRESETS.filter((preset) => {
      if (filter === 'dark' && preset.scheme !== 'dark') return false;
      if (filter === 'light' && preset.scheme !== 'light') return false;
      if (filter === 'owned' && !ownedSet.has(preset.id)) return false;
      if (q) {
        const hay = `${preset.name} ${preset.tagline} ${preset.description} ${preset.rarity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'price_asc') return [...list].sort((a, b) => resolvePrice(a) - resolvePrice(b));
    if (sortBy === 'price_desc') return [...list].sort((a, b) => resolvePrice(b) - resolvePrice(a));
    return list;
  }, [filter, sortBy, searchQuery, ownedSet, resolvePrice]);

  const handleTogglePreview = (preset: ThemePreset) => {
    if (previewPresetId === preset.id) stopPreview();
    else startPreview(preset.id);
  };

  const handleOpenBuy = (preset: ThemePreset) => {
    if (!user || !token) {
      onOpenAuth?.();
      return;
    }
    setPurchaseError(null);
    setNotice(null);
    setBuyingPreset(preset);
  };

  const handleConfirmPurchase = async () => {
    if (!buyingPreset || !token) return;
    setIsPurchasing(true);
    setPurchaseError(null);
    try {
      const res = await shopApi.buyItem(buyingPreset.id, token);
      updateUser({ coins: res.balance });
      markThemeOwned(buyingPreset.id);
      selectPreset(buyingPreset.id);
      setNotice(`${p.themeUnlockedToast} (${buyingPreset.name})`);
      setBuyingPreset(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Purchase failed';
      if (msg.toLowerCase().includes('already owned')) {
        markThemeOwned(buyingPreset.id);
        selectPreset(buyingPreset.id);
        setBuyingPreset(null);
      } else {
        setPurchaseError(msg);
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const filterTabs: { id: ThemeFilter; label: string }[] = [
    { id: 'all', label: p.themeFilterAll },
    { id: 'dark', label: p.themeFilterDark },
    { id: 'light', label: p.themeFilterLight },
    { id: 'owned', label: `${p.themeFilterOwned} (${ownedSet.size})` }
  ];

  return (
    <div data-testid="theme-store-page" className="mochi-page">
      <CommerceTabsBar active="themes" onNavigateTab={onNavigateTab} />
      <PageHeader
        title={p.themeStoreTitle}
        subtitle={p.themeStoreSubtitle}
        icon={Palette}
        badge={
          <span className="mochi-chip">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{ownedSet.size}/{THEME_PRESETS.length}</span>
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => setIsWalletOpen(true)}
                className="mochi-chip font-mono text-amber-600 dark:text-amber-300 bg-amber-500/15 border-amber-500/35 hover:bg-amber-500/20 transition-colors"
              >
                <CoinIcon className="w-4 h-4" />
                <span>{(user.coins ?? 0).toLocaleString()} MC</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchThemeStoreData()}
              aria-label="Refresh Theme Store"
              className="mochi-btn-ghost p-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[color:var(--mochi-blue)]' : ''}`} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <ThemePlusBanner isPlusMember={isPlusMember} labels={t.wallet} onOpenPlus={onNavigateTab ? () => onNavigateTab('plus') : undefined} />

      {notice && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Search, Filters & Sort */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              data-active={filter === tab.id}
              aria-pressed={filter === tab.id}
              className="mochi-tab whitespace-nowrap"
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <div className="relative flex-1 min-w-[220px] md:w-64">
            <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={p.themeSearchPlaceholder}
              aria-label={p.themeSearchPlaceholder}
              className="mochi-input-soft ps-9"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ThemeSort)}
            aria-label="Sort themes"
            className="mochi-input-soft w-auto"
          >
            <option value="featured">{p.categoryFeatured}</option>
            <option value="price_asc">MC: Low - High</option>
            <option value="price_desc">MC: High - Low</option>
          </select>
        </div>
      </div>

      {/* Theme Preview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filteredPresets.map((preset) => (
          <ThemePreviewCard
            key={preset.id}
            preset={preset}
            price={resolvePrice(preset)}
            isOwned={ownedSet.has(preset.id)}
            isActive={activePresetId === preset.id && !previewPresetId}
            isPreviewing={previewPresetId === preset.id}
            onApply={(chosen) => selectPreset(chosen.id)}
            onTogglePreview={handleTogglePreview}
            onBuy={handleOpenBuy}
          />
        ))}
      </div>

      <ThemeBuyModal
        preset={buyingPreset}
        price={buyingPreset ? resolvePrice(buyingPreset) : 0}
        balance={user?.coins ?? 0}
        isPurchasing={isPurchasing}
        error={purchaseError}
        onClose={() => setBuyingPreset(null)}
        onConfirm={() => void handleConfirmPurchase()}
      />

      <WalletModal
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        token={token || undefined}
        initialBalance={user?.coins ?? 0}
        onOpenTopupPage={onNavigateTab ? () => onNavigateTab('topup') : undefined}
      />
    </div>
  );
};

export default ThemeStorePage;
