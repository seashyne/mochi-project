# M37 Unified UX/UI Theme Architecture

Tracks unified cross-app theming across **Mochi Player** and **Mochi Studio**.

## Scope & Contracts

| Component | Contract | Files |
| --- | --- | --- |
| Tri-State Theme Store | `'system' \| 'dark' \| 'light'` `preference`, removes `mochi_theme` when returning to `'system'`, syncs `<meta name="color-scheme">` (`light dark` / `light` / `dark`), `theme-color`, `matchMedia`, and cross-tab `storage` events | `mochi/src/store/useThemeStore.ts` |
| Dual-App FOUC Head Guard | Inline synchronous head scripts read `mochi_theme`, `mochi_theme_preset_v1`, and OS `prefers-color-scheme: light` before first paint | `mochi/index.html`, `mochi/apps/studio/index.html` |
| Studio Theme Pack Bridge | Bridges all 6 paid `[data-mochi-theme]` presets onto `--studio-*-rgb` (`--studio-on-accent-rgb: 24 18 5` on `theme_royal_gold`), plus `@media (prefers-contrast: more)` and `@media (forced-colors: active)` fallbacks; imported by both Player & Studio entrypoints | `mochi/src/styles/studio-presets.css`, `mochi/src/styles/theme-presets.css`, `mochi/src/apps/player/main.tsx`, `mochi/apps/studio/main.tsx` |
| Tokenized Surfaces | `.mochi-glass-panel`, `.mochi-card-glow`, `.mochi-input`, `.mochi-btn-primary`, `.mochi-btn-secondary`, `.mochi-ambient-mesh`, `.mochi-row:hover`, `.mochi-input-soft:focus`, and `.mochi-empty` derive from active `--mochi-*` tokens via `color-mix(in oklab, ...)` with legacy `::-webkit-scrollbar` scoped in `@supports not (scrollbar-color: auto)` | `mochi/src/index.css`, `mochi/src/theme-soft.css` |
| Settings & Studio UI | 3-state Dark/Light/System picker, owned Theme Pack swatches in `StudioSettingsMenu`, header toggle in `StudioHub`, contrast-safe badges/swatches in `ThemePreviewBanner` & `ThemePreviewCard`, and 5-locale `themeSystem` / `themePresetLabel` copy | `mochi/src/components/settings/SettingsAppearanceSection.tsx`, `mochi/src/components/studio/shell/StudioSettingsMenu.tsx`, `mochi/src/components/studio/StudioHub.tsx`, `mochi/src/components/theme/ThemePreview*.tsx`, `mochi/src/i18n/pagesTypes.ts`, `mochi/src/i18n/locales/*Pages.ts` |

## Verification

- Verified by `mochi/tests/m37_theme_system_upgrade.test.tsx`, `theme_store_ui.test.tsx`, `theme_overhaul.test.ts`, `studio_m16_css_tokens.test.ts`, and `studio_settings_menu.test.tsx`.
