# รายงานการเปลี่ยน host ทั้งระบบ: lenout.com → tonnam.online

วันที่จัดทำ: 17 ธันวาคม 2026
Commit ที่เกี่ยวข้อง: `2b5f542` chore(domain): migrate hosts from lenout.com to tonnam.online
เอกสารประกอบ: `docs/MIGRATION.md` (runbook การย้าย domain), `PROJECT.md`, `README.md`

## 1. สรุปผู้บริหาร

Production ย้ายจาก domain กลุ่ม `lenout.com` (Cloudflare account `lenout`) มาที่
`tonnam.online` (Cloudflare account `alphaBot`) โดยการตัดระบบเมื่อ 16 ธันวาคม 2026
ตามที่บันทึกใน `docs/MIGRATION.md` งานในโค้ดครอบคลุม 5 ชั้น (Worker backend,
Web frontend, Native desktop/mobile, scripts, tests) รวม 46 ไฟล์

ผลตรวจสอบบน production (17 ธันวาคม 2026):

- host ใหม่ทั้ง 7 ตัว และ route `access.tonnam.online` ตอบ HTTP 200
- host เดิม 8 URL บน 7 host ยังตอบ HTTP 200 เช่นกัน และไม่มีการ redirect ไป host ใหม่
- API ใหม่ตอบ CORS preflight 204 ให้ทุก origin แต่ส่ง header
  `Access-Control-Allow-Origin` ตายตัวเป็น `https://tonnam.online` เสมอ ดังนั้น
  หน้าเว็บบน host เดิมจะเรียก API ใหม่จากเบราว์เซอร์ไม่ได้

ข้อสรุป: การเปลี่ยน host ในโค้ดและ config เสร็จสมบูรณ์และใช้งานได้จริงบน host ใหม่
แต่ยังไม่ควรปิดงาน เพราะ (1) service worker ยังฝัง CDN host เดิมไว้ 1 จุด
(2) host เดิมยังให้บริการแต่ใช้งานร่วมกับ API ใหม่ไม่ได้ (3) ยังมีการอ้างถึง host เดิม
ในโค้ดและเทสต์อีกจำนวนหนึ่ง (รายละเอียดในข้อ 6 และข้อ 7)

## 2. การจับคู่ domain เดิมกับ domain ใหม่

| บริการ | host เดิม | host ใหม่ | Worker / ไฟล์ config |
| --- | --- | --- | --- |
| Player (web) | `game.lenout.com` | `tonnam.online`, `www.tonnam.online` | `mochi-web` / `mochi/wrangler.jsonc` |
| Studio (web) | `studio.lenout.com`, `studio-game.lenout.com` | `studio.tonnam.online` | `mochi-studio` / `mochi/wrangler.studio.jsonc` |
| API | `api-game.lenout.com` | `api.tonnam.online` | `mochi-cloud-api` / `mochi-cloud/wrangler.jsonc` |
| Assets (R2) | `assets-game.lenout.com` | `assets.tonnam.online` | `mochi-cloud-api` (route + `PUBLIC_ASSETS_URL`) |
| Models (R2) | `models-game.lenout.com` | `models.tonnam.online` (route + `PUBLIC_MODELS_URL` ชี้ไปที่นี่แล้ว) | `mochi-cloud-api` (ดูข้อ 7.5) |
| Access assets | `access-game.lenout.com` | `access-assets.tonnam.online` | `ACCESS_ASSETS_URL` |
| CDN แบบเดิม | `cdn.lenout.com` | ไม่มี (คงไว้ใน whitelist สำหรับการอ่านเท่านั้น) | `mochi-cloud/src/services/cdnServe.ts` |
| อีเมล placeholder | `@game.lenout.com` | `@game.tonnam.online` | `mochi/src/api/auth.ts`, `AuthModal.tsx`, `mochi-cloud/src/routes/auth.ts` |
| ผู้ส่งอีเมล | บน domain เดิม | `noreply@tonnam.online`, `official@tonnam.online` | `mochi-cloud/wrangler.jsonc` |

## 3. ขอบเขตการแก้ไขใน commit `2b5f542`

ผลรวม: 46 ไฟล์ เพิ่ม 204 บรรทัด ลบ 167 บรรทัด

