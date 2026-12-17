# Mochi Domain Migration Runbook

Last migration: **2026-12-16** - from `lenout.com` (Cloudflare account `lenout`)
to `tonnam.online` (Cloudflare account `alphaBot`). This document records what a
domain move actually touches, then gives the runbook for the next one.

## Current production domains

| App | Domain | Worker | Config |
| --- | --- | --- | --- |
| Player (apex + www) | `tonnam.online`, `www.tonnam.online` | `mochi-web` | `mochi/wrangler.jsonc` |
| Studio | `studio.tonnam.online` | `mochi-studio` | `mochi/wrangler.studio.jsonc` |
| API | `api.tonnam.online` | `mochi-cloud-api` | `mochi-cloud/wrangler.jsonc` |
| Assets / models / access (R2) | `assets.tonnam.online`, `models.tonnam.online`, `access-assets.tonnam.online` | `mochi-cloud-api` | same |
| Native updater + deep links | `assets.tonnam.online`, `tonnam.online`, `studio.tonnam.online` | - | `mochi-native/src-tauri/tauri.conf.json`, `updater.rs`, `deep_link.rs`, `cache.rs` |

Frontend build-time values live in `mochi/.env.production` (`VITE_API_URL`,
`VITE_ACCESS_ASSETS_URL`); Worker runtime values live in `vars` of
`mochi-cloud/wrangler.jsonc` (`API_HOSTNAME`, `PUBLIC_ASSETS_URL`,
`PUBLIC_MODELS_URL`, `ACCESS_ASSETS_URL`, `ALLOWED_ORIGINS`,
`EMAIL_FROM`, `send_email.allowed_sender_addresses`).

The server session cookie (`mochi_session`) is intentionally host-only (no `Domain=`
attribute) because every API call goes to the API origin directly; nothing reads a
`COOKIE_DOMAIN` variable. The client-side `mochi_auth_token` cookie in
`mochi/src/api/auth.ts` is the one that needs the registrable domain.

## 1. What is actually zero-code, and what is not

Origins, CORS lists, cookie domain, sender addresses and R2 hosts are injected
through config, so **most** of a move is editing config. The 2026-12-16 move
showed that a handful of places still carry the domain in code and must be
edited in the same change:

| Place | Why it is in code |
| --- | --- |
| `mochi/src/routes/studioRouting.ts` | Host suffix check that resolves the Player/Studio base URL for cross-app links |
| `mochi/src/api/auth.ts` | Cookie `Domain=` attribute must match the registrable domain or the session cookie is dropped across subdomains |
| `mochi/src/components/AuthModal.tsx`, `mochi-cloud/src/routes/auth.ts`, `EmailVerificationCard.tsx` | Placeholder e-mail generated for username-only accounts; old accounts keep the old placeholder domain so detection must accept both |
| `mochi/src/config/assets.ts`, `mochi/src/api/client.ts` | Fallback defaults used when env vars are empty (dev builds) |
| `mochi/src/pages/DownloadPage.tsx`, `StudioPublishForm.tsx`, `useStudioPublish.ts`, `ProfileShareCard.tsx` | User-visible URLs (download manifest, play URL, share URL) |
| `mochi-cloud/src/services/cdnServe.ts` | Hostname whitelist that routes CDN requests inside the API worker |
| `mochi-cloud/src/services/emailService.ts` | Production gate keyed on the API hostname |
| Native: `tauri.conf.json` CSP, `updater.rs` endpoints, `deep_link.rs` host list, `cache.rs` allowed asset hosts | Compiled into the desktop/mobile binary; a released binary keeps pointing at the old domain until it is rebuilt |
| Tests under `mochi/tests` and `mochi-cloud/tests` | Assert on hostnames; update with the code |

Pre-migration audit command (expect only the intentional legacy entries):

```bash
rg -n 'lenout\.com' mochi/src mochi-cloud/src mochi-native scripts
```

---

## 2. Environment Configuration Matrix

Every domain touchpoint is governed by the following parameter matrix:

### 2.1 Frontend Client (`mochi`)
| Variable | Description | Staging Value | Target Custom Domain Value |
|----------|-------------|---------------|----------------------------|
| `VITE_APP_URL` | Canonical client origin | `https://tonnam.online` | `https://mochigames.com` |
| `VITE_API_URL` | Cloudflare Worker API URL | `https://api.tonnam.online` | `https://api.mochigames.com` |
| `VITE_CDN_URL` | Public R2 asset CDN URL | `https://assets.tonnam.online` | `https://cdn.mochigames.com` |

### 2.2 Backend Cloud Worker (`mochi-cloud`)
| Variable | Description | Staging Value | Target Custom Domain Value |
|----------|-------------|---------------|----------------------------|
| `APP_ORIGIN` | Web application origin | `https://tonnam.online` | `https://mochigames.com` |
| `API_ORIGIN` | REST API Worker origin | `https://api.tonnam.online` | `https://api.mochigames.com` |
| `CDN_ORIGIN` | R2 assets public origin | `https://assets.tonnam.online` | `https://cdn.mochigames.com` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated CORS origins | `https://tonnam.online` | `https://mochigames.com,https://www.mochigames.com` |
| `JWT_ISSUER` | Token issuance identifier | `mochi-api-production` | `mochi-api-production` |

