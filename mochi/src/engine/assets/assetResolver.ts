// Central access-id resolver. Every surface (Studio library, model loader,
// texture set builder, audio bus, Lua `asset.*`) turns an `acc_` id into a URL
// through this one function so a texture named in a script and the same
// texture dropped from the library resolve to identical bytes.
//
// Resolution hits `/api/v1/access/assets/:id`, which enforces owner | public |
// granted. Results are memoised per id; a refused id is remembered for a short
// time so a broken reference does not hammer the API every frame.

const ACCESS_ID_PATTERN = /^acc_[0-9a-f]{20}$/;
const NEGATIVE_TTL_MS = 15_000;

const resolved = new Map<string, string>();
const refused = new Map<string, number>();

export function isAccessId(value: unknown): value is string {
  return typeof value === 'string' && ACCESS_ID_PATTERN.test(value);
}

/** Forget cached resolutions (used by tests and on sign-out). */
export function clearAssetResolverCache(): void {
  resolved.clear();
  refused.clear();
}

export interface ResolveAssetOptions {
  /** Called with the API base when the default client is not available. */
  fetchImpl?: typeof fetch;
  /** Override for the access route base (defaults to same-origin `/api/v1`). */
  baseUrl?: string;
}

/**
 * Resolves `acc_…` to a servable URL. Returns null when the id is malformed,
 * the service refuses it, or the network fails. Never throws.
 */
export async function resolveAssetUrl(
  accessId: string,
  options: ResolveAssetOptions = {}
): Promise<string | null> {
  if (!isAccessId(accessId)) return null;
  const cached = resolved.get(accessId);
  if (cached) return cached;
  const refusedAt = refused.get(accessId);
  if (refusedAt !== undefined && Date.now() - refusedAt < NEGATIVE_TTL_MS) return null;

  const doFetch = options.fetchImpl ?? fetch;
  const base = (options.baseUrl ?? '/api/v1').replace(/\/+$/, '');
  try {
    const response = await doFetch(`${base}/access/assets/${encodeURIComponent(accessId)}`, {
      credentials: 'include'
    });
    if (!response.ok) {
      refused.set(accessId, Date.now());
      return null;
    }
    const body = (await response.json()) as { url?: unknown };
    const url = typeof body.url === 'string' && body.url.length > 0 ? body.url : null;
    if (url) resolved.set(accessId, url);
    else refused.set(accessId, Date.now());
    return url;
  } catch {
    refused.set(accessId, Date.now());
    return null;
  }
}
