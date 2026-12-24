// Shared non-intrusive update banner for Mochi Player & Studio native Tauri shells.
// Never renders on pure web or unverified non-HTTPS update URLs.

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { checkNativeUpdate, isTauri, type NativeUpdateCheck } from '../../native/tauriBridge';
import { useI18n } from '../../i18n/context';

export function isValidNativeUpdate(res: NativeUpdateCheck | null | undefined): res is NativeUpdateCheck {
  return Boolean(
    res &&
      res.updateAvailable &&
      typeof res.downloadUrl === 'string' &&
      res.downloadUrl.startsWith('https://')
  );
}

export interface NativeUpdateBannerProps {
  initialUpdate?: NativeUpdateCheck | null;
}

export const NativeUpdateBanner: React.FC<NativeUpdateBannerProps> = ({ initialUpdate = null }) => {
  const { t } = useI18n();
  const [update, setUpdate] = useState<NativeUpdateCheck | null>(
    isValidNativeUpdate(initialUpdate) ? initialUpdate : null
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isValidNativeUpdate(initialUpdate) || !isTauri()) return;
    let cancelled = false;
    checkNativeUpdate()
      .then((res) => {
        if (!cancelled && isValidNativeUpdate(res)) {
          setUpdate(res);
        }
      })
      .catch(() => {
        // Non-fatal: offline or update endpoint unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [initialUpdate]);

  if (dismissed || !isValidNativeUpdate(update)) {
    return null;
  }

  return (
    <div
      className="w-full px-4 py-2 bg-[var(--mochi-panel)] border-b border-[color:var(--mochi-border)] text-xs text-[color:var(--mochi-text)] flex items-center justify-between gap-3 shrink-0"
      data-testid="native-update-banner"
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        <span className="font-semibold text-[color:var(--mochi-blue-hover,var(--mochi-blue))]">{t.pages.nativeUpdateReady}</span>
        {update.latestVersion && <span className="font-mono text-[color:var(--mochi-text-muted)]">v{update.latestVersion}</span>}
        {update.sha256 && <span className="font-mono text-[10px] text-[color:var(--mochi-text-muted)] hidden sm:inline">sha256:{update.sha256.slice(0, 12)}</span>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={update.downloadUrl ?? '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="mochi-btn-primary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold"
          data-testid="native-update-download"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.pages.nativeUpdateBtn}</span>
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t.auth.close}
          className="p-1 rounded-lg hover:bg-[var(--mochi-card)] text-[color:var(--mochi-text-muted)] hover:text-[color:var(--mochi-text)]"
          data-testid="native-update-dismiss"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
