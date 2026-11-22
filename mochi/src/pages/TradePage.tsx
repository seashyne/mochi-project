// Trade page: modern 2-column D1 inventory trade workspace with styled selectors and offer ledger

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Check, ChevronDown, Loader2, Package, Users, X } from 'lucide-react';
import { PageHeader } from '../components/pages/PageHeader';
import { PageEmpty } from '../components/pages/PageEmpty';
import { ShopItemThumbnail } from '../components/shop/ShopItemThumbnail';
import { useI18n } from '../i18n/context';
import { useInventory } from '../hooks/useInventory';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore, TradeStatus } from '../store/useSocialStore';

export interface TradePageProps {
  onGoShop?: () => void;
  onOpenFriends?: () => void;
}

const STATUS_STYLES: Record<TradeStatus, string> = {
  open: 'mochi-chip',
  completed: 'mochi-chip text-emerald-500 border-emerald-500/35 bg-emerald-500/10',
  cancelled: 'mochi-chip-muted mochi-chip'
};

export const TradePage: React.FC<TradePageProps> = ({ onGoShop, onOpenFriends }) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((state) => state.token);
  const { items, refresh: refreshInventory } = useInventory();
  const friends = useSocialStore((state) => state.friends);
  const offers = useSocialStore((state) => state.offers);
  const syncFromCloud = useSocialStore((state) => state.syncFromCloud);
  const createCloudOffer = useSocialStore((state) => state.createCloudOffer);
  const acceptCloudOffer = useSocialStore((state) => state.acceptCloudOffer);
  const cancelCloudOffer = useSocialStore((state) => state.cancelCloudOffer);
  const createLocalOffer = useSocialStore((state) => state.createOffer);

  const [itemId, setItemId] = useState('');
  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [note, setNote] = useState('');
  const [offerFilter, setOfferFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [tradeError, setTradeError] = useState<string | null>(null);

  useEffect(() => {
    if (token) void syncFromCloud(token);
  }, [token, syncFromCloud]);

  const selectedEntry = useMemo(
    () => items.find((entry) => entry.itemId === itemId) ?? null,
    [items, itemId]
  );

  const visibleOffers = useMemo(() => {
    if (offerFilter === 'incoming') return offers.filter((o) => o.isIncoming);
    if (offerFilter === 'outgoing') return offers.filter((o) => !o.isIncoming);
    return offers;
  }, [offers, offerFilter]);

  const statusLabel = (status: TradeStatus) =>
    status === 'completed' ? p.statusCompleted : status === 'cancelled' ? p.statusCancelled : p.statusOpen;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedEntry || !recipientIdentifier.trim() || submitting) return;
    setTradeError(null);

    if (!token) {
      createLocalOffer(selectedEntry.itemId, selectedEntry.item?.name || selectedEntry.itemId, recipientIdentifier, note);
      setItemId('');
      setNote('');
      return;
    }

    setSubmitting(true);
    const res = await createCloudOffer({ itemId: selectedEntry.itemId, recipientIdentifier: recipientIdentifier.trim(), note }, token);
    setSubmitting(false);
    if (!res.ok) {
      setTradeError(res.error || p.friendNotFound);
      return;
    }
    setItemId('');
    setNote('');
  };

  const handleAccept = async (offerId: string) => {
    if (!token) return;
    setTradeError(null);
    const res = await acceptCloudOffer(offerId, token);
    if (!res.ok) setTradeError(res.error || p.inventoryFailed);
    else void refreshInventory();
  };

  return (
    <div className="mochi-page">
      <PageHeader
        title={p.tradeTitle}
        subtitle={p.tradeSubtitle}
        icon={ArrowLeftRight}
        badge={<span className="mochi-chip tabular-nums">{offers.length}</span>}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Create Trade Offer Composer */}
        <form onSubmit={handleCreate} className="lg:col-span-5 mochi-panel space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold text-[color:var(--mochi-text)]">{p.createOffer}</h2>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">{p.tradeHint}</p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trade-item-select" className="block text-xs font-bold text-[color:var(--mochi-text)]">
              {p.tradeItem}
            </label>
            <div className="relative">
              <select
                id="trade-item-select"
                value={itemId}
                onChange={(event) => setItemId(event.target.value)}
                className="mochi-input-soft appearance-none pe-9 cursor-pointer disabled:opacity-50"
                disabled={items.length === 0}
              >
                <option value="">{items.length === 0 ? p.tradeNoInventory : p.tradeItem}</option>
                {items.map((entry) => (
                  <option key={entry.itemId} value={entry.itemId}>
                    {entry.item?.name || entry.itemId}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[color:var(--mochi-text-muted)] pointer-events-none absolute end-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          {selectedEntry && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)]">
              <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-[color:var(--mochi-border)]">
                <ShopItemThumbnail
                  itemId={selectedEntry.item?.assetKey || selectedEntry.itemId}
                  slot={selectedEntry.item?.slot || 'hat'}
                  name={selectedEntry.item?.name || selectedEntry.itemId}
                  size="sm"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[color:var(--mochi-text)] truncate">{selectedEntry.item?.name || selectedEntry.itemId}</p>
                <p className="text-[11px] text-[color:var(--mochi-text-sub)] uppercase">{selectedEntry.item?.slot || 'item'}</p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="trade-recipient-input" className="block text-xs font-bold text-[color:var(--mochi-text)]">
              {p.tradeFriend}
            </label>
            {friends.length > 0 && (
              <div className="relative mb-2">
                <select
                  value={friends.some((f) => (f.username || f.id) === recipientIdentifier) ? recipientIdentifier : ''}
                  onChange={(e) => setRecipientIdentifier(e.target.value)}
                  aria-label={p.friendsTitle}
                  className="mochi-input-soft appearance-none pe-9 cursor-pointer"
                >
                  <option value="">{p.friendsTitle}...</option>
                  {friends.map((friend) => (
                    <option key={friend.id} value={friend.username || friend.id}>
                      {friend.name} {friend.username ? `(@${friend.username})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[color:var(--mochi-text-muted)] pointer-events-none absolute end-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              </div>
            )}
            <input
              id="trade-recipient-input"
              value={recipientIdentifier}
              onChange={(e) => { setRecipientIdentifier(e.target.value); setTradeError(null); }}
              placeholder="@username / #10002"
              className="mochi-input-soft"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trade-note-input" className="block text-xs font-bold text-[color:var(--mochi-text)]">
              {p.tradeNote}
            </label>
            <input
              id="trade-note-input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={p.tradeNotePlaceholder}
              className="mochi-input-soft"
            />
          </div>

          {tradeError && (
            <p role="alert" className="text-xs text-rose-400 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{tradeError}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={!selectedEntry || !recipientIdentifier.trim() || submitting}
              className="mochi-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-45"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowLeftRight className="w-4 h-4" />}
              <span>{p.createOffer}</span>
            </button>
            {items.length === 0 && onGoShop && (
              <button type="button" onClick={onGoShop} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold">
                <Package className="w-3.5 h-3.5" />
                <span>{p.goToShop}</span>
              </button>
            )}
            {friends.length === 0 && onOpenFriends && (
              <button type="button" onClick={onOpenFriends} className="mochi-btn-ghost inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>{p.friendsTitle}</span>
              </button>
            )}
          </div>
        </form>

        {/* Right: Trade Offers Ledger */}
        <section className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'incoming', 'outgoing'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOfferFilter(tab)}
                data-active={offerFilter === tab}
                className="mochi-tab"
              >
                {tab === 'all' ? p.tradeAllFilter : tab === 'incoming' ? p.tradeIncoming : p.tradeOutgoing}
              </button>
            ))}
          </div>

          {visibleOffers.length === 0 ? (
            <PageEmpty icon={ArrowLeftRight} title={p.tradeEmpty} hint={p.tradeHint} />
          ) : (
            <div className="mochi-list">
              {visibleOffers.map((offer) => (
                <div key={offer.id} className="mochi-row justify-between flex-wrap">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] overflow-hidden shrink-0">
                      <ShopItemThumbnail itemId={offer.itemId} slot={offer.slot || 'hat'} name={offer.itemName} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[color:var(--mochi-text)] truncate">
                        {offer.itemName}
                      </p>
                      <p className="text-xs text-[color:var(--mochi-text-sub)] truncate">
                        {offer.isIncoming ? `${p.tradeIncoming}: ${offer.senderName || offer.toName}` : `${p.tradeOutgoing}: ${offer.recipientName || offer.toName}`}
                        {offer.note ? ` · ${offer.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={STATUS_STYLES[offer.status]}>{statusLabel(offer.status)}</span>
                    {offer.status === 'open' && offer.isIncoming && (
                      <button
                        type="button"
                        onClick={() => void handleAccept(offer.id)}
                        className="mochi-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{p.tradeAccept}</span>
                      </button>
                    )}
                    {offer.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => { if (token) void cancelCloudOffer(offer.id, token); }}
                        className="mochi-btn-ghost p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title={p.cancel}
                        aria-label={p.cancel}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : offer.status === 'completed' ? (
                      <Check className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default TradePage;
