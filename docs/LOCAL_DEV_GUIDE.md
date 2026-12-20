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

# รีบิลด์ WebAssembly physics kernel (< 200 KB) เมื่อแก้โค้ด Rust
npm run build:wasm
```

### Android Test APK (Capacitor)
```bash
# 1) เว็บ bundle ต้องใหม่ก่อน (public/animations ถูก-copy เข้า dist/ ด้วย)
npm run build:player

# 2) สร้าง/ซิงก์โปรเจกต์ Android (ครั้งแรกหรือหลัง cap config เปลี่ยน)
cd mochi && npx cap add android   # หรือ npx cap sync android ถ้ามีโปรเจกต์แล้ว

# 3) ภาพ splash แบรนด์ Mochi (พื้นมืด + โลโก้ + คำว่า MOCHI)
#    ต้องรันหลัง cap add/sync ทุกครั้ง เพราะ Capacitor จะคืนภาพ default
node scripts/gen-mobile-splash.mjs

# 4) build debug APK (sign ด้วย debug key, ติดตั้งทดสอบได้ทันที)
cd android
JAVA_HOME=/path/to/jdk17 ANDROID_HOME=/path/to/android-sdk ./gradlew.bat clean assembleDebug --no-daemon
```

APK มี startup flow เฉพาะฝั่ง native: splash โลโก้ Mochi 2 วินาที
(`launchShowDuration: 2000` ใน `capacitor.config.ts`) → หน้า login อัตโนมัติ
จาก `usePortalAuthModal` หลัง auth initialize เสร็จ (เปิดครั้งเดียวต่อ session;
ปิดแล้วไม่เด้งซ้ำ) — เว็บยังเข้าหน้า landing เหมือนเดิม

APK อยู่ที่ `mochi/android/app/build/outputs/apk/debug/app-debug.apk`
และก็อปปี้ชุดทดสอบไว้ที่ `artifacts/mochi-player-test-1.0.apk`
(`com.mochi.game`, versionCode 1, minSdk 22 / targetSdk 34)

**Important on Thai-locale Windows:** AGP 8.2's `apkzlib` uses
`Calendar.getInstance()`, which returns Buddhist-era year 2569 under the Thai
locale and fails ZIP timestamp validation (`VerifyException` in
`MsDosDateTimeUtils.packDate`). Keep these JVM flags in
`mochi/android/gradle.properties` (applied to the generated project):
`org.gradle.jvmargs=-Xmx1536m -Duser.language=en -Duser.country=US`.
Re-add them after regenerating the Android folder.

Toolchain on this machine is portable, not installed system-wide:
`C:\Users\sea\mochi-android-toolchain\jdk-17.0.21.1+2` and
`C:\Users\sea\mochi-android-toolchain\android-sdk` (SDK platform 34/35,
build-tools 34/35). Set `JAVA_HOME` / `ANDROID_HOME` to those paths, or
replace them with your own JDK 17 + Android SDK.</think:6124c78e>
