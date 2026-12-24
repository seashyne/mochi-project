# Mochi Project

> Working in this repository? Read **`AGENTS.md`** first. It is the binding
> standard for every agent and contributor: file-size limits, i18n placement,
> dependency policy, parallel-work protocol and the definition of done.

## 1. เริ่มอ่านตรงนี้

**[เปิดแผนผังภาษาไทย](docs/START_HERE.html)** ในเบราว์เซอร์จากไฟล์บนเครื่อง เลือกหมวดหรือพิมพ์งานที่อยากแก้ เช่น “ขุดถ้ำ” หรือ “เปลี่ยนสี” แล้วคัดลอกพาธไปวางใน VS Code ด้วย Ctrl+P

เปิด [Mochi.code-workspace](Mochi.code-workspace) ผ่าน File → Open Workspace from File เพื่อดูโฟลเดอร์ตามหน้าที่ หมวด Mochi ด้านล่างแสดงทั้งโครงการ โฟลเดอร์ย่อยที่ปรากฏซ้ำเป็นทางลัดไปยังไฟล์เดียวกัน ใช้ Terminal → Run Task แล้วเลือกคำสั่งที่ขึ้นต้นด้วย Mochi

- **อยากลองเล่นก่อน** เปิด [Lantern Cove](examples/Lantern-Cove.mochi) จากหน้าแรกของ Studio ด้วย Open .mochi แล้วกด F5
- **อยากแก้หน้าจอ** ดู [สี ขนาด ไอคอน SVG และผังแผง](mochi/src/design-system/studio/README.md)
- **อยากแก้พื้นดิน** ดู [แปรง น้ำ การชน และชื่อไฟล์เดิม](mochi/src/engine/terrain/README.md)
- **อยากรันบนเครื่อง** ดู [วิธีตั้งค่า](docs/LOCAL_DEV_GUIDE.md) และ [รายงานรุ่น 26.1.32](docs/STUDIO_STRUCTURE_26_1_32.md)

## 2. Workspace architecture

Studio and Player build independently. The portal runs inside Player. Both apps use the same scene format, terrain, physics and scripting code.

| Area | Entry point or directory | Responsibility |
| --- | --- | --- |
| Studio | [main.tsx](mochi/apps/studio/main.tsx) → [StudioApp.tsx](mochi/src/apps/studio/StudioApp.tsx) | Creation hub and editor |
| Player and Portal | [main.tsx](mochi/src/apps/player/main.tsx) → [App.tsx](mochi/src/App.tsx) | Discovery, account screens and game viewport |
| Engine | [engine](mochi/src/engine/) | Shared rendering, physics, animation, runtime and multiplayer |
| Terrain | [engine/terrain](mochi/src/engine/terrain/) · [editor input](mochi/src/engine/studio/terrain/) | Shared data and calculations, separate editor interactions |
| Design | [Studio icons](mochi/src/design-system/studio/icons/) · [styles](mochi/src/styles/) | Vector components and app-specific stylesheets |
| Native Player preview | [Rust app](mochi-player-native/GUIDE_TH.md) | Standalone PC and Android preview with egui and wgpu |
| Studio PC and Tauri clients | [Tauri](mochi-native/src-tauri/) · [bridges](mochi/src/native/) | Windows, local files and native commands |
| Compute | [Rust kernel](crates/mochi-kernel/) · [WASM bindings](mochi-physics-wasm/) | Shared native and browser computations |
| Cloud | [Worker](mochi-cloud/src/index.ts) | API, drafts, storage and real-time rooms |
| Verification | [client](mochi/tests/) · [cloud](mochi-cloud/tests/) · [scripts](scripts/) | Vitest, packaging checks and Chrome tests |

## 3. Decoupling and Isolation Invariants

