// Authoritative Coin Pack catalog, DevEx payout rates, and HMAC-SHA256 webhook verification.

export type PaymentProvider = 'stripe' | 'promptpay' | 'sandbox';
export type PaymentCurrency = 'USD' | 'THB';

export interface CoinPack {
  id: string;
  label: string;
  coins: number;
  bonusCoins: number;
  usdCents: number;
  thbSatang: number;
}

export const COIN_PACKS: readonly CoinPack[] = [
  { id: 'pack_400', label: '400 MC Starter', coins: 400, bonusCoins: 0, usdCents: 499, thbSatang: 17900 },
  { id: 'pack_1000', label: '1,000 MC Explorer', coins: 1000, bonusCoins: 80, usdCents: 999, thbSatang: 34900 },
  { id: 'pack_2200', label: '2,200 MC Builder', coins: 2200, bonusCoins: 250, usdCents: 1999, thbSatang: 69900 },
  { id: 'pack_5500', label: '5,500 MC Pro Studio', coins: 5500, bonusCoins: 800, usdCents: 4999, thbSatang: 169900 }
] as const;

export const MIN_PAYOUT_COINS = 1000;
export const CREATOR_USD_CENTS_PER_COIN = 0.35; // 1,000 MC = $3.50 USD

export function findCoinPack(packId: string): CoinPack | null {
  return COIN_PACKS.find((p) => p.id === packId) ?? null;
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = aHex.trim().toLowerCase();
  const b = bHex.trim().toLowerCase();
  if (!a || a.length !== b.length || !/^[0-9a-f]+$/.test(a)) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies webhook signatures formatted either as raw hex (`X-Mochi-Signature`)
 * or Stripe-style `t=<unix>,v1=<hex>`.
 */
export async function verifyPaymentWebhookSignature(
  secret: string | undefined,
  rawBody: string,
  signatureHeader: string | undefined
): Promise<boolean> {
  if (!secret || !signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  if (trimmed.includes('t=') && trimmed.includes('v1=')) {
    const parts = Object.fromEntries(
      trimmed.split(',').map((seg) => {
        const idx = seg.indexOf('=');
        return idx > 0 ? [seg.slice(0, idx).trim(), seg.slice(idx + 1).trim()] : ['', ''];
      })
    );
    if (!parts.t || !parts.v1) return false;
    const expected = await hmacSha256Hex(secret, `${parts.t}.${rawBody}`);
    return timingSafeHexEqual(expected, parts.v1);
  }
  const cleanHex = trimmed.replace(/^sha256=/i, '');
  const expected = await hmacSha256Hex(secret, rawBody);
  return timingSafeHexEqual(expected, cleanHex);
}

export function maskPayoutDestination(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}
