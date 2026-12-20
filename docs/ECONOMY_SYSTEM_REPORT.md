# รายงานการออกแบบและพัฒนาระบบการเงิน Mochi Economy (Phase 1–3)

> วันที่จัดทำ: 2026-12-20
> ขอบเขต: ออกแบบโมเดลเศรษฐกิจสไตล์ Roblox ที่หักค่าธรรมเนียมน้อยกว่า (≥ 15%), เชื่อมไอคอนจริงจาก `access/icon/`, พัฒนา Backend/Migrations/Tests ครบ Phase 1–3, และตรวจสอบ Stress Test + Security Audit
> เอกสารเทคนิคคู่กัน: [ECONOMY_SPEC.md](ECONOMY_SPEC.md)

---

## 1. สรุปภาพรวม (Executive Summary)

ระบบการเงินของ **Mochi Project** (`tonnam.online` / `studio.tonnam.online`) ถูกออกแบบให้ใช้โครงสร้างคล้าย **Roblox** แต่ **หักส่วนแบ่งแพลตฟอร์มน้อยกว่าทุกตลาด** เพื่อดึงดูดครีเอเตอร์ตั้งแต่ช่วงเติบโต โดยยังคงอัตรากำไรขั้นต้นของแพลตฟอร์มที่ยั่งยืน (~56%–77% บนเว็บก่อนค่าเซิร์ฟเวอร์)

| หมวดรายได้ | Roblox หัก (โดยประมาณ) | Mochi หัก (ขั้นต่ำ ≥ 15%) | ครีเอเตอร์ได้ | Basis Points (`economyPolicy.ts`) |
| --- | ---: | ---: | ---: | ---: |
| **GamePass** | 30% | **15%** | **85%** | `8500` |
| **Developer Product** | 30% | **15%** | **85%** | `8500` |
| **Private Server** | 30% | **15%** | **85%** | `8500` |
| **Studio Creator Marketplace** | ~30% | **15%** | **85%** | `8500` |
| **Avatar Shop UGC** | ~70% | **20%** | **80%** | `8000` |

---

## 2. โครงสร้างสกุลเงินและการไหลของเงิน (Currency Architecture)

ใช้สกุลเงินกลางเดียวคือ **Mochi Coins (MC)** (เงินภายในแต่ละเกมแยกเก็บใน `DataStoreService` ไม่ปนกับ MC) โดยแยกกระเป๋าเป็น 5 สถานะใน `wallets`:

| คอลัมน์ใน `wallets` | ความหมาย | ถอนเงินสด (DevEx) ได้ไหม |
| --- | --- | --- |
| `purchased_balance` | เหรียญที่ซื้อด้วยเงินจริง หรือ stipend รายเดือนของ Mochi Plus | ไม่ได้โดยตรง (เมื่อจ่ายให้ครีเอเตอร์จะสร้าง `earned_pending`) |
| `promo_balance` | โบนัสสมัครใหม่ (`100 MC`), กิจกรรม, และเหรียญที่แอดมินเพิ่มให้ | **ไม่ได้** และ **ไม่สร้างรายได้ `earned` ให้ผู้ขาย** (ตัดช่องโหว่ปั๊มบัญชีหลอกเบิกเงิน) |
| `earned_pending` | รายได้ครีเอเตอร์ที่ติด **Escrow 14 วัน** เพื่อรอตรวจ chargeback/fraud | ยังไม่ได้ จนกว่า Cron จะปล่อย |
| `earned_balance` | รายได้ครีเอเตอร์ที่พ้นระยะ Escrow แล้ว | **ได้** (ตามเงื่อนไข KYC + ขั้นต่ำ + Daily cap) |
| `frozen_balance` | ยอดหนี้/ยอดค้างกรณีผู้ใช้เติมเงินแล้วใช้หมดก่อนเกิด Refund/Chargeback | ถูกกันไว้เพื่อการตรวจสอบ |

