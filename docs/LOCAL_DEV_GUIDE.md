# คู่มือรันและทดสอบบนเครื่อง (Local Development & Testing Guide)

เอกสารนี้สรุปขั้นตอนการรัน **Mochi Project** บนเครื่องสำหรับฝั่งเว็บ (Player / Studio), ฝั่ง Backend (`mochi-cloud` + D1), แอป Desktop Native (Tauri v2) และชุดทดสอบอัตโนมัติทั้งหมด

---

## 1. สิ่งที่ต้องมีก่อนเริ่ม

- **Node.js >= 20** และ **npm >= 10** (ติดตั้ง dependencies ทั้ง workspace ด้วย `npm install` ที่ root ของโปรเจกต์)
- **Cloudflare Wrangler CLI** (มีอยู่ใน `mochi-cloud` สำหรับรัน Worker และฐานข้อมูล D1 จำลอง)
- **Rust toolchain + target `wasm32-unknown-unknown`** (สำหรับรันเทส Rust Kernel, บิลด์ WASM, หรือเปิด Tauri Desktop บน Linux)
- **Google Chrome** (`/usr/bin/google-chrome` หรือกำหนดผ่าน `CHROME_PATH` สำหรับ E2E และ Client Render Benchmark)

---

## 2. รันหน้าเว็บ (Player & Studio Dev Server)

สั่งรันจาก root ของโปรเจกต์ (`package.json`):

```bash
# ฝั่ง Player Portal (http://localhost:5173)
npm run dev:player

# ฝั่ง Creator Studio (http://localhost:5174)
npm run dev:studio
```

### การเชื่อมต่อเซิร์ฟเวอร์จริง (ค่าเริ่มต้นสำหรับรันทดสอบ)

- ค่าเริ่มต้นใน `mochi/.env.development` ชี้ `VITE_API_URL=https://api-game.lenout.com` และ `VITE_ACCESS_ASSETS_URL=https://access-game.lenout.com` ไว้ให้แล้ว ดังนั้นเพียงรัน `npm run dev:player` หรือ `npm run dev:studio` ก็เชื่อมต่อกับเซิร์ฟเวอร์จริงได้ทันทีโดยไม่ต้องรัน Backend local
- `ALLOWED_ORIGINS` บน `mochi-cloud` รองรับทั้ง `http://localhost:5173` (Player) และ `http://localhost:5174` (Studio)

---

## 3. รัน Backend และ D1 Database แบบ Local Offline (ทางเลือก)

ใช้เฉพาะเมื่อต้องการแก้โค้ดฝั่ง API หรือฐานข้อมูล D1 โดยไม่กระทบเซิร์ฟเวอร์จริง:

1. สร้างและอัปเดตฐานข้อมูล D1 SQLite จำลองในเครื่อง (`mochi-cloud/migrations/`):
   ```bash
   cd mochi-cloud
   npx wrangler d1 migrations apply mochi-db --local
   ```
2. เปิด local Cloudflare Worker (`wrangler dev` พอร์ตเริ่มต้น `8787`):
   ```bash
   npm run dev:cloud
   ```
   ตรวจสอบ health check ได้ที่ `http://localhost:8787/api/v1/health`
3. สร้าง `mochi/.env.local` เพื่อชี้ frontend มายังเครื่อง (ทับค่า `.env.development` ชั่วคราว):
   ```env
   VITE_API_URL=http://localhost:8787
   ```

---

## 4. ทดสอบ Production Build และ Preview บนเครื่อง

ใช้ตรวจผลลัพธ์หลัง Vite bundle, chunk splitting, และ `sw.js` build stamp:

```bash
# บิลด์ TypeScript, Player (mochi/dist) และ Studio (mochi/dist-studio)
npm run build

# เปิด Preview Static Server บนเครื่อง
npm run preview --workspace=mochi
npm run preview:studio --workspace=mochi
```

---

## 5. รันแอป Desktop แบบ Native (Tauri v2 / Linux)

ไฟล์คอนฟิก `mochi-native/src-tauri/tauri.player.conf.json` (`devUrl: http://localhost:5173`) และ `mochi-native/src-tauri/tauri.studio.conf.json` (`devUrl: http://localhost:5174`) ไม่ได้กำหนด `beforeDevCommand` ไว้ จึงต้องรัน Vite dev server คู่กับคำสั่ง `native:dev`:

```bash
# สำหรับ Mochi Player Native (รันคนละ Terminal)
npm run dev:player
npm run native:dev:player

# สำหรับ Mochi Studio Native (รันคนละ Terminal)
npm run dev:studio
npm run native:dev:studio
```

หากต้องการแพ็กเป็นตัวติดตั้งบน Linux (เช่น `.deb`):

```bash
npm run native:build:player
npm run native:build:studio
```

---

## 6. ชุดทดสอบอัตโนมัติและการตรวจมาตรฐานโค้ด (`AGENTS.md`)

### ตรวจมาตรฐานโค้ดและ Typecheck
```bash
# ตรวจขนาดไฟล์ (<= 300 บรรทัด / .rs <= 350), THIRD_PARTY_NOTICES, Decoupling และ Asset Hosts
npm run verify:standards

# ตรวจ TypeScript ทั้ง workspace (mochi และ mochi-cloud)
npm run typecheck
```

### Unit & Integration Tests (Vitest)
```bash
# รันเทสทั้งหมดทั้ง mochi และ mochi-cloud
npm test

# รันเฉพาะไฟล์เทสที่ต้องการ (ตัวอย่าง: Player Redesign & i18n)
cd mochi
npx vitest run tests/m38_all_pages_redesign.test.tsx tests/i18n.test.ts --reporter=verbose

# รันเทสฝั่ง cloud เท่านั้น
cd mochi-cloud
npx vitest run
```

### Real-Browser E2E & Client Render Benchmark (Playwright + Chrome)
```bash
# E2E ทดสอบ Studio 3D (S1-S5) ด้วย SwiftShader หรือ GPU จริง
node scripts/e2e_studio_r1_r4.mjs
node scripts/e2e_studio_r1_r4.mjs --gpu
node scripts/e2e_studio_r1_r4.mjs --preview

# Benchmark จำนวน draw calls / triangle counts บน Chrome
npm run benchmark:client
npm run benchmark:client:gpu
```

### Rust Kernel, WASM & License Audit
```bash
# ยูนิตเทส Rust crate mochi-kernel (multithreaded Rayon)
cargo test -p mochi-kernel --features parallel

# ตรวจว่าไม่มี crate ที่มี license ต้องห้าม (GPL / LGPL / AGPL)
npm run verify:rust-licenses

# รีบิลด์ WebAssembly physics kernel (< 100 KB) เมื่อแก้โค้ด Rust
npm run build:wasm
```
