// M30 GamePasses & Developer Products storefront inside /games/:id.

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Crown, Gem, Loader2, Plus, Rocket, Shield, Sparkles, Zap } from 'lucide-react';
import { CoinIcon } from '../common/CoinIcon';
import { billingApi, type GameProduct, type GameProductType } from '../../api/platformM30';
import type { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';

const PASS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  crown: Crown,
  sparkles: Sparkles,
  zap: Zap,
  shield: Shield,
  gem: Gem,
  rocket: Rocket
};

function ProductBadgeIcon({ icon, className = 'w-4 h-4' }: { icon?: string; className?: string }) {
  const Icon = PASS_ICONS[icon || 'sparkles'] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}

export interface GamePassesSectionProps {
  game: GameSummary;
  onRequireAuth?: () => void;
}

export const GamePassesSection: React.FC<GamePassesSectionProps> = ({ game, onRequireAuth }) => {
  const { t } = useI18n();
  const p = t.pages;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [products, setProducts] = useState<GameProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newType, setNewType] = useState<GameProductType>('gamepass');
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('50');
  const [newDesc, setNewDesc] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await billingApi.listProducts(game.id, token);
      if (Array.isArray(res?.products)) setProducts(res.products);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, [game.id, token]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleBuy = async (prod: GameProduct) => {
    if (!token) { onRequireAuth?.(); return; }
    setBuyingId(prod.id);
    setErrorMsg(null);
    try {
      const res = await billingApi.buyProduct(prod.id, token);
      updateUser({ coins: res.balance });
      setProducts((prev) =>
        prev.map((item) =>
          item.id === prod.id
            ? { ...item, salesCount: item.salesCount + 1, owned: prod.productType === 'gamepass' ? true : item.owned }
            : item
        )
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setBuyingId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newName.trim()) return;
    setErrorMsg(null);
    try {
      const created = await billingApi.createProduct(game.id, token, {
        productType: newType,
        name: newName.trim(),
        description: newDesc.trim(),
        priceCoins: Number(newPrice) || 25
      });
      setProducts((prev) => [created.product, ...prev]);
      setNewName('');
      setNewDesc('');
      setShowCreate(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create product');
    }
  };

  const isCreator = Boolean(user && (user.id === game.creatorId || user.role === 'admin'));

  return (
    <div className="space-y-4">
      {isCreator && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{p.gameCreatePass}</span>
          </button>
        </div>
      )}

      {showCreate && isCreator && (
        <form onSubmit={(e) => void handleCreate(e)} className="mochi-card-soft space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={newType} onChange={(e) => setNewType(e.target.value as GameProductType)} className="mochi-input text-xs">
              <option value="gamepass">GamePass</option>
              <option value="devproduct">DevProduct</option>
            </select>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" required className="mochi-input text-xs" />
            <input type="number" min={1} value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Coins" required className="mochi-input text-xs" />
          </div>
          <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Description" className="mochi-input w-full text-xs" />
          <div className="flex justify-end">
            <button type="submit" className="mochi-btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">
              {p.gameCreatePass}
            </button>
          </div>
        </form>
      )}

      {errorMsg && <p className="text-xs font-semibold text-rose-400">{errorMsg}</p>}

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-tone-accent" /></div>
      ) : products.length === 0 ? (
        <div className="mochi-card-soft text-center py-8 text-xs text-[color:var(--mochi-text-sub)]">
          {p.gamePassesEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {products.map((prod) => (
            <div key={prod.id} className="mochi-card-soft flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[var(--mochi-surface-2)] border border-[color:var(--mochi-border)] text-amber-400 flex items-center justify-center shrink-0">
                  <ProductBadgeIcon icon={prod.icon} className="w-4 h-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-[color:var(--mochi-text)] truncate">{prod.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--mochi-surface-2)] text-[10px] font-bold uppercase text-[color:var(--mochi-text-muted)]">
                      {prod.productType === 'gamepass' ? 'GamePass' : 'DevProduct'}
                    </span>
                    {prod.salesCount > 0 && (
                      <span className="text-[10px] font-mono text-[color:var(--mochi-text-muted)]">
                        {prod.salesCount} sold
                      </span>
                    )}
                  </div>
                  {prod.description && <p className="text-xs text-[color:var(--mochi-text-sub)] truncate">{prod.description}</p>}
                </div>
              </div>

              {prod.owned ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 text-xs font-bold shrink-0">
                  <Check className="w-3.5 h-3.5" /> {p.gamePassOwned}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={buyingId === prod.id}
                  onClick={() => void handleBuy(prod)}
                  className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shrink-0"
                >
                  <CoinIcon className="w-4 h-4" />
                  <span>{p.gamePassBuy} {prod.priceCoins} MC</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