**ลำดับการตัดเงินเวลาซื้อของ (`allocateDebitBuckets`):**
`purchased_balance` → `promo_balance` → `earned_balance`
- เมื่อผู้เล่นเติมเงินจริงมาซื้อของ ครีเอเตอร์จะได้รับส่วนแบ่งเต็ม (85%/80%/90%) จากส่วน `purchased_balance`
- หากบัญชีมีแต่โบนัสฟรี (`promo_balance`) ผู้ขายจะยังส่งมอบสินค้าได้ แต่ไม่ได้ `earned_balance` สำหรับถอนเงินสด
- `earned_balance` ถูกตัดเป็นลำดับสุดท้ายเพื่อรักษายอดถอนของครีเอเตอร์

---

## 3. Unit Economics & อัตรา DevEx (Sweet Spot vs Roblox)

อ้างอิงจาก `paymentProviders.ts`:
- **USD DevEx:** `$0.0045/MC` (`1,000 MC = $4.50` เทียบ Roblox `$3.50`)
- **THB DevEx (PromptPay / Bank):** ล็อกคงที่ **`0.16฿/MC`** (`10,000 MC = 1,600฿`) เพื่อปิดความเสี่ยง FX เมื่อบาทอ่อนค่า
- **รวมกับส่วนแบ่งตลาด 85% (หัก 15%):** ครีเอเตอร์รับเงินจริง **`$0.003825` (`0.136฿`) ต่อ MC ที่ขายได้** — มากกว่า Roblox (`$0.00245` / `0.0858฿`) ถึง **+56% ถึง +59%!**

| แพ็ก | MC รวม (รวมโบนัส ≤ 17.5%) | ราคา USD | ราคา THB | THB/MC | ครีเอเตอร์ได้ (85% × 0.16฿) | กำไรสุทธิ PromptPay (หลัง VAT 7% + ค่าโอน) | กำไรสุทธิ Stripe (หลัง VAT 7% + ค่าโอน) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `pack_400` | 400 | $3.99 | 139฿ | 0.3475 | 54.4฿ | ~72.5฿ (52.2%) | ~58.9฿ (42.4%) |
| `pack_1000` | 1,050 | $9.99 | 349฿ | 0.3324 | 142.8฿ | ~175.9฿ (50.4%) | ~157.7฿ (45.2%) |
| `pack_2200` | 2,380 | $19.99 | 699฿ | 0.2937 | 323.7฿ | ~314.2฿ (45.0%) | ~288.6฿ (41.3%) |
| `pack_5500` | 6,100 | $49.99 | 1,749฿ | 0.2867 | 829.6฿ | **+766.3฿ (43.8%)** | **+718.2฿ (41.1%)** |
| **Mochi Plus** | 450/ด. | $4.99 | 149฿ | 0.3311 | 61.2฿ | **+74.8฿ (50.2%)** | **+61.0฿ (40.9%)** |

**ขั้นต่ำการถอน DevEx ใน Production (`MIN_PAYOUT_BY_METHOD`):**
- `promptpay`: `5,000 MC` (`800฿` คงที่ — ค่าโอน 15฿ เหลือแค่ **1.87%**)
- `bank`: `10,000 MC` (`1,600฿` คงที่ — ค่าโอน 15฿ เหลือแค่ **0.94%**)
- `paypal`: `10,000 MC` (`$45.00 USD`)
- ขีดจำกัดต่อวันตั้งต้น: `50,000 MC` (`DAILY_PAYOUT_LIMIT_COINS`)

> **ข้อควรระวังเมื่อขึ้นมือถือ:** App Store / Google Play หัก 15%–30% ให้แยก SKU บนมือถือ (ลด MC ลง ~25%) จะยังคงกำไรสุทธิ **~29.5%** หลังหัก IAP 30% + VAT 7% + DevEx!

---

## 4. ไอคอนจริงจาก `access/icon/`

