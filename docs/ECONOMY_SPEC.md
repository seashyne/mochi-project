# Mochi Economy Specification (Developer & Operations Reference)

> Last updated: 2026-12-20
> Companion report: [ECONOMY_SYSTEM_REPORT.md](ECONOMY_SYSTEM_REPORT.md)
> Migrations: `mochi-cloud/migrations/0049_economy_phase1.sql`, `0050_economy_phase2_3.sql`

---

## 1. Fee Schedule & DevEx Constants

Single source of truth: `mochi-cloud/src/services/economyPolicy.ts` and `paymentProviders.ts`.

| Source (`EconomyRevenueSource`) | Creator Share | Platform Cut | Basis Points |
| --- | ---: | ---: | ---: |
| `gamepass` | 85% | 15% | `8500` / `1500` |
| `devproduct` | 85% | 15% | `8500` / `1500` |
| `private_server` | 85% | 15% | `8500` / `1500` |
| `marketplace_asset` | 85% | 15% | `8500` / `1500` |
| `shop_ugc` | 80% | 20% | `8000` / `2000` |

- Floor rule: `MIN_PLATFORM_CUT_BPS = 1500` (15%). Integer `Math.floor((cashUsed * bps) / 10000)` ensures platform fee is always >= 15%.
- Recommendation for UI pricing validation: minimum item price `>= 10 MC` to avoid steep floor-rounding cuts on tiny prices (`1 MC` -> 0 creator / 1 fee).
- DevEx payout rates:
  - USD (`paypal`): `CREATOR_USD_CENTS_PER_COIN = 0.45` (`1,000 MC = $4.50`)
  - THB (`promptpay`, `bank`): `CREATOR_THB_SATANG_PER_COIN = 16` (`1,000 MC = 160 THB` fixed, zero FX risk)
- Production minimums (`MIN_PAYOUT_BY_METHOD`): `promptpay = 5,000 MC`, `bank = 10,000 MC`, `paypal = 10,000 MC`.
- Daily payout limit: `DAILY_PAYOUT_LIMIT_COINS` (default `50,000 MC`).

### Authoritative Coin Packs (`COIN_PACKS`)

| Pack ID | Base MC | Bonus MC | Total MC | USD | THB | THB/MC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `pack_400` | 400 | 0 | 400 | $3.99 | 139 | 0.3475 |
| `pack_1000` | 1,000 | 50 | 1,050 | $9.99 | 349 | 0.3324 |
| `pack_2200` | 2,200 | 180 | 2,380 | $19.99 | 699 | 0.2937 |
| `pack_5500` | 5,500 | 600 | 6,100 | $49.99 | 1,749 | 0.2867 |

Mochi Plus subscription (`plusSubscriptionDb.ts`): `149 THB/mo` (`$4.99/mo`), `450 MC` monthly stipend into `purchased_balance` (`idempotencyKey = plus:<provider>:<subId>:<periodEnd>`).

---

## 2. Wallet State Machine & Core Invariants

```mermaid
flowchart LR
    T["Top-Up / Mochi Plus"] --> PB["purchased_balance"]
    G["Welcome / Event / Admin Grant"] --> PR["promo_balance"]
    PB -->|"Buy GamePass / DevProduct / Shop / Asset"| S["settlePurchase()"]
    PR -->|"Buy (non-cashable burn)"| B["0 earned minted"]
    S -->|"80-85% cashUsed"| EP["earned_pending (14d escrow)"]
    S -->|"15-20% cashUsed"| PF["platform_revenue_ledger"]
    EP -->|"Cron every 6h"| EB["earned_balance"]
    EP -.->|"Refund / Dispute"| RV["reversed"]
    EB -->|"DevEx (KYC + min + cap)"| PO["PromptPay / Bank / PayPal"]
    PB -.->|"Refund shortfall"| FZ["frozen_balance (blocks spend & payout)"]
```

