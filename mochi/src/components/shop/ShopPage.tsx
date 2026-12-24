// Mochi Avatar Shop Page with Smart Category Filters, 3D Try-On Modal, and Purchase Dialog

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ShoppingBag, Search, ChevronDown, RefreshCw, Coins, Check, Palette, Upload } from 'lucide-react';
import { ShopItem, CosmeticSlot, InventoryItem } from '../../api/shopTypes';
import { resolveAvatarAccessories } from '../../api/avatars';
import { shopApi } from '../../api/shop';
import { useAuthStore } from '../../store/useAuthStore';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useI18n } from '../../i18n/context';
import { isEquipped, resolveEquippable } from '../../lib/avatarEquip';
import { ShopItemCard } from './ShopItemCard';
import { WalletModal } from './WalletModal';
import { UploadUgcModal } from './UploadUgcModal';
import { ShopActionModals } from './ShopActionModals';
import { AssetReportDialog } from './AssetReportDialog';
import { CommerceTabsBar, type CommerceSection } from './CommerceTabsBar';
import { CATEGORY_KEYS } from './shopCategories';
import { FeaturedShelfContainer } from './FeaturedShelfContainer';

export interface ShopPageProps {
  onOpenAuth?: () => void;
  onOpenThemeStore?: () => void;
  onNavigateTab?: (tab: CommerceSection) => void;
  onCreateOutfit?: () => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({ onOpenAuth, onOpenThemeStore, onNavigateTab, onCreateOutfit }) => {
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
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [tryOnItem, setTryOnItem] = useState<ShopItem | null>(null);
  const [selectedBuyItem, setSelectedBuyItem] = useState<ShopItem | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [reportItem, setReportItem] = useState<ShopItem | null>(null);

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
    const base: Record<string, string> = {
      hatId: avatar?.hatId || '', shirtId: avatar?.shirtId || '',
      hairId: avatar?.hairId || '', faceId: avatar?.faceId || '',
      backId: avatar?.backId || '', pantsId: avatar?.pantsId || ''
    };
    const acc = resolveEquippable(tryOnItem ?? undefined, catalog);
    if (acc && acc.field !== 'emoteIds') base[acc.field] = acc.id;
    return resolveAvatarAccessories(base, catalog);
  }, [avatar, tryOnItem, catalog]);

  const handleReportClick = (item: ShopItem) => {
    setPurchaseError(null);
    setPurchaseNotice(null);
    setReportItem(item);
  };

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
    let patch: Record<string, unknown>;
    if (accessory.field === 'emoteIds') {
      const current = avatar?.emoteIds ?? [];
      patch = { emoteIds: equipped ? current.filter((id) => id !== accessory.id) : [...current.filter((id) => id !== accessory.id), accessory.id].slice(0, 4) };
    } else {
      patch = { [accessory.field]: equipped ? '' : accessory.id };
    }
    const ok = await saveAvatar(patch);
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
      <CommerceTabsBar active="shop" onNavigateTab={onNavigateTab} />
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
            <>
              <button type="button" onClick={() => setIsUploadOpen(true)} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold">
                <Upload className="w-3.5 h-3.5" /> <span>UGC .glb</span>
              </button>
              <button type="button" onClick={() => setIsWalletOpen(true)} className="mochi-chip font-mono text-amber-600 dark:text-amber-300 bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15 transition-colors">
                <Coins className="w-4 h-4 text-amber-500" /> <span>{p.shopWalletBtn}</span>
              </button>
            </>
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

      <FeaturedShelfContainer
        token={token}
        userRole={user?.role}
        copy={t.clothing}
        freeLabel={p.themeFree}
        onCreateOutfit={onCreateOutfit}
      />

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
            <span>{cat.keyName === 'skinSlot' ? t.clothing.skinSlot
              : cat.keyName === 'headDecalSlot' ? t.clothing.headDecalSlot
                : cat.keyName === 'wristSlot' ? t.clothing.wristSlot
                  : cat.keyName === 'waistSlot' ? t.clothing.waistSlot
                        : cat.keyName === 'emotePackSlot' ? t.clothing.emotePackSlot : p[cat.keyName]}</span>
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
          {onCreateOutfit && (
            <button type="button" onClick={onCreateOutfit} data-testid="shop-create-outfit" className="mochi-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold">
              {t.clothing.createFirstItem}
            </button>
          )}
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
                labels={{ owned: p.themeOwned, equip: p.equip, equipped: p.equipped, free: p.themeFree, getFree: p.shopGetFree, buy: p.shopBuyBtn, tryOn: p.shopTryOn3d, report: t.clothing.reportItem }}
                onBuy={handleBuyClick}
                onTryOn={accessory ? setTryOnItem : undefined}
                onEquip={accessory ? handleEquip : undefined}
                onReport={handleReportClick}
              />
            );
          })}
        </div>
      )}

      <ShopActionModals
        avatar={avatar} tryOnItem={tryOnItem} tryOnAccessories={tryOnAccessories}
        ownedTryOn={Boolean(tryOnItem && ownedItemIds.has(tryOnItem.id))}
        selectedBuyItem={selectedBuyItem} isPurchasing={isPurchasing} purchaseError={purchaseError}
        labels={{
          tryOn3d: p.shopTryOn3d, closePreview: p.shopClosePreview, free: p.themeFree, getFree: p.shopGetFree,
          buy: p.shopBuyBtn, confirmTitle: p.shopConfirmTitle, cancel: p.cancel, purchasing: p.shopPurchasing, confirmBtn: p.shopConfirmBtn
        }}
        onCloseTryOn={() => setTryOnItem(null)} onBuyFromTryOn={handleBuyClick}
        onCloseBuy={() => setSelectedBuyItem(null)} onConfirmPurchase={() => void handleConfirmPurchase()}
      />

      <AssetReportDialog
        item={reportItem}
        token={token}
        openAuth={onOpenAuth}
        labels={{
          title: t.clothing.reportTitle, intro: t.clothing.reportIntro, whyLabel: t.clothing.reportWhyLabel,
          whyOptions: { inappropriate: t.clothing.reportWhyInappropriate, stolen_art: t.clothing.reportWhyStolenArt, spam: t.clothing.reportWhySpam, bug: t.clothing.reportWhyBug, other: t.clothing.reportWhyOther },
          detailsLabel: t.clothing.reportDetailsLabel, placeholder: t.clothing.reportDetailsPlaceholder,
          submit: t.clothing.reportSubmit, submitting: t.clothing.reportSubmitting, cancel: t.clothing.reportCancel,
          close: t.clothing.reportClose, signIn: t.clothing.reportSignIn, errorShort: t.clothing.reportErrorShort, errorGeneric: t.clothing.reportErrorGeneric
        }}
        onClose={() => setReportItem(null)}
        onSubmitted={(item) => setPurchaseNotice(`${t.clothing.reportSubmitted} ${item.name}`)}
      />

      <WalletModal isOpen={isWalletOpen} onClose={() => setIsWalletOpen(false)} token={token || undefined} initialBalance={user?.coins ?? 0} onOpenTopupPage={onNavigateTab ? () => onNavigateTab('topup') : undefined} />
      <UploadUgcModal isOpen={isUploadOpen} token={token} onClose={() => setIsUploadOpen(false)} onPublished={() => void fetchShopData()} />
    </div>
  );
};
