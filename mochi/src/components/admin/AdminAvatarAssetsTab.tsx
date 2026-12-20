// Admin Portal tab for reviewing wearable assets and taking items down without a deploy.

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  adminAvatarAssetsApi,
  type AdminAssetStatus,
  type AdminAvatarAsset,
  type AdminAvatarAssetsApi
} from '../../api/adminAssets';
import { badgeClass, statusLabel } from './AdminAvatarAssetsTab.helpers';

export interface AdminAvatarAssetsTabProps {
  api?: AdminAvatarAssetsApi;
  onAssetsChanged?: () => void;
}

type StatusFilter = AdminAssetStatus | 'all';
const PAGE_LIMIT = 15;
const SLOTS = ['hat', 'shirt', 'hair', 'face', 'back', 'pants', 'emote'] as const;

export const AdminAvatarAssetsTab: React.FC<AdminAvatarAssetsTabProps> = ({
  api = adminAvatarAssetsApi,
  onAssetsChanged
}) => {
  const { t } = useI18n();
  const copy = t.admin;
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [slotFilter, setSlotFilter] = useState<string>('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminAvatarAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.list({
        status: statusFilter,
        slot: slotFilter || undefined,
        query: debouncedQuery,
        page,
        limit: PAGE_LIMIT
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : copy.assetLoadFailed);
    } finally {
      setIsLoading(false);
    }
  }, [api, statusFilter, slotFilter, debouncedQuery, page, copy.assetLoadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (asset: AdminAvatarAsset, status: AdminAssetStatus, reason?: string) => {
    setBusyId(asset.assetId);
    setError(null);
    try {
      const res = await api.setStatus(asset.assetId, status, reason);
      setItems((prev) => prev.map((item) => (item.assetId === asset.assetId ? res.asset : item)));
      setBlockingId(null);
      setBlockReason('');
      onAssetsChanged?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : copy.assetUpdateFailed);
    } finally {
      setBusyId(null);
    }
  };

  const confirmBlock = async (asset: AdminAvatarAsset) => {
    const reason = blockReason.trim();
    if (!reason) {
      setError(copy.assetBlockedReasonRequired);
      return;
    }
    await changeStatus(asset, 'blocked', reason);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="rounded-2xl bg-[var(--mochi-panel)] backdrop-blur-md border border-[color:var(--mochi-border)] overflow-hidden shadow-sm" data-testid="admin-avatar-assets">
      <div className="p-4 border-b border-[color:var(--mochi-border)] flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">{copy.assetsTitle}</h2>
          <p className="text-[11px] text-[color:var(--mochi-text-muted)] mt-0.5">{copy.assetsSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'active', 'delisted', 'blocked'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => { setStatusFilter(st); setPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  statusFilter === st
                    ? 'bg-tone-accent/20 border-tone-accent/40 text-tone-accent'
                    : 'bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] dark:bg-[var(--mochi-surface)] border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] dark:text-[color:var(--mochi-text-muted)] dark:hover:text-white'
                }`}
              >
                {st === 'all' ? copy.assetStatusAll
                  : st === 'active' ? copy.assetStatusActive
                  : st === 'delisted' ? copy.assetStatusDelisted
                  : copy.assetStatusBlocked}
              </button>
            ))}
          </div>
          <select
            value={slotFilter}
            onChange={(e) => { setSlotFilter(e.target.value); setPage(1); }}
            aria-label={copy.assetSlotAll}
            className="px-3 py-2 rounded-xl bg-tone-bg border border-[color:var(--mochi-border)] text-xs text-[color:var(--mochi-text)]"
          >
            <option value="">{copy.assetSlotAll}</option>
            {SLOTS.map((slot) => (
              <option key={slot} value={slot}>{slot}</option>
            ))}
          </select>
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.assetsSearchPlaceholder}
              className="w-full ps-9 pe-3 py-2 rounded-xl bg-tone-bg border border-[color:var(--mochi-border)] focus:border-tone-accent text-xs text-[color:var(--mochi-text)] placeholder-[color:var(--mochi-text-muted)] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="p-2 rounded-xl bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] dark:bg-[var(--mochi-card)] dark:hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text)] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/20 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-[color:var(--mochi-text-muted)]">{copy.assetEmpty}</div>
        ) : (
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-[color:var(--mochi-border)] text-[11px] uppercase tracking-wider text-[color:var(--mochi-text-muted)] bg-[var(--mochi-surface)]">
                <th className="py-3 px-4 font-semibold">{copy.tabAssets}</th>
                <th className="py-3 px-4 font-semibold">{copy.assetSlotColumn}</th>
                <th className="py-3 px-4 font-semibold">{copy.assetStatusLabel}</th>
                <th className="py-3 px-4 font-semibold text-end">{copy.assetModerationColumn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/[0.06] text-xs">
              {items.map((asset) => {
                const isBusy = busyId === asset.assetId;
                const isConfirming = blockingId === asset.assetId;
                return (
                  <tr key={asset.assetId} className="hover:bg-[var(--mochi-card)] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[color:var(--mochi-text)]">
                        {asset.displayName || asset.assetId}
                      </div>
                      <div className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">
                        {asset.assetId} | {asset.renderType}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[color:var(--mochi-text-muted)]">{asset.slot}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeClass(asset.status)}`}>
                        {statusLabel(asset.status, copy)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end">
                      <div className="inline-flex items-center gap-x-2">
                        {asset.status !== 'active' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void changeStatus(asset, 'active')}
                            className="inline-flex items-center gap-x-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            {copy.assetActionRestore}
                          </button>
                        )}
                        {asset.status !== 'delisted' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void changeStatus(asset, 'delisted')}
                            className="inline-flex items-center gap-x-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            {copy.assetActionDelist}
                          </button>
                        )}
                        {asset.status !== 'blocked' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setBlockingId(isConfirming ? null : asset.assetId);
                              setBlockReason('');
                              setError(null);
                            }}
                            className="inline-flex items-center gap-x-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            {copy.assetActionBlock}
                          </button>
                        )}
                      </div>
                      {isConfirming && (
                        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                          <label className="sr-only" htmlFor={`block-reason-${asset.assetId}`}>
                            {copy.assetBlockedReasonLabel}
                          </label>
                          <input
                            id={`block-reason-${asset.assetId}`}
                            type="text"
                            value={blockReason}
                            onChange={(e) => setBlockReason(e.target.value)}
                            placeholder={copy.assetBlockedReasonPlaceholder}
                            className="w-56 px-2.5 py-1.5 rounded-lg bg-tone-bg border border-rose-500/30 text-xs text-[color:var(--mochi-text)]"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void confirmBlock(asset)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            {copy.assetActionBlock}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="px-4 py-3 border-t border-[color:var(--mochi-border)] flex items-center justify-between text-xs text-[color:var(--mochi-text-muted)]">
        <span className="font-mono">
          {copy.assetPageLabel} {page} / {totalPages}
        </span>
        <div className="flex items-center gap-x-2">
          <button
            type="button"
            aria-label={copy.assetPrevious}
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={copy.assetNext}
            disabled={page >= totalPages || isLoading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminAvatarAssetsTab;