Hard invariants enforced in `walletDb.ts` and `walletEarnedOps.ts`:
1. Debit priority: `purchased_balance` -> `promo_balance` -> `earned_balance`.
2. `promo_balance` never mints `earned_pending` or `earned_balance`.
3. `debitCoins` uses conditional atomic SQL (`WHERE user_id = ? AND balance >= ?`) and verifies `meta.changes`.
4. `creditCoins` inserts the `coin_ledger` row (with `UNIQUE idempotency_key`) **before** updating `wallets` so duplicate calls cannot double-credit.
5. Any wallet with `frozen_balance > 0` is blocked from both `debitCoins` and `debitEarnedCoins` until resolved.
6. `users.coins` is kept synced strictly via `walletDb` (including admin adjustments, which write `admin_adjustment` entries to `coin_ledger` as `promo`).

---

## 3. Database Tables (D1 SQLite)

| Table | Migration | Purpose |
| --- | --- | --- |
| `wallets` | `0010`, `0049`, `0050` | `balance`, `promo_balance`, `purchased_balance`, `earned_balance`, `earned_pending`, `frozen_balance` |
| `coin_ledger` | `0010`, `0049` | Immutable audit entries (`bucket`, `entry_type`, `idempotency_key`, `tx_group_id`, `counterparty_id`) |
| `platform_revenue_ledger` | `0049` | Platform fee, promo burned, cash used, and creator share per sale |
| `creator_escrow_entries` | `0050` | 14-day pending creator earnings released by Worker Cron |
| `game_revenue_splits` | `0050` | Co-creator / M39 group split bps (`SUM = 10000`) |
| `game_product_purchases` | `0026`, `0050` | GamePass entitlements & DevProduct `delivery_status` (`pending`/`granted`/`failed`) |
| `marketplace_purchases` | `0034`, `0049` | Studio asset purchase ledger including `creator_payout`, `platform_fee`, `promo_used`, `cash_used` |
| `coin_topup_orders` | `0029` | Top-up checkout orders and status (`pending`/`paid`/`failed`/`refunded`) |
| `payment_webhook_events` | `0050` | Replay protection (`UNIQUE(provider, event_id)`) and SHA-256 payload hash |
| `creator_payout_requests` | `0029`, `0050` | DevEx requests with locked `payout_thb_satang` & `fx_rate_satang_per_usd` |
| `creator_kyc_profiles` | `0050` | Masked legal name, tax country, and last 4 ID digits (never raw PII documents) |
| `mochi_plus_subscriptions` | `0050` | Webhook-driven subscription status and monthly coin stipend tracking |

---

## 4. Webhook Contract (`POST /api/v1/payments/webhook/:provider`)

Signature header: `Stripe-Signature: t=<unix>,v1=<hex>` or `X-Mochi-Signature: <hex>` (HMAC-SHA256 over raw body using `STRIPE_WEBHOOK_SECRET` / `PAYMENT_WEBHOOK_SECRET`).

Supported `eventType` values:
- `payment.succeeded` (default): `{ eventId, eventType, orderId?, providerRef? }` -> fulfills order once into `purchased_balance`.
- `payment.refunded` / `payment.disputed`: `{ eventId, eventType, orderId?, providerRef?, reason? }` -> claws back `purchased_balance`, freezes shortfall into `frozen_balance`, and reverses pending escrow entries tied to the buyer.
- `subscription.activated` / `subscription.renewed` / `subscription.cancelled`: `{ eventId, eventType, userId, subscriptionId, periodEnd? }` -> updates `mochi_plus_subscriptions` and idempotently grants `450 MC` when active.

Duplicate `eventId` for the same provider returns `200 { success: true, duplicate: true }` with no side effects.

---

## 5. REST Endpoints Reference