| ชั้น | จำนวนไฟล์ | สิ่งที่เปลี่ยน | ตัวอย่างไฟล์ |
| --- | --- | --- | --- |
| เอกสาร | 3 | ตาราง domain ปัจจุบันและ runbook สำหรับการย้ายครั้งถัดไป | `docs/MIGRATION.md`, `PROJECT.md`, `README.md` |
| Worker backend | 13 | `ALLOWED_ORIGINS`, `API_HOSTNAME`, `PUBLIC_ASSETS_URL`, `ACCESS_ASSETS_URL`, `EMAIL_FROM`, ผู้ส่งอีเมลที่อนุญาต, route patterns, รายการ CORS, whitelist ของ CDN host, เงื่อนไขการส่งอีเมลใน production | `wrangler.jsonc`, `middleware/cors.ts`, `services/cdnServe.ts`, `services/emailService.ts`, `types/env.ts` |
| Web frontend | 23 | host หลักของ Player และ Studio, ค่า `Domain=` ของ cookie, ค่า fallback เมื่อ env ว่าง, URL ที่ผู้ใช้เห็น (แชร์, เล่น, ดาวน์โหลด), `allowNavigation` ของ Capacitor | `routes/studioRouting.ts`, `api/auth.ts`, `api/client.ts`, `config/assets.ts`, `capacitor.config.ts` |
| Native (Tauri) | 4 | CSP, endpoint ของ updater, รายการ host ของ deep link, whitelist host ของ cache | `tauri.conf.json`, `updater.rs`, `deep_link.rs`, `cache.rs` |
| Scripts | 3 | base URL ใน release manifest, e2e helper, สคริปต์เผยแพร่ CDN | `gen-release-manifest.mjs`, `e2e_studio_r1_r4_helpers.mjs`, `publish_material_cdn.py` |

## 4. จุดที่ domain อยู่ใน config (ไม่ต้องแก้โค้ด)

Frontend (`mochi/.env.production` เป็นไฟล์ gitignored จึงตรวจด้วยมือ):

- `VITE_API_URL=https://api.tonnam.online` ถูกต้อง
- `VITE_ACCESS_ASSETS_URL=https://access-assets.tonnam.online` ถูกต้อง
- `VITE_CDN_URL` และ `VITE_PUBLIC_ASSETS_URL` ไม่ได้ตั้งค่า ระบบจึงใช้ค่า fallback ใน
  `mochi/src/config/assets.ts` ซึ่ง commit นี้ปรับเป็น `assets.tonnam.online` แล้ว

Worker (`vars` ใน `mochi-cloud/wrangler.jsonc`): `ALLOWED_ORIGINS` (tonnam.online,
www, studio, localhost, Tauri, Capacitor), `API_HOSTNAME`, `PUBLIC_ASSETS_URL`,
`PUBLIC_MODELS_URL`, `ACCESS_ASSETS_URL`, `EMAIL_FROM`,
`send_email.allowed_sender_addresses`

Native: ค่า host ถูก compile ลงใน binary ดังนั้น binary ที่ release ไปแล้วยังชี้ไป
host เดิมจนกว่าจะ build ใหม่ (ข้อ 7.6)

## 5. ผลตรวจสอบบน production (17 ธันวาคม 2026)

### 5.1 host ใหม่: ตอบ 200 ครบทุกตัว

| HTTP | URL |
| --- | --- |
| 200 | `https://tonnam.online` |
| 200 | `https://www.tonnam.online` |
| 200 | `https://studio.tonnam.online` |
| 200 | `https://api.tonnam.online/api/v1/health` |
| 200 | `https://assets.tonnam.online/catalog/v1/materials/index.json` |
| 200 | `https://models.tonnam.online` |
| 200 | `https://access-assets.tonnam.online` |
| 200 | `https://access.tonnam.online` |

### 5.2 host เดิม: ยังตอบ 200 ทั้งหมด ไม่มี redirect

| HTTP | URL |
| --- | --- |
| 200 | `https://game.lenout.com` |
| 200 | `https://studio.lenout.com` |
| 200 | `https://studio-game.lenout.com` |
| 200 | `https://api-game.lenout.com/api/v1/health` |
| 200 | `https://assets-game.lenout.com/catalog/v1/materials/index.json` |
| 200 | `https://assets-game.lenout.com/catalog/v1/skyboxes/index.json` |
| 200 | `https://models-game.lenout.com` |
| 200 | `https://access-game.lenout.com` |