---

## 3. Pre-Migration Audit Checklist

Execute these preflight checks prior to initiating cutover:

- [ ] Codebase Audit: Execute repository search to verify zero instances of hardcoded `tonnam.online` in source code files (`src/`):
  ```bash
  rg -n 'tonnam\.online' mochi/src mochi-cloud/src mochi-native scripts
  ```
- [ ] Domain Acquisition & DNS: Register target domain (e.g., `mochigames.com`) and add nameservers to Cloudflare.
- [ ] SSL/TLS Mode: Set Cloudflare SSL/TLS encryption to Full (Strict).
- [ ] Certificate Readiness: Verify Cloudflare Universal SSL certificate has provisioned for the apex and subdomains (`mochigames.com`, `*.mochigames.com`).

---

## 4. Step-by-Step DNS and Cloudflare Migration Runbook

### Step 1: Bind Custom Domains to Worker (`mochi-cloud`)
1. Open Cloudflare Dashboard -> Compute (Workers) -> `mochi-api`.
2. Navigate to Settings -> Domains & Routes -> Custom Domains.
3. Click "Add Custom Domain" and input `api.mochigames.com`.
4. Cloudflare will automatically configure the DNS CNAME and provision edge SSL.

### Step 2: Configure R2 Bucket Custom Domain
1. In Cloudflare Dashboard, navigate to R2 -> `mochi-assets`.
2. Select Settings -> Custom Domains.
3. Click "Connect Domain" and enter `cdn.mochigames.com`.
4. Verify edge caching rules (Cache-Control: `public, max-age=31536000, immutable`).

### Step 3: Update Worker Environment Variables
Update `mochi-cloud/wrangler.jsonc` or push secrets via Wrangler CLI:
```bash
# Set updated origin variables
npx wrangler secret put APP_ORIGIN
# Input: https://mochigames.com

npx wrangler secret put API_ORIGIN
# Input: https://api.mochigames.com

npx wrangler secret put CDN_ORIGIN
# Input: https://cdn.mochigames.com

npx wrangler secret put CORS_ALLOWED_ORIGINS
# Input: https://mochigames.com,https://www.mochigames.com

```
Deploy the updated worker:
```bash
cd mochi-cloud
npx wrangler deploy
```

### Step 4: Rebuild and Deploy Frontend Client (`mochi`)
1. Update `mochi/.env.production`:
   ```ini
   VITE_APP_URL=https://mochigames.com
   VITE_API_URL=https://api.mochigames.com
   VITE_CDN_URL=https://cdn.mochigames.com
   ```
2. Build the production web bundle:
   ```bash
   cd mochi
   npm run build
   ```
3. Deploy the build artifacts (`dist/`) to your web hosting provider (Cloudflare Pages, Vercel, or Cloudflare Worker Sites) bound to `mochigames.com`.

### Step 5: Verification Testing on Custom Domain
Execute automated smoke checks against the new domain endpoints:
```bash
# 1. Health check verification
curl -I https://api.mochigames.com/api/v1/health

# 2. CORS preflight verification
curl -I -X OPTIONS https://api.mochigames.com/api/v1/games \
  -H "Origin: https://mochigames.com" \
  -H "Access-Control-Request-Method: GET"

# 3. Asset CDN verification
curl -I https://cdn.mochigames.com/covers/welcome.webp
```

---

## 5. Post-Migration Cutover and 301 Redirect Rules

To preserve incoming traffic and existing bookmarks from the previous domain, configure edge 301 redirects.

### Attempted worker redirect on 2026-12-17, then rolled back

The wrangler OAuth token only carries `zone (read)`, so Cloudflare Redirect Rules
could not be created from the CLI. A redirect worker was temporarily deployed over
the three legacy scripts that own the old custom domains (`mochi-web`,
`mochi-studio`, `mochi-cloud-api` in the legacy account), then rolled back to the
previous versions at the owner's request. Old hosts answer `200` again; the 301
redirect still needs to be configured with Cloudflare Redirect Rules (dashboard or
an API token with Zone Rulesets edit permission). See
`docs/DOMAIN_MIGRATION_REPORT.md` sections 5.4 and 7.3 for the host map and
current version ids.

### Cloudflare Page Rules / Bulk Redirects
Create a Cloudflare Redirect Rule for the legacy zone (`tonnam.online`):
```
Rule Configuration:
- Incoming URL match: https://<previous-domain>/*
- Target URL: https://mochigames.com/$1
- Status Code: 301 (Permanent Redirect)
- Preserve Query String: Yes
```

### Verification and Monitoring
- Monitor HTTP response status codes: Ensure legacy URL requests return HTTP 301 with correct `Location: https://mochigames.com/...` headers.
- Monitor Error Rates: Track Cloudflare Worker analytics for any unexpected CORS denials (`403 Forbidden`) or missing asset requests (`404 Not Found`).
- Seamless Session Transition: Users with active sessions on the legacy domain will simply re-authenticate on the new domain with zero account data loss.
