# Mochi Platform Expansion Roadmap (M34 - M36)

Tracks post-M33 monetization, avatar keyframe authoring, native update distribution, and Durable Object multiplayer scaling verification.

## Milestones

| Milestone | Scope | Key Contracts | Status |
| --- | --- | --- | --- |
| M34 | Real-Money Coins & Creator DevEx Cashout | `0029_m34_topups_payouts.sql`, `COIN_PACKS`, HMAC-SHA256 webhook verification (`verifyPaymentWebhookSignature`), atomic idempotent order fulfillment, DevEx `debitEarnedCoins` payout queue & Admin review, tabbed `WalletModal` (`Buy Coins` / `Creator Cashout`), 5-locale copy (`th`, `en`, `ja`, `zh`, `id`) | DONE (CODE) |
| M35 | Avatar Emote Keyframe Authoring & Native Updater UI | `AVATAR_BONE_TARGETS` (`avatar/head..rightLeg`) + `sampleCustomEmotePose` + `serializeClipAsEmote` in `avatarEmotes.ts`, Studio track bone optgroup & Emote JSON export in `StudioAnimationEditor.tsx`, shared HTTPS-only `NativeUpdateBanner.tsx` calling `checkNativeUpdate()` in Player & Studio | DONE |
| M36 | Live Room DO Load Bench & Movement Window Audit | `MovementAuditGuard` (consecutive out-of-envelope streak detector & single-per-session Trust Queue `player_reports` insert + `/state` telemetry), multi-client live WebSocket bench `scripts/load-rooms.mjs` (`benchmark:live-rooms`) | DONE |

## Operational Deploy Notes

- Run D1 migration `0029_m34_topups_payouts.sql` before deploying Worker changes to production.
- Configure `PAYMENT_WEBHOOK_SECRET` / `STRIPE_WEBHOOK_SECRET` via `wrangler secret put`; keep `PAYMENT_SANDBOX_ENABLED` unset in production.
- Use `npm run benchmark:live-rooms -- --url wss://<worker-host> --rooms 2 --clients 15 --ticks 40` for live Cloudflare DO load measurement.