การตอบ 200 ของ host เก่า (ทั้งเว็บและ API) แสดงว่า API เดิมยังทำงานอยู่บน
`api-game.lenout.com` ดังนั้นผู้ใช้ที่เปิด host เดิมจะได้รับแอปเวอร์ชันเดิมพร้อม API เดิม
ไม่ได้ถูกส่งต่อไป host ใหม่ และไม่มี `Set-Cookie` บน host เดิม (ต่อมาดำเนินการ
redirect 301 แล้วเมื่อ 17 ธันวาคม 2026 ตามข้อ 7.3)

### 5.3 CORS ของ API ใหม่

preflight ไปยัง `https://api.tonnam.online/api/v1/games`:

| Origin ผู้เรียก | HTTP | `Access-Control-Allow-Origin` |
| --- | --- | --- |
| `https://tonnam.online` | 204 | `https://tonnam.online` |
| `https://game.lenout.com` | 204 | `https://tonnam.online` |

origin เดิมได้รับ 204 แต่ header ที่ส่งกลับไม่ตรงกับ origin ผู้เรียก เบราว์เซอร์จะปฏิเสธ
คำตอบ สอดคล้องกับ `cors.ts` ที่มีรายการ origin ยาวตายตัวโดยไม่รวม `lenout.com`
ผลคือ: หน้าเว็บบน host เดิม (ซึ่งยังเปิดได้ตามข้อ 5.2) เรียก API ใหม่ไม่ได้ แต่เนื่องจาก
หน้านั้นโหลด bundle เวอร์ชันเดิมที่ชี้ไป API เดิมอยู่แล้ว จึงยังไม่พบอาการใช้งานไม่ได้
ในขณะนี้ ความเสี่ยงอยู่ที่ผู้ใช้จะค้างอยู่บนระบบเดิมโดยไม่รู้ตัว

## 6. การอ้างถึง host เดิมที่ยังเหลือในโค้ด

ผลค้นหา `lenout.com` ใน `mochi/src`, `mochi/public`, `mochi-cloud/src`,
`mochi-native/src-tauri/src`, `scripts` (ไม่รวมเทสต์และเอกสาร):

### 6.1 ตั้งใจคงไว้เพื่อให้ client เวอร์ชันเก่าทำงานต่อได้

| ไฟล์ | เหตุผล |
| --- | --- |
| `mochi/src/routes/studioRouting.ts` บรรทัด 55-56 | ยังรับ `studio.lenout.com` และ `studio-game.lenout.com` เป็น Studio host |
| `mochi-cloud/src/services/cdnServe.ts` บรรทัด 12-15 | ยังอ่าน asset จาก host เดิมได้ สำหรับ client ที่ยังมี cache เก่า |
| `mochi-native/src-tauri/src/deep_link.rs` บรรทัด 87, 100 | deep link จากแอปเวอร์ชันเก่ายังเปิดได้ |
| `mochi/src/api/auth.ts` บรรทัด 139-161 | cookie `Domain=` รองรับทั้งสอง domain ในช่วงเปลี่ยนผ่าน |
| `mochi/src/components/profile/EmailVerificationCard.tsx` บรรทัด 29 | ตรวจ placeholder email ของบัญชีเก่าและบัญชีใหม่ |

### 6.2 ช่องว่างที่แก้แล้วในรอบปิดงาน

| ไฟล์ | สิ่งที่พบ | ผลกระทบ | สถานะ |
| --- | --- | --- | --- |
| `mochi/public/sw.js` บรรทัด 18 | `PUBLIC_CDN_ORIGIN` ชี้ไป host เก่า ทำให้คำขอ `/catalog/` ไป host ใหม่ไม่ผ่านกลยุทธ์ cache-first และ stale-while-revalidate ของ service worker | ช้าลงจากการดึงจากเครือข่ายทุกครั้ง (ไม่ใช่ความผิดพลาด) | แก้แล้ว |
| `mochi/src/components/studio/StudioMaterialLibraryPanel.tsx` บรรทัด 268 | ข้อความที่ผู้ใช้เห็นระบุ host เก่า | แสดงข้อมูลผิดใน Studio (ไม่กระทบการโหลดวัสดุ) | แก้แล้ว |
| `mochi/src/engine/materials/cdnMaterialCatalog.ts` บรรทัด 3, `mochi/src/engine/environment/cdnSkyboxCatalog.ts` บรรทัด 3 | comment ระบุ host เก่า | คำอธิบายในโค้ดผิด ไม่กระทบการทำงาน | แก้แล้ว |

