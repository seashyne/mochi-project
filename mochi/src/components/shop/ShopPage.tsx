// Mochi Avatar Shop Page with Smart Category Filters, 3D Try-On Modal, and Purchase Dialog

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { ShoppingBag, Search, ChevronDown, RefreshCw, AlertCircle, Coins, Check, Palette, X } from 'lucide-react';
import { ShopItem, CosmeticSlot, InventoryItem } from '../../api/shopTypes';
import { resolveAvatarAccessories } from '../../api/avatars';
import { shopApi } from '../../api/shop';
import { useAuthStore } from '../../store/useAuthStore';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useI18n } from '../../i18n/context';
import { DEFAULT_AVATAR_COLORS } from '../../engine/avatar/avatarBuilder';
import { isEquipped, resolveEquippable } from '../../lib/avatarEquip';
import { ShopItemCard } from './ShopItemCard';
import { WalletModal } from './WalletModal';

const AvatarPreviewCanvas = React.lazy(() =>
  import('../avatar/AvatarPreviewCanvas').then((m) => ({ default: m.AvatarPreviewCanvas }))
);

const CATEGORY_KEYS: { id: 'all' | CosmeticSlot; keyName: 'shopCatAll' | 'shopCatHat' | 'shopCatShirt' | 'shopCatPants' | 'shopCatFace' | 'shopCatHair' | 'shopCatBack' | 'shopCatEmote' }[] = [
  { id: 'all', keyName: 'shopCatAll' },
  { id: 'hat', keyName: 'shopCatHat' },
  { id: 'shirt', keyName: 'shopCatShirt' },
  { id: 'pants', keyName: 'shopCatPants' },
  { id: 'face', keyName: 'shopCatFace' },
  { id: 'hair', keyName: 'shopCatHair' },
  { id: 'back', keyName: 'shopCatBack' },
  { id: 'emote', keyName: 'shopCatEmote' }
];