- แปลง `coin.png` ให้พื้นหลังโปร่งใส และย่อขนาดไฟล์สำหรับเว็บ:
  - `mochi/public/icons/coin-64.png` (5.1 KB), `mochi/public/icons/coin.png` (11 KB)
  - `mochi/public/icons/mochi-icon.png` (4.9 KB), `mochi-icon-192.png` (7.2 KB), `mochi-icon-512.png` (20 KB)
- เชื่อมผ่าน `mochi/src/components/common/CoinIcon.tsx` (`CoinIcon` & `BrandIcon`) ใน:
  - `mochi/index.html`, `mochi/apps/studio/index.html`, `mochi/public/manifest.webmanifest`
  - `MochiNavbar.tsx`, `SidebarHeader.tsx`, `WalletModal.tsx`, `WalletTopupPanel.tsx`, `ShopItemCard.tsx`, `GamePassesSection.tsx`

---

## 5. สิ่งที่พัฒนาครบทั้ง 3 Phase

### Phase 1: Core Safety & Lower-Cut Policy
- Migration `0049_economy_phase1.sql`: ขยาย `wallets`, `coin_ledger` (idempotency + tx_group + bucket + entry_type), สร้าง `platform_revenue_ledger`, และเพิ่มคอลัมน์ส่วนแบ่งบน `marketplace_purchases`
- `economyPolicy.ts`: เกณฑ์ส่วนแบ่ง 85% / 80% / 90% แบบ integer bps + `computeRevenueSplit` + `allocateDebitBuckets`
- `walletDb.ts` & `walletEarnedOps.ts`: Atomic conditional SQL (`WHERE user_id = ? AND balance >= ?`) ป้องกัน double-spend
- `revenueSettlement.ts`: ศูนย์กลางการคิดเงินและบันทึก `platform_revenue_ledger` ร่วมกันทุกตลาด
- แก้บั๊กเดิม: Marketplace จ่ายผู้ขาย 90%, Shop เช็ค `role === 'admin'` จาก DB, Admin ปรับเหรียญผ่าน `coin_ledger`, ปิด Mochi Plus toggle ฟรีใน production (`402`)

### Phase 2: Escrow, Group Splits & `ProcessReceipt`
- Migration `0050_economy_phase2_3.sql`: เพิ่ม `earned_pending`, ตาราง `creator_escrow_entries`, `game_revenue_splits`, และ `delivery_status` บน `game_product_purchases`
- `economyEscrow.ts`: Escrow 14 วัน (`resolveEscrowDays`), ปล่อยยอดอัตโนมัติ (`releaseMatureEscrow`), และย้อนยอดเมื่อเกิด refund/dispute (`reverseEscrowByTxGroup`)
- `revenueSplitsDb.ts`: แบ่งรายได้ทีม/กลุ่ม M39 (`SUM(share_bps) === 10000`) แบบ largest-remainder rounding
- `productReceipts.ts` + `roomPlatformBridge.ts`: `ProcessReceipt` (`pending` → `granted` แบบ idempotent) ป้องกันผู้เล่นหลุดก่อนได้รับ DevProduct
- `routes/shop.ts`: ใน production งาน UGC แบบเสียเงินจะเริ่มที่ `pending_review` เพื่อรอตรวจสอบก่อนวางขาย

### Phase 3: Webhooks, Refunds, KYC, Subscriptions, THB FX & Cron
- `paymentRefunds.ts`: `payment_webhook_events` กัน replay attack ด้วย `UNIQUE(provider, event_id)` + `processTopupRefund` (clawback + `frozen_balance` + escrow reversal)
- `kycDb.ts`: ตาราง `creator_kyc_profiles` เก็บเฉพาะชื่อที่ mask แล้วและเลขท้าย 4 หลัก (`id_last4`) พร้อม admin review & audit log
- `plusSubscriptionDb.ts`: ตาราง `mochi_plus_subscriptions` รองรับ webhook `subscription.activated` / `renewed` / `cancelled` พร้อมแจก `450 MC` รายเดือนแบบ idempotent (`149 THB` / `$4.99`)
- `paymentDb.ts` & `paymentProviders.ts`: ล็อก `payout_thb_satang` + `fx_rate_satang_per_usd` ณ เวลายื่นถอน DevEx
- `routes/payments.ts`: Production KYC gate (`403`), daily payout cap (`429`), ขั้นต่ำตามช่องทางถอน
- `routes/economy.ts` & `routes/adminEconomy.ts`: API สาธารณะ/ครีเอเตอร์ และ API หลังบ้านแอดมินครบวงจร
- Cloudflare Cron (`wrangler.jsonc` `"crons": ["0 */6 * * *"]` + `scheduled` handler ใน `index.ts`): ปล่อยยอด Escrow ที่ครบกำหนดทุก 6 ชั่วโมงอัตโนมัติ

