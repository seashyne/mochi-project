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
      className="w-full px-4 py-1.5 bg-tone-panel border-b border-tone-border text-xs text-tone-text flex items-center justify-between gap-3 shrink-0"
      data-testid="native-update-banner"
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        <span className="font-semibold text-tone-accent">{t.pages.nativeUpdateReady}</span>
        {update.latestVersion && <span className="font-mono text-tone-text-muted">v{update.latestVersion}</span>}
        {update.sha256 && <span className="font-mono text-[10px] text-tone-text-muted hidden sm:inline">sha256:{update.sha256.slice(0, 12)}</span>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={update.downloadUrl ?? '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-tone-accent text-tone-on-accent font-semibold hover:opacity-90"
          data-testid="native-update-download"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.pages.nativeUpdateBtn}</span>
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t.auth.close}
          className="p-1 rounded hover:bg-tone-card text-tone-text-muted hover:text-tone-text"
          data-testid="native-update-dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