ทั้งสามรายการแก้ในรอบปิดงานวันที่ 17 ธันวาคม 2026 (commit `8cffc14` และ commit ถัดไป)

`QrLoginStep.tsx` บรรทัด 98 และ 108 ใช้ `testplayer@game.lenout.com` และ
`admin@game.lenout.com` ซึ่งตรงกับ seed ใน
`mochi-cloud/migrations/0005_seed_test_and_admin_accounts.sql` (บัญชีทดสอบและ admin
ยังสร้างด้วย email บน domain เดิม) จึงยังใช้งานได้ ไม่นับเป็นช่องว่าง แต่ควรปรับให้
สอดคล้องกันเมื่อมีการแก้ seed

### 6.3 เทสต์และ migration

| ตำแหน่ง | สถานะ (17 ธันวาคม 2026) | หมายเหตุ |
| --- | --- | --- |
| `mochi/tests` | ปรับแล้ว | เหลือ `lenout.com` เฉพาะกรณีที่ทดสอบว่า Studio host เก่ายังได้รับการรับรอง (โดยตั้งใจ) |
| `mochi-cloud/tests` | ปรับแล้ว | เหลือเฉพาะกรณี legacy host ใน `models_cdn_dns.test.ts`, กรณี origin เก่าถูกปฏิเสธใน `challenge_leak_cors.test.ts` และรายการ forbidden strings |
| `mochi-cloud/migrations` | ไม่แก้ | `0005` และ `0006` เป็น seed ที่ apply บน D1 แล้ว ไม่ควรแก้ไข |

การแก้เทสต์ครั้งนี้เปลี่ยนเฉพาะค่า host ที่ใช้เป็น mock และแปลงชุดทดสอบ routing/CORS
ให้ใช้ domain ใหม่เป็นหลัก โดยคงกรณี legacy ไว้ตามที่โค้ดยังรองรับจริง ไม่มีการลด
ขอบเขตการทดสอบหรือแก้ assertion ให้หละหลวม

## 7. ช่องว่างและงานต่อยอด

1. **เสร็จแล้ว (17 ธันวาคม 2026)** `mochi/public/sw.js` ใช้ `PUBLIC_CDN_ORIGIN` เป็น
   `https://assets.tonnam.online` แล้ว การ cache ของแค็ตตาล็อกวัสดุและ skybox กลับมาทำงาน
   บน host ใหม่
2. **ข้อความใน Studio** comment ใน `cdnMaterialCatalog.ts` และ `cdnSkyboxCatalog.ts`
   และข้อความที่ผู้ใช้เห็นใน `StudioMaterialLibraryPanel.tsx` บรรทัด 268 แก้ครบแล้ว
   (17 ธันวาคม 2026)
3. **เสร็จแล้ว (17 ธันวาคม 2026)** ตั้ง redirect 301 จาก host เดิมทุกตัวแล้ว โดย
   deploy worker ขนาดเล็กที่คืน `301` พร้อมรักษา path และ query string ไปยัง
   worker เดิมทั้งสาม (`mochi-web`, `mochi-studio`, `mochi-cloud-api`) ใน Cloudflare
   account ที่เป็นเจ้าของ custom domain ของ host เดิม (ไม่ใช่ account `lenout` ที่ระบุไว้
   ในหัวข้อ 1 ซึ่งมีเพียง route `lenout-web`/`lenout-admin`)
   (Cloudflare Redirect Rules ใช้ไม่ได้เพราะ OAuth token ของ wrangler มีสิทธิ์
   zone read เท่านั้น) การจับคู่:
   - `game.lenout.com` -> `https://tonnam.online`
   - `studio.lenout.com`, `studio-game.lenout.com` -> `https://studio.tonnam.online`
   - `api-game.lenout.com` -> `https://api.tonnam.online`
   - `assets-game.lenout.com` -> `https://assets.tonnam.online`
   - `models-game.lenout.com` -> `https://models.tonnam.online`
   - `access-game.lenout.com` -> `https://access-assets.tonnam.online`
   - `access.lenout.com` -> `https://access.tonnam.online`

   ตรวจแล้วว่าทุก host ตอบ `301` และ host ใหม่ทั้ง 8 ตัวยังตอบ `200`
   version ก่อนหน้าไว้ rollback: `mochi-web` `a0a6cff8-e329-4dac-89e1-b12d99052c9f`,
   `mochi-studio` `27943872-a485-45db-b42b-61307d2e62a3`,
   `mochi-cloud-api` `91aafb46-3163-4798-bf35-e7fe2202c658`