| Scope | Method | Path | Notes |
| --- | --- | --- | --- |
| Public | `GET` | `/api/v1/economy/policy` | Cuts, packs, DevEx rates, FX, minimums, Mochi Plus price |
| Public | `GET` | `/api/v1/payments/packs` | Packs, `creatorShareBps`, `providers` flags |
| Auth | `GET` | `/api/v1/economy/escrow` | Creator's pending/released/reversed escrow entries |
| Auth | `GET`/`POST` | `/api/v1/economy/kyc` | Masked KYC status / submission |
| Auth | `GET`/`PUT` | `/api/v1/economy/games/:id/splits` | Owner/admin group splits (`SUM = 10000 bps`) |
| Auth | `GET` | `/api/v1/economy/games/:id/receipts/pending` | Pending DevProduct receipts (`ProcessReceipt`) |
| Auth | `POST` | `/api/v1/economy/receipts/:receiptId/ack` | Idempotent delivery acknowledgment |
| Auth | `POST` | `/api/v1/payments/checkout` | Creates pending top-up order (`sandbox` blocked in prod) |
| Auth | `GET`/`POST` | `/api/v1/payments/payouts` | DevEx payout request (KYC + min + daily cap in prod) |
| Admin | `GET` | `/api/v1/admin/economy/summary` | Platform totals, by-source breakdown, pending escrow/payouts |
| Admin | `POST` | `/api/v1/admin/economy/escrow/release` | Manual trigger for matured escrow release |
| Admin | `GET`/`POST` | `/api/v1/admin/economy/kyc` / `:userId/review` | Creator KYC verification queue |
| Admin | `POST` | `/api/v1/admin/economy/orders/:orderId/refund` | Refund / chargeback clawback with audit log |

---

## 6. Environment Configuration & Mock Isolation

Production config (`mochi-cloud/wrangler.jsonc`):
- `ENVIRONMENT`: `"production"` (blocks `sandbox` top-ups with `403` and free Mochi Plus toggle with `402`).
- `ESCROW_HOLD_DAYS`: `"14"` (Worker Cron `"0 */6 * * *"` invokes `releaseMatureEscrow(env.DB)`).
- `DEVEX_KYC_REQUIRED`: `"true"`.
- `USD_TO_THB_RATE`: `"35.00"`.
- Secrets (set via `wrangler secret put`): `PAYMENT_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`.
- Optional override (never set in production): `PAYMENT_SANDBOX_ENABLED`, `DAILY_PAYOUT_LIMIT_COINS`.

Test isolation:
- All mock databases (`mockDb.ts`, `mockDbShop.ts`, `mockDbAdmin.ts`) and `sqliteD1Harness.ts` live strictly inside `mochi-cloud/tests/` and are never imported by `mochi/src/` or `mochi-cloud/src/`.
- Self-hosted currency and brand icons from `access/icon/` live in `mochi/public/icons/` (`coin-64.png`, `coin.png`, `mochi-icon.png`, `mochi-icon-192.png`, `mochi-icon-512.png`) and render via `mochi/src/components/common/CoinIcon.tsx`.

---

## 7. Go-Live Checklist

1. Apply D1 migrations `0049_economy_phase1.sql` and `0050_economy_phase2_3.sql` to `mochi-db`.
2. Configure Worker secrets (`PAYMENT_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`) and connect live Stripe Checkout / PromptPay QR merchant APIs.
3. Verify `PAYMENT_SANDBOX_ENABLED` is unset, `ESCROW_HOLD_DAYS="14"`, and `DEVEX_KYC_REQUIRED="true"` in production.
4. Build separate mobile IAP SKUs (`-25% MC`) before launching on App Store / Google Play.
5. Complete Thai legal/tax review: VAT registration (> 1.8M THB/yr), WHT 3% / 50 Tawi for DevEx payouts, BOT e-Money closed-loop confirmation, and PDPA consent for KYC data.
6. Replace legacy `?? 100` display fallbacks in `MochiNavbar.tsx`, `SidebarHeader.tsx`, and `WalletModal.tsx` with `?? 0` if desired.
