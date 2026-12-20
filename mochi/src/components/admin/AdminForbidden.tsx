// 403 Access Denied View for Unauthorized /admin Route Requests

import React from 'react';
import { ShieldAlert, ArrowLeft, LogIn, Lock } from 'lucide-react';
import { useI18n } from '../../i18n/context';

export interface AdminForbiddenProps {
  isAuthenticated: boolean;
  onReturnHome: () => void;
  onOpenSignIn: () => void;
}

// Renders strict RBAC rejection boundary when unauthenticated or non-admin accounts visit /admin
export const AdminForbidden: React.FC<AdminForbiddenProps> = ({
  isAuthenticated,
  onReturnHome,
  onOpenSignIn
}) => {
  const { t } = useI18n();

  return (
    <div className="flex-1 bg-tone-bg flex items-center justify-center p-6 min-h-[calc(100vh-120px)] transition-colors">
      <div className="relative max-w-md w-full rounded-2xl bg-[var(--mochi-panel)] backdrop-blur-xl border border-[color:var(--mochi-border)] p-8 text-center shadow-2xl overflow-hidden">
        {/* Subtle top security accent bar */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-500/80 via-amber-400/80 to-tone-accent/80" />

        {/* Shield Lock Emblem */}
        <div className="mx-auto mb-5 w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center relative shadow-lg shadow-rose-500/10">
          <ShieldAlert className="w-8 h-8 text-rose-400" />
          <span className="absolute -bottom-1.5 -end-1.5 w-6 h-6 rounded-lg bg-tone-bg border border-[color:var(--mochi-border-light)] flex items-center justify-center">
            <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          </span>
        </div>

        {/* HTTP 403 Telemetry Pill */}
        <div className="inline-flex items-center gap-x-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-[11px] font-mono font-bold tracking-wider text-rose-600 dark:text-rose-300 mb-4">
          <span>HTTP 403</span>
          <span className="text-[color:var(--mochi-text-muted)]">/</span>
          <span>RBAC PROTECTED</span>
        </div>

        <h1 className="text-xl font-bold text-[color:var(--mochi-text)] tracking-tight mb-2">
          {t.admin.accessDeniedTitle}
        </h1>

        <p className="text-xs text-[color:var(--mochi-text-sub)] leading-relaxed mb-7">
          {t.admin.accessDeniedDesc}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {!isAuthenticated && (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-x-2 px-5 py-2.5 rounded-xl bg-tone-accent hover:bg-tone-accent-hover text-tone-on-accent text-xs font-bold tracking-wide transition-colors shadow-lg shadow-tone-accent/20"
            >
              <LogIn className="w-4 h-4" />
              <span>{t.nav.signIn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnHome}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-x-2 px-5 py-2.5 rounded-xl bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] dark:bg-[var(--mochi-card)] dark:hover:bg-[var(--mochi-card-hover)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text)] text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-tone-accent" />
            <span>{t.admin.returnHome}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminForbidden;