Mochi is designed as a standalone platform with strict architectural boundaries:
- Zero External Code Coupling: No runtime imports, build dependencies, or shared schemas with external projects.
- Independent Lifecycle: `mochi` and `mochi-cloud` possess separate `package.json`, `tsconfig.json`, and deployment pipelines.
- Parameterized Networking: Origin headers, API endpoints, CDN URLs, and cookie scopes are configured exclusively via environment variables.

---

## 4. Quickstart Guide

### Prerequisites
- Node.js >= 20.0.0
- npm >= 10.0.0
- Cloudflare Wrangler CLI (for backend development)
- Rust + `wasm32-unknown-unknown` target (only when changing `mochi-physics-wasm`)

### Rebuilding the physics kernel
```bash
npm run build:wasm
```
Compiles the Rust crate, copies `mochi_physics_wasm.wasm` into `mochi/public/wasm`,
and verifies the exported kernel surface.

### Local development

From the repository root, run `npm ci` once and check the API configuration before using real data. Start each required service in a separate terminal.

```sh
npm run dev:studio
npm run dev:player
npm run dev:cloud
```

See the [local setup guide](docs/LOCAL_DEV_GUIDE.md) for D1 migrations and Tauri prerequisites. Open [Studio](http://localhost:5174) or [Player](http://localhost:5173) using the port printed by Vite.

### Verification

```sh
npm run typecheck
npm run verify:standards
npm test
node scripts/verify-project-guide.mjs
```

The final command checks the offline guide in Chrome. It verifies the source links, VS Code folders, command names and responsive search.

## 5. Environment Configuration

### Frontend Variables (`mochi/.env`)
| Variable | Description | Example Local Value |
|----------|-------------|---------------------------|
| `VITE_API_URL` | Base URL for mochi-cloud API | `http://localhost:8787` |
| `VITE_CDN_URL` | Base URL for R2 game assets | `http://localhost:8787/assets` |
| `VITE_APP_URL` | Canonical web app origin | `http://localhost:5173` |
| `VITE_ACCESS_ASSETS_URL` | Origin for creator-uploaded access assets (empty = same origin) | `https://assets.tonnam.online` |

### Backend Variables (`mochi-cloud/wrangler.jsonc`)
| Variable | Description | Production Staging Value |
|----------|-------------|--------------------------|
| `APP_ORIGIN` | Web client domain | `https://tonnam.online` |
| `API_ORIGIN` | API worker domain | `https://api.tonnam.online` |
| `CDN_ORIGIN` | Asset delivery domain | `https://assets.tonnam.online` |
| `ACCESS_ASSETS_URL` | Dedicated origin for creator-uploaded assets (rebind to migrate domains) | `https://assets.tonnam.online` |
| `ALLOWED_ORIGINS` | Comma-delimited CORS whitelist | `https://tonnam.online,http://localhost:5173` |

---

## 6. Documentation Suite

Detailed architectural specifications are maintained in the `docs/` directory:
- [System Architecture](docs/ARCHITECTURE.md): System blueprint, client-edge-cloud topology, data flows, and security model.
- [Game Runtime Specification](docs/RUNTIME.md): 3D player engine, 60Hz physics / 120Hz display interpolation loop, asset streaming, and sandboxing.
- [Publishing Lifecycle](docs/PUBLISHING.md): Bundle manifest specification (`mochi-game.json`), SHA-256 asset verification, and CDN caching.
- [Platform Roadmap](docs/ROADMAP.md): Evolutionary path from web-first desktop/tablet to PWA and Capacitor native containers.
- [Domain Migration Runbook](docs/MIGRATION.md): Step-by-step checklist to rebind temporary subdomains to any custom domain.
- [Local Development & Testing Guide](docs/LOCAL_DEV_GUIDE.md): Commands and setup for local Web, Cloud/D1, Tauri v2, Vitest, Rust, and Chrome E2E testing.

---

## 7. License

See the repository [LICENSE](LICENSE) and [third-party policy](docs/OPEN_SOURCE_POLICY.md). Bundled attributions are in [THIRD_PARTY_NOTICES.txt](mochi/public/THIRD_PARTY_NOTICES.txt).