---

## 6. รายการ API ใหม่

| Method | Path | หน้าที่ |
| --- | --- | --- |
| `GET` | `/api/v1/economy/policy` | เรทส่วนแบ่ง, แพ็ก MC, FX, ขั้นต่ำถอน, ราคา Mochi Plus |
| `GET` | `/api/v1/economy/escrow` | ดูยอด Escrow ของครีเอเตอร์ |
| `GET` / `POST` | `/api/v1/economy/kyc` | ดูสถานะ/ยื่น KYC สำหรับ DevEx |
| `GET` / `PUT` | `/api/v1/economy/games/:id/splits` | ดู/ตั้งค่าแบ่งรายได้ทีม (`sum = 10,000 bps`) |
| `GET` | `/api/v1/economy/games/:id/receipts/pending` | รายการ DevProduct ที่รอส่งมอบ |
| `POST` | `/api/v1/economy/receipts/:receiptId/ack` | ยืนยันส่งมอบ DevProduct (`ProcessReceipt`) |
| `GET` | `/api/v1/admin/economy/summary` | สรุปรายได้แพลตฟอร์ม, Escrow ค้าง, Payout ค้าง |
| `POST` | `/api/v1/admin/economy/escrow/release` | ปล่อยยอด Escrow ที่ครบกำหนดทันที |
| `GET` / `POST` | `/api/v1/admin/economy/kyc` / `:userId/review` | คิวตรวจและอนุมัติ/ปฏิเสธ KYC |
| `POST` | `/api/v1/admin/economy/orders/:orderId/refund` | ทำ refund/dispute clawback และ reverse escrow |

---

## 7. ผล Stress Test & บั๊กที่แก้เพิ่มระหว่าง Audit

| กรณีทดสอบ | ผลลัพธ์จริง | สรุป |
| --- | --- | --- |
| USD vs THB arbitrage (FX 35) | ต่าง `-0.5%` ถึง `0.0%` (ที่ FX 30–40: `±12%–16%`) | ปลอดภัย ไม่มีช่องคุ้มมุดข้ามสกุล |
| Stripe บัตรต่างประเทศ + FX (`7.15% + 10฿ + VAT`) | `pack_5500` เหลือสุทธิ `31.6%–42.7%` (FX 31–39) | กำไรทุกช่วงค่าเงิน |
| ซื้อเป็น THB → ถอน PayPal USD (`$0.0045/MC`) | แม้บาทอ่อน FX `41`: เหลือ `647.1฿ (37.0%)` | ไม่ขาดทุนแม้บาทอ่อนหนัก |
| โอนวนหลายทอด (85% share) | ภาระ DevEx หดลง `0.85^k` (`976฿ → 829.6 → 705.2 → 599.4฿`) | ไม่เกิดเงินเฟ้อหรือขาดทุนวนลูป |
| Mobile IAP 30% | ไม่แยก SKU: `18.0%–26.3%` / แยก SKU `-25% MC`: `29.8%–36.1%` | แนะนำแยก SKU มือถือ |
| ราคาชิ้นเล็ก (`1–19 MC`) | `1 MC` -> หัก 100% / `6 MC` -> หัก `16.7%` / `20 MC` -> หัก `15.0%` | ส่วนแบ่งแพลตฟอร์ม ≥ 15% เสมอ (แนะนำราคาขั้นต่ำ ≥ 10 MC) |
| แพ็กเล็กสุด `pack_400` (`$3.99` / `139฿`) | Stripe TH `42.4%–42.9%` / Stripe Intl `39.2%` | ค่าคงที่ `10฿` ไม่กินจนขาดทุน |

