// Clean Beta status notice displayed on /topup and /plus while live payment gateways are pending launch.

import React from 'react';
import { FlaskConical } from 'lucide-react';
import type { WalletTranslations } from '../../i18n/walletTypes';

export interface BetaBillingBannerProps {
  labels: WalletTranslations;
}

export const BetaBillingBanner: React.FC<BetaBillingBannerProps> = ({ labels }) => (
  <div
    role="status"
    data-testid="beta-billing-banner"
    className="rounded-2xl p-4 sm:p-5 bg-[color-mix(in_oklab,var(--mochi-blue)_10%,var(--mochi-panel))] border border-[color-mix(in_oklab,var(--mochi-blue)_32%,transparent)] flex items-start gap-3.5"
  >
    <div className="w-10 h-10 rounded-xl bg-[color-mix(in_oklab,var(--mochi-blue)_16%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))] flex items-center justify-center shrink-0">
      <FlaskConical className="w-5 h-5" aria-hidden="true" />
    </div>
    <div className="space-y-1 min-w-0">
      <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[color-mix(in_oklab,var(--mochi-blue)_18%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))]">
        {labels.betaBillingBadge}
      </span>
      <h2 className="text-sm font-bold text-[color:var(--mochi-text)]">{labels.betaBillingTitle}</h2>
      <p className="text-xs leading-relaxed text-[color:var(--mochi-text-sub)]">{labels.betaBillingBody}</p>
    </div>
  </div>
);
