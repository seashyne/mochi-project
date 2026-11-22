// Client-side Lua M30 service bridges for BillingService (MarketplaceService),
// DataStoreService:GetOrderedDataStore, MessagingService, and TeleportService.

export interface PlatformBridgeCallbacks {
  getGameId: () => string;
  getToken: () => string | null;
  getOwnedPassIds: () => Set<string>;
  getTeleportData: () => unknown;
  onPromptPurchase: (req: { productId: string; productType: 'gamepass' | 'devproduct' }) => void;
  onTeleportRequest: (req: { targetGameId: string; accessCode?: string | null; data?: unknown }) => void;
  onOrderedSet?: (storeName: string, key: string, value: number) => void;
  onOrderedIncrement?: (storeName: string, key: string, delta: number) => void;
  onPublishMessage?: (topic: string, payload: unknown) => void;
}

const TELEPORT_DATA_STORAGE_KEY = 'mochi_pending_teleport_data';

export function writePendingTeleportData(data: unknown): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (data === undefined || data === null) window.sessionStorage.removeItem(TELEPORT_DATA_STORAGE_KEY);
    else window.sessionStorage.setItem(TELEPORT_DATA_STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

export function readPendingTeleportData(): unknown {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(TELEPORT_DATA_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function createClientPlatformServices(
  getBridge?: () => PlatformBridgeCallbacks | undefined
) {
  const bridge = () => getBridge?.();
  const localOrdered = new Map<string, Map<string, number>>();
  const topicListeners = new Map<string, Array<(msg: { Data: unknown; Sent: number }) => void>>();

  const billingService = {
    Name: 'BillingService',
    ClassName: 'BillingService',
    UserOwnsGamePassAsync: (_player: unknown, passId: unknown) =>
      bridge()?.getOwnedPassIds().has(String(passId ?? '')) ?? false,
    PromptGamePassPurchase: (_player: unknown, passId: unknown) => {
      const id = String(passId ?? '').trim();
      if (id) bridge()?.onPromptPurchase({ productId: id, productType: 'gamepass' });
    },
    PromptProductPurchase: (_player: unknown, productId: unknown) => {
      const id = String(productId ?? '').trim();
      if (id) bridge()?.onPromptPurchase({ productId: id, productType: 'devproduct' });
    }
  };

  const dataStoreService = {
    Name: 'DataStoreService',
    ClassName: 'DataStoreService',
    GetOrderedDataStore: (storeName: unknown) => {
      const cleanName = String(storeName ?? 'global');
      if (!localOrdered.has(cleanName)) localOrdered.set(cleanName, new Map());
      const map = localOrdered.get(cleanName)!;
      return {
        SetAsync: (key: unknown, val: unknown) => {
          const cleanKey = String(key ?? '');
          const score = Math.trunc(Number(val ?? 0)) || 0;
          if (!cleanKey) return 0;
          map.set(cleanKey, score);
          bridge()?.onOrderedSet?.(cleanName, cleanKey, score);
          return score;
        },
        IncrementAsync: (key: unknown, delta: unknown) => {
          const cleanKey = String(key ?? '');
          const step = Math.trunc(Number(delta ?? 1)) || 1;
          if (!cleanKey) return 0;
          const next = (map.get(cleanKey) ?? 0) + step;
          map.set(cleanKey, next);
          bridge()?.onOrderedIncrement?.(cleanName, cleanKey, step);
          return next;
        },
        GetSortedAsync: (asc?: unknown, pageSize?: unknown) => {
          const isAsc = Boolean(asc);
          const limit = Math.max(1, Math.min(100, Math.trunc(Number(pageSize ?? 25)) || 25));
          return Array.from(map.entries())
            .map(([key, value]) => ({ key, value }))
            .sort((a, b) => (isAsc ? a.value - b.value : b.value - a.value))
            .slice(0, limit);
        }
      };
    }
  };

  const messagingService = {
    Name: 'MessagingService',
    ClassName: 'MessagingService',
    SubscribeAsync: (topic: unknown, callback: unknown) => {
      const key = String(topic ?? '');
      if (!key || typeof callback !== 'function') return;
      const list = topicListeners.get(key) ?? [];
      list.push(callback as (msg: { Data: unknown; Sent: number }) => void);
      topicListeners.set(key, list);
    },
    PublishAsync: (topic: unknown, payload: unknown) => {
      const key = String(topic ?? '');
      if (!key) return;
      bridge()?.onPublishMessage?.(key, payload);
      const listeners = topicListeners.get(key) ?? [];
      const packet = { Data: payload, Sent: Date.now() };
      for (const fn of listeners) fn(packet);
    }
  };

  const teleportService = {
    Name: 'TeleportService',
    ClassName: 'TeleportService',
    Teleport: (targetGameId: unknown, _player?: unknown, data?: unknown) => {
      const target = String(targetGameId ?? '').trim();
      if (target) bridge()?.onTeleportRequest({ targetGameId: target, data });
    },
    TeleportAsync: (targetGameId: unknown, _players?: unknown, opts?: unknown) => {
      const target = String(targetGameId ?? '').trim();
      const accessCode =
        opts && typeof opts === 'object' && 'ReservedServerAccessCode' in opts
          ? String((opts as { ReservedServerAccessCode?: unknown }).ReservedServerAccessCode ?? '')
          : undefined;
      if (target) bridge()?.onTeleportRequest({ targetGameId: target, accessCode: accessCode || null });
    },
    TeleportToPrivateServer: (targetGameId: unknown, accessCode: unknown, _players?: unknown, data?: unknown) => {
      const target = String(targetGameId ?? '').trim();
      const code = String(accessCode ?? '').trim();
      if (target && code) bridge()?.onTeleportRequest({ targetGameId: target, accessCode: code, data });
    },
    GetLocalPlayerTeleportData: () => bridge()?.getTeleportData() ?? readPendingTeleportData()
  };

  return { billingService, dataStoreService, messagingService, teleportService };
}
