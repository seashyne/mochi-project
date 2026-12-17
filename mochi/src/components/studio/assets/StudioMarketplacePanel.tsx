// Studio marketplace panel: browse active listings, insert a model into the
// scene by its access id (after buying, the grant makes it readable), and
// show the creator's storage/upload quota in the same place.

import React, { useCallback, useEffect, useState } from 'react';
import { Coins, Download, Search, Store } from 'lucide-react';
import { marketplaceApi, type MarketplaceListing, type MarketplaceQuota } from '@/api/marketplace';
import { assetLibraryApi, type AccessKeyRecord } from '@/api/assetLibrary';
import { resolveAssetUrl } from '@/engine/assets/assetResolver';
import { createModelObjectFromLibrary } from '@/engine/studio/modelObject';
import type { StudioObject } from '@/engine/studio/types';

export interface StudioMarketplacePanelProps {
  token: string | null;
  onAddObject: (type: 'model', preset?: StudioObject) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

const LICENSE_LABEL: Record<MarketplaceListing['license'], string> = {
  cc0: 'CC0',
  'mochi-free': 'Free',
  paid: 'Paid'
};

export interface InsertListingDeps {
  sessionToken: string | null;
  listAccessKeys: (token: string) => Promise<{ keys: AccessKeyRecord[] }>;
  buy: (listingId: string, token: string) => Promise<boolean>;
  recordUse: (listingId: string) => Promise<void>;
  resolve: (accessId: string) => Promise<string | null>;
}

export interface InsertListingResult {
  ok: boolean;
  reason?: 'purchase' | 'access-id' | 'url';
}

/**
 * Insert flow shared by the panel and tests: record the use, ensure the buyer
 * holds a read grant (buying when needed), resolve the access id to a URL and
 * hand the preset to the scene.
 */
export async function insertListingModel(
  listing: Pick<MarketplaceListing, 'id' | 'fileId' | 'title'>,
  deps: InsertListingDeps,
  onAddObject: (type: 'model', preset?: StudioObject) => void
): Promise<InsertListingResult> {
  await deps.recordUse(listing.id);
  const first = deps.sessionToken ? await deps.listAccessKeys(deps.sessionToken) : { keys: [] as AccessKeyRecord[] };
  let accessId = first.keys.find((k) => k.fileId === listing.fileId && k.status === 'ready')?.accessId ?? '';
  if (!accessId && deps.sessionToken) {
    const bought = await deps.buy(listing.id, deps.sessionToken);
    if (!bought) return { ok: false, reason: 'purchase' };
    const after = await deps.listAccessKeys(deps.sessionToken);
    accessId = after.keys.find((k) => k.fileId === listing.fileId && k.status === 'ready')?.accessId ?? '';
  }
  if (!accessId) return { ok: false, reason: 'access-id' };
  const url = await deps.resolve(accessId);
  if (!url) return { ok: false, reason: 'url' };
  onAddObject('model', createModelObjectFromLibrary({
    fileId: listing.fileId,
    name: listing.title,
    accessId,
    resolvedUrl: url
  }));
  return { ok: true };
}

export const StudioMarketplacePanel: React.FC<StudioMarketplacePanelProps> = ({ token, onAddObject }) => {
  const [items, setItems] = useState<MarketplaceListing[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [quota, setQuota] = useState<MarketplaceQuota | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(
    (q: string) => {
      setLoading(true);
      marketplaceApi
        .list({ q: q.trim() || undefined })
        .then((list) => setItems(list))
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    },
    []
  );

  useEffect(() => {
    refresh('');
  }, [refresh]);

  useEffect(() => {
    if (!token) return;
    void marketplaceApi.quota(token).then(setQuota).catch(() => setQuota(null));
  }, [token]);

  const insert = async (listing: MarketplaceListing) => {
    setBusyId(listing.id);
    setNotice(null);
    try {
      const result = await insertListingModel(
        listing,
        {
          sessionToken: token,
          listAccessKeys: (t) => assetLibraryApi.listAccessKeys(t),
          buy: (id, t) => marketplaceApi.buy(id, t),
          recordUse: (id) => marketplaceApi.recordUse(id),
          resolve: (id) => resolveAssetUrl(id)
        },
        onAddObject
      );
      if (!result.ok) {
        setNotice(
          result.reason === 'purchase'
            ? 'Purchase failed (not enough coins, or already owned).'
            : result.reason === 'access-id'
              ? 'Access id is not available for this listing yet.'
              : 'Could not resolve the asset URL.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-marketplace-panel">
      <div className="flex items-center gap-2">
        <Store className="w-4 h-4 text-studio-accent shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') refresh(query);
          }}
          placeholder="Search marketplace"
          className="flex-1 min-w-0 px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-surface border border-studio-border text-[var(--studio-text-sm)] text-studio-text placeholder:text-studio-muted focus:outline-none focus:border-studio-accent/60"
        />
        <button
          type="button"
          onClick={() => refresh(query)}
          title="Search"
          className="p-1.5 rounded-[var(--studio-radius-control)] text-studio-muted hover:text-studio-text hover:bg-studio-card"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </div>

      {quota && (
        <div className="flex items-center gap-2 px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-surface border border-studio-border text-[var(--studio-text-xs)] text-studio-muted">
          <Coins className="w-3 h-3 text-studio-accent" />
          <span className="truncate">
            Storage {formatBytes(quota.storageBytesUsed)} / {formatBytes(quota.storageBytesLimit)} · uploads today {quota.uploadsToday}/{quota.uploadsPerDay}
          </span>
        </div>
      )}

      {notice && (
        <div className="px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-surface border border-studio-danger/40 text-[var(--studio-text-xs)] text-studio-danger">
          {notice}
        </div>
      )}

      {loading && <div className="text-[var(--studio-text-xs)] text-studio-muted">Loading...</div>}

      <ul className="flex flex-col gap-1">
        {items.map((listing) => (
          <li
            key={listing.id}
            className="flex items-center gap-2 px-2 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-surface border border-studio-border hover:border-studio-accent/40"
            data-testid="marketplace-listing"
          >
            <div className="flex-1 min-w-0">
              <div className="text-[var(--studio-text-sm)] text-studio-text truncate">{listing.title}</div>
              <div className="text-[10px] font-mono text-studio-muted truncate">
                {LICENSE_LABEL[listing.license]} · {listing.kind} · used {listing.usesCount}x
                {listing.priceCoins > 0 ? ` · ${listing.priceCoins} coins` : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={busyId === listing.id}
              onClick={() => void insert(listing)}
              title="Insert into scene"
              className="p-1.5 rounded-[var(--studio-radius-control)] text-studio-muted hover:text-studio-text hover:bg-studio-card disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
        {!loading && items.length === 0 && (
          <li className="text-[var(--studio-text-xs)] text-studio-muted px-1">No listings yet.</li>
        )}
      </ul>
    </div>
  );
};
