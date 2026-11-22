// Installs M30 server-side Lua platform services into the Lua sandbox:
// BillingService (MarketplaceService alias), DataStoreService:GetOrderedDataStore,
// MessagingService, and TeleportService.

import type { LuaInterpreter } from './luaInterpreter';
import { LuaRuntimeError, LuaTable, nativeFn, toJS, type LuaValue } from './luaValues';

export interface ServerPlatformHost {
  ownsGamePass?: (playerId: string, passId: string) => boolean;
  ownedGamePasses?: (playerId: string) => string[];
  promptPurchase?: (playerId: string, productId: string, productType: 'gamepass' | 'devproduct') => void;
  orderedSet?: (storeName: string, key: string, score: number) => void;
  orderedIncrement?: (storeName: string, key: string, delta: number) => number;
  orderedGetSorted?: (storeName: string, ascending: boolean, pageSize: number) => Array<{ key: string; value: number }>;
  publishMessage?: (topic: string, payload: unknown) => void;
  teleportPlayer?: (playerId: string, targetGameId: string, opts: { accessCode?: string; data?: unknown }) => void;
}

function resolvePlayerId(arg: LuaValue | undefined): string {
  if (typeof arg === 'string') return arg;
  if (arg instanceof LuaTable) {
    const id = arg.get('id');
    if (typeof id === 'string') return id;
  }
  return '';
}

function methodArgs(self: LuaTable, args: LuaValue[]): LuaValue[] {
  return args[0] === self ? args.slice(1) : args;
}

export function installServerPlatformServices(
  interpreter: LuaInterpreter,
  host: ServerPlatformHost
): void {
  const messageSubscribers = new Map<string, LuaValue[]>();

  const billing = new LuaTable();
  billing.set('UserOwnsGamePassAsync', nativeFn('BillingService.UserOwnsGamePassAsync', (raw) => {
    const args = methodArgs(billing, raw);
    const pid = resolvePlayerId(args[0]);
    const passId = String(args[1] ?? '');
    if (!pid || !passId) return false;
    return Boolean(host.ownsGamePass?.(pid, passId));
  }));
  billing.set('GetOwnedGamePasses', nativeFn('BillingService.GetOwnedGamePasses', (raw) => {
    const args = methodArgs(billing, raw);
    const pid = resolvePlayerId(args[0]);
    return LuaTable.fromJS(host.ownedGamePasses?.(pid) ?? []);
  }));
  billing.set('PromptGamePassPurchase', nativeFn('BillingService.PromptGamePassPurchase', (raw) => {
    const args = methodArgs(billing, raw);
    const pid = resolvePlayerId(args[0]);
    const passId = String(args[1] ?? '');
    if (pid && passId) host.promptPurchase?.(pid, passId, 'gamepass');
    return null;
  }));
  billing.set('PromptProductPurchase', nativeFn('BillingService.PromptProductPurchase', (raw) => {
    const args = methodArgs(billing, raw);
    const pid = resolvePlayerId(args[0]);
    const productId = String(args[1] ?? '');
    if (pid && productId) host.promptPurchase?.(pid, productId, 'devproduct');
    return null;
  }));
  billing.set('OnProductPurchased', nativeFn('BillingService.OnProductPurchased', (raw) => {
    const args = methodArgs(billing, raw);
    const fn = args[0];
    if (fn && typeof fn === 'object' && 'kind' in fn && fn.kind === 'lua') {
      interpreter.lifecycle.add('ProductPurchased', fn);
    }
    return null;
  }));
  interpreter.setGlobal('BillingService', billing);
  interpreter.setGlobal('MarketplaceService', billing);

  const dataStoreService = new LuaTable();
  dataStoreService.set('GetOrderedDataStore', nativeFn('DataStoreService.GetOrderedDataStore', (raw) => {
    const args = methodArgs(dataStoreService, raw);
    const storeName = String(args[0] ?? 'global');
    const store = new LuaTable();
    store.set('SetAsync', nativeFn('OrderedDataStore.SetAsync', (r) => {
      const a = methodArgs(store, r);
      const key = String(a[0] ?? '');
      const val = Math.trunc(Number(a[1] ?? 0));
      if (!key) throw new LuaRuntimeError('OrderedDataStore key is required');
      host.orderedSet?.(storeName, key, val);
      return val;
    }));
    store.set('IncrementAsync', nativeFn('OrderedDataStore.IncrementAsync', (r) => {
      const a = methodArgs(store, r);
      const key = String(a[0] ?? '');
      const delta = Math.trunc(Number(a[1] ?? 1));
      if (!key) throw new LuaRuntimeError('OrderedDataStore key is required');
      return host.orderedIncrement?.(storeName, key, delta) ?? delta;
    }));
    store.set('GetSortedAsync', nativeFn('OrderedDataStore.GetSortedAsync', (r) => {
      const a = methodArgs(store, r);
      const asc = Boolean(a[0]);
      const pageSize = Math.max(1, Math.min(100, Math.trunc(Number(a[1] ?? 25)) || 25));
      const entries = host.orderedGetSorted?.(storeName, asc, pageSize) ?? [];
      return LuaTable.fromJS(entries);
    }));
    return store;
  }));
  interpreter.setGlobal('DataStoreService', dataStoreService);

  const messaging = new LuaTable();
  messaging.set('SubscribeAsync', nativeFn('MessagingService.SubscribeAsync', (raw) => {
    const args = methodArgs(messaging, raw);
    const topic = String(args[0] ?? '');
    const fn = args[1];
    if (!topic || !fn) return null;
    const list = messageSubscribers.get(topic) ?? [];
    list.push(fn);
    messageSubscribers.set(topic, list);
    return null;
  }));
  messaging.set('PublishAsync', nativeFn('MessagingService.PublishAsync', (raw) => {
    const args = methodArgs(messaging, raw);
    const topic = String(args[0] ?? '');
    const data = toJS(args[1] ?? null);
    if (!topic) return null;
    host.publishMessage?.(topic, data);
    const list = messageSubscribers.get(topic) ?? [];
    const payloadVal = LuaTable.fromJS({ Data: data, Sent: Date.now() });
    for (const fn of list) {
      if (fn && typeof fn === 'object' && 'kind' in fn) {
        interpreter.invoke(fn, [payloadVal], `MessagingService(${topic})`);
      }
    }
    return null;
  }));
  interpreter.setGlobal('MessagingService', messaging);

  const teleport = new LuaTable();
  teleport.set('Teleport', nativeFn('TeleportService.Teleport', (raw) => {
    const args = methodArgs(teleport, raw);
    const targetGameId = String(args[0] ?? '');
    const pid = resolvePlayerId(args[1]);
    if (targetGameId && pid) host.teleportPlayer?.(pid, targetGameId, { data: toJS(args[2] ?? null) });
    return null;
  }));
  teleport.set('TeleportToPrivateServer', nativeFn('TeleportService.TeleportToPrivateServer', (raw) => {
    const args = methodArgs(teleport, raw);
    const targetGameId = String(args[0] ?? '');
    const accessCode = String(args[1] ?? '');
    const pid = resolvePlayerId(args[2]);
    if (targetGameId && accessCode && pid) {
      host.teleportPlayer?.(pid, targetGameId, { accessCode, data: toJS(args[3] ?? null) });
    }
    return null;
  }));
  interpreter.setGlobal('TeleportService', teleport);
}
