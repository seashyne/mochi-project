// Tailwind CSS Configuration for Mochi Dark Minimalist Gaming Design System
// Defines semantic surface tokens, neon cyber accents, specular glass shadows, and animations

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        mochi: {
          bg: '#111214',
          surface: '#191b1f',
          panel: '#1d1f24',
          card: '#23262c',
          elevated: '#282b33',
          border: 'rgba(255,255,255,0.08)',
          neon: {
            cyan: '#3b82f6',
            sky: '#60a5fa',
            indigo: '#6366f1',
            emerald: '#22c55e',
            amber: '#f59e0b'
          }
        },
        // Token-backed Player palette. Every entry resolves through the semantic
        // --mochi-* vars that index.css and styles/theme-presets.css declare, so a
        // Theme Pack restyles these classes too. color-mix supplies the alpha
        // channel, which keeps `bg-tone-accent/15` style modifiers valid without
        // needing parallel --mochi-*-rgb triplets.
        tone: {
          bg: 'color-mix(in oklab, var(--mochi-bg) calc(<alpha-value> * 100%), transparent)',
          surface: 'color-mix(in oklab, var(--mochi-surface) calc(<alpha-value> * 100%), transparent)',
          panel: 'color-mix(in oklab, var(--mochi-panel) calc(<alpha-value> * 100%), transparent)',
          sidebar: 'color-mix(in oklab, var(--mochi-sidebar) calc(<alpha-value> * 100%), transparent)',
          topbar: 'color-mix(in oklab, var(--mochi-topbar) calc(<alpha-value> * 100%), transparent)',
          card: 'color-mix(in oklab, var(--mochi-card) calc(<alpha-value> * 100%), transparent)',
          'card-hover': 'color-mix(in oklab, var(--mochi-card-hover) calc(<alpha-value> * 100%), transparent)',
          elevated: 'color-mix(in oklab, var(--mochi-elevated) calc(<alpha-value> * 100%), transparent)',
          border: 'color-mix(in oklab, var(--mochi-border) calc(<alpha-value> * 100%), transparent)',
          'border-light': 'color-mix(in oklab, var(--mochi-border-light) calc(<alpha-value> * 100%), transparent)',
          text: 'color-mix(in oklab, var(--mochi-text) calc(<alpha-value> * 100%), transparent)',
          'text-sub': 'color-mix(in oklab, var(--mochi-text-sub) calc(<alpha-value> * 100%), transparent)',
          'text-muted': 'color-mix(in oklab, var(--mochi-text-muted) calc(<alpha-value> * 100%), transparent)',
          accent: 'color-mix(in oklab, var(--mochi-blue) calc(<alpha-value> * 100%), transparent)',
          'accent-hover': 'color-mix(in oklab, var(--mochi-blue-hover) calc(<alpha-value> * 100%), transparent)',
          'accent-2': 'color-mix(in oklab, var(--mochi-accent-secondary) calc(<alpha-value> * 100%), transparent)',
          hud: 'color-mix(in oklab, var(--mochi-hud-accent) calc(<alpha-value> * 100%), transparent)',
          'on-accent': 'color-mix(in oklab, var(--mochi-on-accent) calc(<alpha-value> * 100%), transparent)',
          success: 'color-mix(in oklab, var(--mochi-green) calc(<alpha-value> * 100%), transparent)',
          warning: 'color-mix(in oklab, var(--mochi-gold) calc(<alpha-value> * 100%), transparent)'
        },
        // Brand identity is deliberately theme-independent: the wordmark and the
        // sign-in pill must read the same under every Theme Pack.
        brand: {
          DEFAULT: 'var(--mochi-brand)',
          hover: 'var(--mochi-brand-hover)',
          ink: 'var(--mochi-brand-ink)',
          'ink-strong': 'var(--mochi-brand-ink-strong)',
          'ink-strong-hover': 'var(--mochi-brand-ink-strong-hover)',
          paper: 'var(--mochi-brand-paper)',
          'paper-hover': 'var(--mochi-brand-paper-hover)'
        },
        // Studio palette lives in src/styles/studio-theme.css as --studio-*-rgb.
        // Dark reference values: bg #1e1e24, surface #222228, panel #25252b,
        // ribbon #282830, card #2a2a32, border #363640, muted #a0a0ab,
        // text #ededf2, accent #00a2ff. Light overrides: html.light.
        // <alpha-value> keeps bg-studio-panel/90 style opacity modifiers valid.
        studio: {
          bg: 'rgb(var(--studio-bg-rgb) / <alpha-value>)',
          surface: 'rgb(var(--studio-surface-rgb) / <alpha-value>)',
          panel: 'rgb(var(--studio-panel-rgb) / <alpha-value>)',
          ribbon: 'rgb(var(--studio-ribbon-rgb) / <alpha-value>)',
          card: 'rgb(var(--studio-card-rgb) / <alpha-value>)',
          border: 'rgb(var(--studio-border-rgb) / <alpha-value>)',
          muted: 'rgb(var(--studio-muted-rgb) / <alpha-value>)',
          text: 'rgb(var(--studio-text-rgb) / <alpha-value>)',
          accent: 'rgb(var(--studio-accent-rgb) / <alpha-value>)',
          success: 'rgb(var(--studio-success-rgb) / <alpha-value>)',
          warning: 'rgb(var(--studio-warning-rgb) / <alpha-value>)',
          danger: 'rgb(var(--studio-danger-rgb) / <alpha-value>)',
          info: 'rgb(var(--studio-info-rgb) / <alpha-value>)',
          violet: 'rgb(var(--studio-violet-rgb) / <alpha-value>)',
          'on-accent': 'rgb(var(--studio-on-accent-rgb) / <alpha-value>)',
          overlay: 'rgb(var(--studio-overlay-rgb) / <alpha-value>)'
        }
      },
      boxShadow: {
        'mochi-cyan': '0 0 24px -4px rgba(0, 162, 255, 0.42), 0 0 8px -2px rgba(56, 189, 248, 0.28)',
        'mochi-indigo': '0 0 28px -6px rgba(99, 102, 241, 0.45)',
        'mochi-emerald': '0 0 20px -4px rgba(16, 185, 129, 0.4)',
        'mochi-card': '0 16px 40px -12px rgba(0, 0, 0, 0.75), inset 0 1px 0 0 rgba(255, 255, 255, 0.06)',
        'mochi-glass': '0 24px 64px -16px rgba(0, 0, 0, 0.85), inset 0 1px 0 0 rgba(255, 255, 255, 0.09)',
        // Token-backed glows: they follow the active Theme Pack accent. Keys are
        // suffixed -glow so they never collide with the `tone` / `brand` colour
        // namespaces, which would emit the same class name twice.
        'hud-glow': '0 0 24px -6px color-mix(in oklab, var(--mochi-hud-accent) 40%, transparent)',
        'brand-glow': '0 6px 18px -6px var(--mochi-brand-shadow)'
      },
      backgroundImage: {
        'mochi-grid':
          'linear-gradient(to right, rgba(255, 255, 255, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.035) 1px, transparent 1px)'
      },
      keyframes: {
        'mochi-pulse-slow': {
          '0%, 100%': { opacity: '0.65', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.04)' }
        },
        'mochi-float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' }
        }
      },
      // Motion timing lives in src/styles/studio-motion.css as --studio-dur-* and
      // --studio-ease-* for Studio, and in src/styles/player-motion.css as
      // --mochi-dur-* / --mochi-ease-* for the Player. Each utility prefers the
      // Player token and falls back to the Studio one, so the same class works in
      // whichever app is loaded. Pair transition-studio-transform with a duration
      // and an ease: transition-studio-transform duration-fast ease-studio-out
      transitionProperty: {
        'studio-transform': 'transform, opacity',
        // Player chrome: paint-only properties. Deliberately excludes width, height,
        // margin and inset so a hover never re-runs layout next to the WebGL canvas.
        'mochi-ui': 'color, background-color, border-color, box-shadow, transform, opacity'
      },
      transitionDuration: {
        // DEFAULT makes every bare transition-* utility (transition-colors,
        // transition-mochi-ui, ...) use the shared fast token instead of
        // Tailwind's 150ms fallback.
        DEFAULT: 'var(--mochi-dur-fast, var(--studio-dur-fast))',
        fast: 'var(--mochi-dur-fast, var(--studio-dur-fast))',
        base: 'var(--mochi-dur-base, var(--studio-dur-base))',
        slow: 'var(--mochi-dur-slow, var(--studio-dur-slow))'
      },
      transitionTimingFunction: {
        DEFAULT: 'var(--mochi-ease-out, var(--studio-ease-out))',
        'mochi-out': 'var(--mochi-ease-out, var(--studio-ease-out))',
        'mochi-in': 'var(--mochi-ease-in, var(--studio-ease-in))',
        'mochi-in-out': 'var(--mochi-ease-in-out, var(--studio-ease-in-out))',
        'studio-out': 'var(--mochi-ease-out, var(--studio-ease-out))',
        'studio-in': 'var(--mochi-ease-in, var(--studio-ease-in))',
        'studio-in-out': 'var(--mochi-ease-in-out, var(--studio-ease-in-out))'
      },
      animation: {
        // Keyframes are declared next to the tokens in studio-motion.css and
        // player-motion.css.
        'studio-fade-in': 'studio-fade-in var(--studio-dur-base) var(--studio-ease-out) both',
        'studio-rise-in': 'studio-rise-in var(--studio-dur-slow) var(--studio-ease-out) both',
        'studio-pop-in': 'studio-pop-in var(--studio-dur-base) var(--studio-ease-out) both',
        'mochi-fade-in': 'mochi-fade-in var(--mochi-dur-base) var(--mochi-ease-out) both',
        'mochi-rise-in': 'mochi-rise-in var(--mochi-dur-slow) var(--mochi-ease-out) both',
        'mochi-pop-in': 'mochi-pop-in var(--mochi-dur-base) var(--mochi-ease-out) both',
        'mochi-pulse-slow': 'mochi-pulse-slow 4s ease-in-out infinite',
        'mochi-float': 'mochi-float 5s ease-in-out infinite'
      }
    }
  },
  plugins: []
};
