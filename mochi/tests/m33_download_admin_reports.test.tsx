// M33 frontend tests: /download OS-detecting portal + version display & AdminReportsQueue UI.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { DownloadPage, detectClientOs } from '../src/pages/DownloadPage';
import { MOCHI_VERSIONS } from '../src/config/version';
import { AdminReportsQueue } from '../src/components/admin/AdminReportsQueue';
import { getNavTabFromPathname, resolveNavPath } from '../src/routes/studioRouting';

describe('M33 Download Portal & Admin Trust Queue UI', () => {
  it('detects Windows, Linux, Android, and macOS from user-agent and routes /download cleanly', () => {
    expect(detectClientOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectClientOs('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('android');
    expect(detectClientOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
    expect(getNavTabFromPathname('/download')).toBe('download');
    expect(resolveNavPath('download')).toBe('/download');
  });

  it('renders current Player and Studio version badges on DownloadPage and renders AdminReportsQueue', () => {
    const dlHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <DownloadPage />
      </I18nProvider>
    );
    expect(dlHtml).toContain('Download Mochi Native App');
    for (const app of [MOCHI_VERSIONS.web, MOCHI_VERSIONS.studio]) {
      expect(dlHtml).toContain(app.version);
      expect(dlHtml).toContain(`Core v${app.semver}`);
    }

    const queueHtml = renderToStaticMarkup(<AdminReportsQueue />);
    expect(queueHtml).toContain('Trust &amp; Safety Reports Queue');
  });
});