export interface ShopPageProps {
  onOpenAuth?: () => void;
  onOpenThemeStore?: () => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({ onOpenAuth, onOpenThemeStore }) => {
  const { t } = useI18n();
  const p = t.pages;
  const { user, token, updateUser } = useAuthStore();
  const avatar = useAvatarStore((state) => state.avatar);
  const catalog = useAvatarStore((state) => state.catalog);
  const saveAvatar = useAvatarStore((state) => state.save);
  const [selectedSlot, setSelectedSlot] = useState<'all' | CosmeticSlot>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'price_asc' | 'price_desc'>('popular');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [tryOnItem, setTryOnItem] = useState<ShopItem | null>(null);
  const [selectedBuyItem, setSelectedBuyItem] = useState<ShopItem | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const fetchShopData = useCallback(async () => {
    setLoading(true);
    try {
      const shopItems = await shopApi.listItems({
        q: searchQuery.trim() || undefined,
        sort: sortBy
      });
      setItems(shopItems.filter((item) => item.slot !== 'theme'));

      if (token) {
        const inv = await shopApi.getInventory(token);
        setInventory(inv);
      }
    } catch {
      // Retain existing list gracefully
    } finally {
      setLoading(false);
    }
  }, [searchQuery, sortBy, token]);

  useEffect(() => {
    void fetchShopData();
  }, [fetchShopData]);

  const ownedItemIds = useMemo(() => new Set(inventory.map((i) => i.itemId)), [inventory]);
  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = { all: items.length };
    for (const item of items) counts[item.slot] = (counts[item.slot] || 0) + 1;
    return counts;
  }, [items]);

  const visibleItems = useMemo(
    () => (selectedSlot === 'all' ? items : items.filter((item) => item.slot === selectedSlot)),
    [items, selectedSlot]
  );

  const tryOnAccessories = useMemo(() => {
    const base = { hatId: avatar?.hatId || '', shirtId: avatar?.shirtId || '' };
    const acc = resolveEquippable(tryOnItem ?? undefined, catalog);
    if (acc) base[acc.field] = acc.id;
    return resolveAvatarAccessories(base, catalog);
  }, [avatar, tryOnItem, catalog]);

  const handleBuyClick = (item: ShopItem) => {
    if (!user) { onOpenAuth?.(); return; }
    setPurchaseError(null);
    setPurchaseNotice(null);
    setSelectedBuyItem(item);
  };

  const handleEquip = async (item: ShopItem) => {
    const accessory = resolveEquippable(item, catalog);
    if (!accessory) return;
    const equipped = isEquipped(avatar, accessory);
    const nextId = equipped ? '' : accessory.id;
    const ok = await saveAvatar(accessory.field === 'hatId' ? { hatId: nextId } : { shirtId: nextId });
    if (ok) setPurchaseNotice(`${equipped ? p.unequip : p.equipped}: ${item.name}`);
  };

  const handleConfirmPurchase = async () => {
    if (!selectedBuyItem || !token) return;
    setIsPurchasing(true);
    setPurchaseError(null);
    try {
      const res = await shopApi.buyItem(selectedBuyItem.id, token);
      updateUser({ coins: res.balance });
      setInventory((prev) => [res.inventoryItem, ...prev]);
      setPurchaseNotice(`${p.shopPurchasedNotice}: ${selectedBuyItem.name}`);
      setSelectedBuyItem(null);
      setTryOnItem(null);
      void fetchShopData();
    } catch (err: unknown) {
      setPurchaseError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <div data-testid="shop-page" className="mochi-page">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="mochi-icon-badge"><ShoppingBag className="w-5 h-5" /></span>
          <div>
            <h1 className="mochi-page-title">{p.shopTitle}</h1>
            <p className="mochi-page-sub">{p.shopSubtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenThemeStore && (
            <button type="button" onClick={onOpenThemeStore} className="mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold">
              <Palette className="w-4 h-4" aria-hidden="true" />
              <span>{p.themeStoreNav}</span>
            </button>
          )}
          {user && (
            <button type="button" onClick={() => setIsWalletOpen(true)} className="mochi-chip font-mono text-amber-600 dark:text-amber-300 bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15 transition-colors">
              <Coins className="w-4 h-4 text-amber-500" />
              <span>{p.shopWalletBtn}</span>
            </button>
          )}
          <button type="button" onClick={() => void fetchShopData()} title={p.shopRefresh} className="mochi-btn-ghost p-2">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[color:var(--mochi-blue)]' : ''}`} />
          </button>
        </div>
      </div>

      {purchaseNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{purchaseNotice}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
          <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={p.shopSearchPlaceholder} className="mochi-input-soft ps-10" />
        </div>
        <div className="relative w-full sm:w-48 shrink-0">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Sort items" className="mochi-input-soft appearance-none pe-9 cursor-pointer">
            <option value="popular">{p.shopSortPopular}</option>
            <option value="newest">{p.shopSortNewest}</option>
            <option value="price_asc">{p.shopSortPriceAsc}</option>
            <option value="price_desc">{p.shopSortPriceDesc}</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[color:var(--mochi-text-muted)] pointer-events-none absolute end-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORY_KEYS.filter((cat) => cat.id === 'all' || (slotCounts[cat.id] || 0) > 0 || selectedSlot === cat.id).map((cat) => (
          <button key={cat.id} type="button" onClick={() => setSelectedSlot(cat.id)} data-active={selectedSlot === cat.id} className="mochi-tab whitespace-nowrap">
            <span>{p[cat.keyName]}</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-black/15 dark:bg-white/10 tabular-nums">
              {slotCounts[cat.id] || 0}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => <div key={idx} className="mochi-card-soft h-64 animate-pulse" />)}
        </div>
      ) : visibleItems.length === 0 ? (
        <div data-testid="shop-empty-state" className="mochi-empty space-y-4">
          <div className="mochi-icon-badge mx-auto"><ShoppingBag className="w-7 h-7" /></div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[color:var(--mochi-text)]">{p.shopEmptyTitle}</h3>
            <p className="mochi-page-sub mx-auto">{p.shopEmptyHint}</p>
          </div>
          <button type="button" onClick={() => void fetchShopData()} className="mochi-btn-secondary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold">
            {p.shopRefresh}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {visibleItems.map((item) => {
            const accessory = resolveEquippable(item, catalog);
            const catMeta = catalog.find((c) => c.id === item.assetKey || c.id === item.id);
            return (
              <ShopItemCard
                key={item.id}
                item={item}
                isOwned={ownedItemIds.has(item.id)}
                isEquipped={isEquipped(avatar, accessory)}
                styleVariant={catMeta?.style}
                accentColor={catMeta?.color}
                labels={{ owned: p.themeOwned, equip: p.equip, equipped: p.equipped, free: p.themeFree, getFree: p.shopGetFree, buy: p.shopBuyBtn, tryOn: p.shopTryOn3d }}
                onBuy={handleBuyClick}
                onTryOn={accessory ? setTryOnItem : undefined}
                onEquip={accessory ? handleEquip : undefined}
              />
            );
          })}
        </div>
      )}

      {tryOnItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[color:var(--mochi-text)]">{tryOnItem.name}</h3>
                <p className="text-xs text-[color:var(--mochi-text-sub)]">{p.shopTryOn3d}</p>
              </div>
              <button type="button" onClick={() => setTryOnItem(null)} aria-label={p.shopClosePreview} className="p-1.5 rounded-lg text-[color:var(--mochi-text-sub)] hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl border border-[color:var(--mochi-border)] bg-gradient-to-b from-slate-900 to-[#090b10] overflow-hidden">
              <Suspense fallback={<div className="h-64 flex items-center justify-center text-xs text-slate-400">3D...</div>}>
                <AvatarPreviewCanvas colors={avatar || DEFAULT_AVATAR_COLORS} accessories={tryOnAccessories} className="w-full h-64" />
              </Suspense>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-sm font-bold text-amber-500">
                {tryOnItem.price === 0 ? p.themeFree : `${tryOnItem.price} MC`}
              </span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setTryOnItem(null)} className="mochi-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold">{p.shopClosePreview}</button>
                {!ownedItemIds.has(tryOnItem.id) && (
                  <button type="button" onClick={() => { handleBuyClick(tryOnItem); }} className="mochi-btn-primary px-4 py-2 rounded-xl text-xs font-bold">
                    {tryOnItem.price === 0 ? p.shopGetFree : p.shopBuyBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedBuyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[color:var(--mochi-text)]">{p.shopConfirmTitle}</h3>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">
              <span className="font-semibold text-[color:var(--mochi-text)]">{selectedBuyItem.name}</span> —{' '}
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {selectedBuyItem.price === 0 ? p.themeFree : `${selectedBuyItem.price} MC`}
              </span>
            </p>
            {purchaseError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{purchaseError}</span>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setSelectedBuyItem(null)} className="mochi-btn-secondary flex-1 py-2.5 rounded-xl text-xs font-semibold">{p.cancel}</button>
              <button type="button" onClick={() => void handleConfirmPurchase()} disabled={isPurchasing} className="mochi-btn-primary flex-1 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50">
                {isPurchasing ? p.shopPurchasing : p.shopConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      <WalletModal isOpen={isWalletOpen} onClose={() => setIsWalletOpen(false)} token={token || undefined} initialBalance={user?.coins ?? 100} />
    </div>
  );
};