4. **เทสต์** ปรับค่า host ในเทสต์ให้เป็น domain ใหม่แล้ว (17 ธันวาคม 2026) เหลือเฉพาะ
   กรณี legacy ที่ตั้งใจทดสอบ (ผลกระทบ: ความสะอาด
   ของโค้ด ไม่กระทบการทำงาน)
5. **เสร็จแล้ว (17 ธันวาคม 2026)** `PUBLIC_MODELS_URL` ใน `mochi-cloud/wrangler.jsonc`
   และค่า fallback ใน `mochi-cloud/src/services/storage.ts` ชี้ไป
   `https://models.tonnam.online` ตรงกับ route, `updater.rs` และ `cache.rs` แล้ว
   และ `scripts/verify-asset-hosts.mjs` ตรวจว่า host ของ `PUBLIC_MODELS_URL` มี
   custom domain route จริง
6. **เสร็จแล้ว (17 ธันวาคม 2026)** Native deb bundles rebuild ใหม่แล้วด้วย
   `node scripts/build-native.mjs player --bundles deb` และ
   `node scripts/build-native.mjs studio --bundles deb` (bundles ที่ฝัง web assets
   ล่าสุดซึ่งชี้ไป host ใหม่) ส่วน mobile/Android ยังต้อง build ใหม่ก่อน release ถัดไป
   (ผลกระทบ: แอป desktop และ mobile)
7. **บัญชี seed** email ของบัญชีทดสอบและ admin ใน D1 ยังอยู่บน domain เดิม ไม่กระทบ
   การใช้งาน แต่ควรบันทึกไว้เมื่อมีการทำ seed ใหม่ (ผลกระทบ: การจัดการบัญชี)

## 8. ข้อเสนอแนะ

- ทำข้อ 7.1 และ 7.2 ก่อน เพราะเป็นการแก้ค่าคงที่และข้อความไม่กี่บรรทัด และตรวจสอบได้
  ด้วยการเปิด Studio แล้วดู Network ว่าคำขอ `/catalog/` ผ่าน service worker
- ข้อ 7.3 ดำเนินการแล้วเมื่อ 17 ธันวาคม 2026 โดยเจ้าของระบบยืนยันการตั้ง redirect
  301 (ดูรายละเอียดการจับคู่และ version สำรองในข้อ 7.3)
- ทำข้อ 7.4 ควบคู่กับงานอื่นในไฟล์เดียวกัน ไม่จำเป็นต้องแยกเป็นงานเฉพาะ
- เพิ่มบทตรวจใน `scripts/verify-asset-hosts.mjs` ให้จับกรณี host เดิมหลงเหลือใน
  `mochi/public` ด้วย เพื่อป้องกันไม่ให้กรณีเดียวกับ `sw.js` เกิดซ้ำ (เสร็จแล้ว
  17 ธันวาคม 2026: สแกนไฟล์ static ทุกไฟล์ใต้ `mochi/public` และตรวจ route ของ
  `PUBLIC_MODELS_URL`)

## 9. คำสั่งตรวจสอบซ้ำ

```bash
# host เดิมที่ยังเหลือในโค้ดจริง (ควรเหลือเฉพาะรายการในข้อ 6.1)
rg -n 'lenout\.com' mochi/src mochi/public mochi-cloud/src mochi-native/src-tauri/src scripts

# host ใหม่ต้องตอบ 200 ทุกตัว
for u in https://tonnam.online https://www.tonnam.online https://studio.tonnam.online \
  https://api.tonnam.online/api/v1/health https://assets.tonnam.online/catalog/v1/materials/index.json \
  https://models.tonnam.online https://access-assets.tonnam.online https://access.tonnam.online; do
  curl -sS -o /dev/null -w '%{http_code}  %{url_effective}\n' --max-time 12 -I "$u"
done

# CORS: header ต้องตรงกับ origin ผู้เรียก
curl -sS -D - -o /dev/null -X OPTIONS https://api.tonnam.online/api/v1/games \
  -H 'Origin: https://tonnam.online' -H 'Access-Control-Request-Method: GET' \
  | grep -i access-control-allow-origin
```
