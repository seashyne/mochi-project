// Mochi Studio entry point: creator workspace only, no portal or service worker.
// Lives beside its own document so the studio build keeps a self-contained root.

import React from 'react';
import ReactDOM from 'react-dom/client';
import StudioApp from '../../src/apps/studio/StudioApp';
import { I18nProvider } from '../../src/i18n/context';
import { registerServiceWorker } from '../../src/pwa/registerServiceWorker';
import { useThemeStore } from '../../src/store/useThemeStore';
import { useStudioUiTokens } from '../../src/store/useStudioUiTokens';
import '../../src/index.css';
import '../../src/styles/fonts.css';
import '../../src/theme-soft.css';
import '../../src/styles/theme-presets.css';
import '../../src/styles/studio-theme.css';
import '../../src/styles/studio-motion.css';
import '../../src/styles/studio-presets.css';
import '../../src/styles/studio-tokens.css';
import '../../src/styles/auth.css';
import '../../src/styles/studio-workspace.css';
import '../../src/styles/studio-desktop.css';
import '../../src/styles/studio-library.css';
import '../../src/styles/studio-authoring.css';
import '../../src/styles/studio-terrain.css';

// Sync the theme & UI design-token stores with the document attributes already hydrated.
useThemeStore.getState().initTheme();
useStudioUiTokens.getState().initTokens();

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <I18nProvider>
        <StudioApp />
      </I18nProvider>
    </React.StrictMode>
  );
}

// The editor chunk is large, so cache it: a repeat visit should not re-download it.
registerServiceWorker();
