// Studio GamePass & Developer Product Manager:
// lists active/paused passes & devproducts, edits/pauses them, and copies Lua MarketplaceService code.

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Code2, Coins, Edit3, Loader2, PauseCircle, PlayCircle, Plus, Rocket, X } from 'lucide-react';
import { billingApi, type GameProduct, type GameProductType } from '../../api/platformM30';
import { buildLuaSnippet, renderProductIcon, StudioProductForm } from './StudioProductForm';

export { buildLuaSnippet, PRODUCT_ICON_OPTIONS, renderProductIcon } from './StudioProductForm';

export interface ManagedGameOption {
  gameId: string;
  slug: string;
  title: string;
}

export interface StudioMonetizationProductsProps {
  games: ManagedGameOption[];
  selectedGameId: string | null;
  onSelectGame?: (gameId: string) => void;
  token: string | null;
  creatorSharePercent?: number;
  onProductsChanged?: () => void;
  onOpenPublish?: () => void;
}

export const StudioMonetizationProducts: React.FC<StudioMonetizationProductsProps> = ({
  games, selectedGameId, onSelectGame, token, creatorSharePercent = 85, onProductsChanged, onOpenPublish
}) => {
  const [products, setProducts] = useState<GameProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [productType, setProductType] = useState<GameProductType>('gamepass');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceCoins, setPriceCoins] = useState('100');
  const [icon, setIcon] = useState<string>('crown');

  const activeGame = games.find((g) => g.gameId === selectedGameId || g.slug === selectedGameId) ?? games[0] ?? null;

  const loadProducts = useCallback(async () => {
    if (!activeGame || !token) { setProducts([]); return; }
    setLoading(true);
    setError(null);
    try {
      const res = await billingApi.manageProducts(activeGame.gameId, token);
      setProducts(Array.isArray(res?.products) ? res.products : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load products');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [activeGame, token]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const resetForm = () => {
    setEditingId(null);
    setProductType('gamepass');
    setName('');
    setDescription('');
    setPriceCoins('100');
    setIcon('crown');
    setShowForm(false);
  };

  const startEdit = (prod: GameProduct) => {
    setEditingId(prod.id);
    setProductType(prod.productType);
    setName(prod.name);
    setDescription(prod.description);
    setPriceCoins(String(prod.priceCoins));
    setIcon(prod.icon || 'sparkles');
    setShowForm(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGame || !token || !name.trim()) return;
    const parsedPrice = Math.max(1, Math.trunc(Number(priceCoins) || 0));
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        const res = await billingApi.updateProduct(editingId, token, {
          name: name.trim(), description: description.trim(), priceCoins: parsedPrice, icon
        });
        setProducts((prev) => prev.map((p) => (p.id === editingId ? res.product : p)));
      } else {
        const res = await billingApi.createProduct(activeGame.gameId, token, {
          productType, name: name.trim(), description: description.trim(), priceCoins: parsedPrice, icon
        });
        setProducts((prev) => [res.product, ...prev]);
      }
      resetForm();
      onProductsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (prod: GameProduct) => {
    if (!token) return;
    setError(null);
    try {
      const res = await billingApi.updateProduct(prod.id, token, { active: !prod.active });
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? res.product : p)));
      onProductsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update product status');
    }
  };

  const handleCopyLua = (prod: GameProduct) => {
    const snippet = buildLuaSnippet(prod);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(snippet).catch(() => {});
    }
    setCopiedId(prod.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === prod.id ? null : cur)), 2000);
  };

  if (!token) {
    return (
      <div className="p-6 rounded-xl bg-studio-panel border border-studio-border text-center space-y-2">
        <Coins className="w-6 h-6 text-studio-accent mx-auto" />
        <p className="text-sm font-semibold text-studio-text">Sign in to manage GamePasses &amp; DevProducts</p>
        <p className="text-xs text-studio-muted">Connect your Mochi creator account to publish items and earn {creatorSharePercent}% net coins.</p>
      </div>
    );
  }

  if (!activeGame) {
    return (
      <div data-testid="monetization-publish-first" className="p-6 rounded-xl bg-studio-panel border border-studio-border text-center space-y-3">
        <Rocket className="w-7 h-7 text-studio-accent mx-auto" />
        <div className="space-y-1">
          <p className="text-sm font-bold text-studio-text">Publish an Experience First</p>
          <p className="text-xs text-studio-muted max-w-md mx-auto">
            GamePasses and Developer Products attach to a published experience on tonnam.online so players can buy them in the store and in-game.
          </p>
        </div>
        {onOpenPublish && (
          <button
            type="button"
            onClick={onOpenPublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-studio-accent text-studio-on-accent text-xs font-bold hover:bg-studio-accent/90"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Open Publish Manager</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div data-testid="studio-monetization-products" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {games.length > 1 && onSelectGame ? (
            <select
              aria-label="Select experience for monetization"
              value={activeGame.gameId}
              onChange={(e) => onSelectGame(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-studio-panel border border-studio-border text-xs font-semibold text-studio-text focus:outline-none focus:border-studio-accent"
            >
              {games.map((g) => <option key={g.gameId} value={g.gameId}>{g.title}</option>)}
            </select>
          ) : (
            <span className="text-xs font-bold text-studio-text px-2.5 py-1 rounded-lg bg-studio-panel border border-studio-border">
              {activeGame.title}
            </span>
          )}
          <span className="text-[11px] text-studio-muted">
            {products.length} {products.length === 1 ? 'item' : 'items'} · {creatorSharePercent}% creator share
          </span>
        </div>

        <button
          type="button"
          data-testid="studio-create-product-toggle"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-studio-accent text-studio-on-accent text-xs font-bold hover:bg-studio-accent/90"
        >
          {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showForm ? 'Cancel' : 'Create Pass / Product'}</span>
        </button>
      </div>

      {showForm && (
        <StudioProductForm
          editingId={editingId} productType={productType} name={name} description={description}
          priceCoins={priceCoins} icon={icon} creatorSharePercent={creatorSharePercent} saving={saving}
          onTypeChange={setProductType} onNameChange={setName} onDescriptionChange={setDescription}
          onPriceChange={setPriceCoins} onIconChange={setIcon} onSubmit={(e) => void handleSubmit(e)}
        />
      )}

      {error && (
        <div className="px-3 py-2 rounded-lg bg-studio-danger/15 border border-studio-danger/40 text-xs text-studio-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-studio-accent" /></div>
      ) : products.length === 0 ? (
        <div className="p-6 rounded-xl bg-studio-panel border border-studio-border text-center space-y-1">
          <p className="text-xs font-semibold text-studio-text">No GamePasses or Developer Products yet</p>
          <p className="text-[11px] text-studio-muted">Click Create Pass / Product above to start earning Mochi Coins from this experience.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {products.map((prod) => (
            <div
              key={prod.id}
              data-testid={`studio-product-card-${prod.id}`}
              className={`p-3.5 rounded-xl bg-studio-panel border space-y-3 ${
                prod.active ? 'border-studio-border' : 'border-studio-border/50 opacity-70'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-studio-accent/15 border border-studio-accent/30 text-studio-accent flex items-center justify-center shrink-0">
                  {renderProductIcon(prod.icon, 'w-4 h-4')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-studio-text truncate">{prod.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border text-[10px] font-semibold uppercase text-studio-muted">
                      {prod.productType === 'gamepass' ? 'GamePass' : 'DevProduct'}
                    </span>
                    {!prod.active && (
                      <span className="px-1.5 py-0.5 rounded bg-studio-warning/15 text-studio-warning text-[10px] font-semibold">Paused</span>
                    )}
                  </div>
                  {prod.description && <p className="text-[11px] text-studio-muted truncate mt-0.5">{prod.description}</p>}
                  <div className="flex items-center gap-3 text-[11px] font-mono text-studio-muted mt-1">
                    <span className="text-studio-accent font-bold">{prod.priceCoins} MC</span>
                    <span>Net {Math.floor((prod.priceCoins * creatorSharePercent) / 100)} MC</span>
                    <span>{prod.salesCount} sold</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-studio-border/60">
                <button
                  type="button"
                  onClick={() => handleCopyLua(prod)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-studio-bg border border-studio-border text-[11px] font-medium text-studio-text hover:border-studio-accent"
                >
                  {copiedId === prod.id ? <Check className="w-3 h-3 text-studio-success" /> : <Code2 className="w-3 h-3 text-studio-accent" />}
                  <span>{copiedId === prod.id ? 'Copied Lua' : 'Copy Lua'}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(prod)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-studio-bg border border-studio-border text-[11px] text-studio-muted hover:text-studio-text"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(prod)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-studio-bg border border-studio-border text-[11px] text-studio-muted hover:text-studio-text"
                  >
                    {prod.active ? <PauseCircle className="w-3 h-3" /> : <PlayCircle className="w-3 h-3 text-studio-success" />}
                    <span>{prod.active ? 'Pause' : 'Resume'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
