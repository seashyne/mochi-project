// Pre-paint theme boot script shared by the Player and Studio documents.
// Both index.html files carry a single <!-- theme-boot --> placeholder; the
// Vite plugin injects this generated script at dev and build time, so the
// light-preset list and default ids always come from themeCatalog.ts and a new
// light Theme Pack never requires editing an HTML file.

import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  THEME_PRESETS
} from './themeCatalog.ts';

export const THEME_BOOT_PLACEHOLDER = '<!-- theme-boot -->';

const STUDIO_TOKENS_BOOT = `
          var uiTokens = localStorage.getItem('mochi_studio_ui_tokens_v1');
          if (uiTokens) {
            var tk = JSON.parse(uiTokens);
            if (tk.surface && tk.surface !== 'default') r.dataset.studioSurface = tk.surface;
            if (tk.density && tk.density !== 'default') r.dataset.studioDensity = tk.density;
            if (tk.fontSize && tk.fontSize !== 'md') r.dataset.studioFontSize = tk.fontSize;
            if (tk.radius && tk.radius !== 'default') r.dataset.studioRadius = tk.radius;
            if (tk.accent && tk.accent !== 'theme') r.dataset.studioAccent = tk.accent;
            if (tk.ribbonMode && tk.ribbonMode !== 'full') r.dataset.studioRibbon = tk.ribbonMode;
          }`;

export function lightPresetMap(): string {
  return THEME_PRESETS.filter((preset) => preset.scheme === 'light')
    .map((preset) => `${preset.id}: 1`)
    .join(', ');
}

export function buildThemeBootScript(options: { studio?: boolean } = {}): string {
  const studioBlock = options.studio ? STUDIO_TOKENS_BOOT : '';
  return `<script>
      (function() {
        try {
          var t = localStorage.getItem('mochi_theme');
          var p = localStorage.getItem('mochi_theme_preset_v1');
          var sysLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
          var lightPresets = { ${lightPresetMap()} };
          var resolved = (t === 'light' || t === 'dark') ? t : (p && lightPresets[p] ? 'light' : (!t && sysLight ? 'light' : 'dark'));
          var r = document.documentElement;
          if (p) r.dataset.mochiTheme = p;
          else r.dataset.mochiTheme = resolved === 'light' ? '${DEFAULT_LIGHT_THEME_ID}' : '${DEFAULT_DARK_THEME_ID}';
          r.dataset.mochiSchemeMode = (t === 'light' || t === 'dark') ? t : 'system';
          r.classList.toggle('light', resolved === 'light');
          r.classList.toggle('dark', resolved !== 'light');
          r.style.colorScheme = resolved;
          var m = document.querySelector('meta[name="color-scheme"]');
          if (m) m.setAttribute('content', (t === 'light' || t === 'dark') ? resolved : 'light dark');
          var prefs = localStorage.getItem('mochi_preferences_v1');
          if (prefs) {
            var parsed = JSON.parse(prefs);
            if (parsed.reduceMotion) r.classList.add('reduce-motion');
            if (parsed.density === 'compact' || parsed.density === 'comfortable') r.dataset.density = parsed.density;
          }${studioBlock}
        } catch(e) {}
      })();
    </script>`;
}

export function injectThemeBoot(html: string, options: { studio?: boolean } = {}): string {
  if (!html.includes(THEME_BOOT_PLACEHOLDER)) return html;
  return html.replace(THEME_BOOT_PLACEHOLDER, buildThemeBootScript(options));
}