**บั๊กความปลอดภัย 2 จุดที่พบระหว่าง Audit และแก้ปิดแล้ว:**
1. `creditCoins` (`walletDb.ts`): ย้ายการบันทึก `coin_ledger` (`UNIQUE idempotency_key`) **ขึ้นก่อน** `UPDATE wallets` เพื่อป้องกัน double-credit เมื่อถูกเรียกซ้ำด้วย `idempotencyKey` เดิม
2. `frozen_balance` (`walletDb.ts`, `walletEarnedOps.ts`): บล็อกทั้งการใช้จ่าย (`debitCoins`) และการขอถอน DevEx (`debitEarnedCoins`) ทันทีเมื่อ `frozen_balance > 0` จาก chargeback/refund shortfall

---

## 8. ผลการทดสอบและตรวจสอบ

- `mochi-cloud/tests/economy_phase1.test.ts`: **5/5 ผ่าน** (รันบน real SQLite D1 migration `0001`–`0050`)
- `mochi-cloud/tests/economy_phase2_3.test.ts`: **3/3 ผ่าน** (Escrow 14d, Group splits, ProcessReceipt, Webhook replay log, Chargeback clawback + frozen debt block + escrow reversal, `creditCoins` idempotency guard, Mochi Plus subscription webhook, KYC gate, Fixed THB DevEx lock, Admin summary API)
- ชุดทดสอบที่เกี่ยวข้อง (`m30`, `m34`, `m_d_marketplace`, `shop`, `admin`, `m31`, `m29`): **9/9 ไฟล์ (30/30 tests) ผ่านทั้งหมด**
- Frontend invariant/UI (`app_split`, `rebrand`, `m30_store_teleport_ui`, `m34_m35_payments_emotes`): **23/23 ผ่าน**
- `npm run typecheck` (`mochi` & `mochi-cloud`), `gen-notices --check`, `verify-decoupling` (1,552 files), `verify-asset-hosts`: ผ่านทั้งหมด
- Line ceiling: ทุกไฟล์ที่สร้าง/แก้ไขอยู่ในเกณฑ์ ≤ 300 บรรทัด

---

## 9. สิ่งที่ยังต้องเชื่อมต่อบัญชีภายนอกก่อนรับเงินจริง (Go-Live Checklist)

ระบบโค้ดและฐานข้อมูลพร้อมใช้งานแล้ว แต่การรับ/จ่ายเงินจริงต้องตั้งค่า Secrets และเชื่อมต่อ Merchant ภายนอกดังนี้:
1. ตั้งค่า Worker secrets: `PAYMENT_WEBHOOK_SECRET`, `STRIPE_WEBHOOK_SECRET`, และปิด `PAYMENT_SANDBOX_ENABLED` ใน production
2. เชื่อม Stripe Checkout Session API / PromptPay QR Generator (Omise / Stripe Thailand / 2C2P) ในฝั่งสร้าง checkout link ให้จ่ายจริงแล้วเรียก webhook กลับมายัง `/api/v1/payments/webhook/:provider`
3. Run D1 migrations `0049_economy_phase1.sql` และ `0050_economy_phase2_3.sql` บน production database ก่อน deploy Worker
4. ตั้งค่าหน้า UI แอดมินสำหรับคิว KYC, สรุปรายได้แพลตฟอร์ม, และปุ่ม Refund (API พร้อมแล้ว)
5. หากจะขึ้น iOS/Android ให้เพิ่ม SKU แพ็กแยกสำหรับ App Store / Google Play และตรวจสอบกฎหมายภาษี/PDPA/e-Money ในประเทศไทยก่อนเปิดถอน DevEx สาธารณะ
