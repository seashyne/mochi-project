// The `asset` proxy: scripts name an uploaded file by its stable access id and
// never by URL. `asset.url` resolves through the shared resolver (same cache as
// the Studio library and the model loader) and yields on the script's await.

import { isAccessId, resolveAssetUrl } from '../assets/assetResolver';
import type { RuntimeApiDeps } from './luaNodeApi';

/** A yielded request id, or the Promise itself when the host has no await. */
export type LuaAwaitable<T> = string | Promise<T>;

export interface LuaAssetApi {
  /** True when the string is shaped like an access id (no network call). */
  isAccessId: (value: unknown) => boolean;
  /** Resolves an access id to a URL. Yields; nil when refused. */
  url: (accessId: unknown) => LuaAwaitable<string | null>;
  /** Resolves and reports whether the id is usable. Yields like `url`. */
  exists: (accessId: unknown) => LuaAwaitable<boolean>;
}

/** Routes a Promise through the script's await when the host provides one. */
export function luaAwait<T>(deps: RuntimeApiDeps, work: Promise<T>): LuaAwaitable<T> {
  const schedule = deps.scheduleAwait;
  if (!schedule) return work;
  return schedule(work.then((value) => value));
}

export function createAssetApi(deps: RuntimeApiDeps): LuaAssetApi {
  const resolve = (raw: unknown, label: string): Promise<string | null> => {
    if (!isAccessId(raw)) {
      deps.log('warn', `[asset.${label}] not an access id: ${String(raw ?? 'nil')}`, 'asset');
      return Promise.resolve(null);
    }
    return resolveAssetUrl(raw).then((url) => {
      if (!url) deps.log('warn', `[asset.${label}] could not resolve ${raw}`, 'asset');
      return url;
    });
  };
  return {
    isAccessId: (value) => isAccessId(value),
    url: (accessId) => luaAwait(deps, resolve(accessId, 'url')),
    exists: (accessId) => luaAwait(deps, resolve(accessId, 'exists').then((url) => url !== null))
  };
}
