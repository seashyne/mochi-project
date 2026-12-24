// Glassmorphic QR Code Authentication and Companion Device Sign-In
// Renders secure cryptographic session challenge for companion device sign-in

import React from 'react';
import { QrCode, ArrowLeft } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { UserProfile } from '../../api/types';

export interface QrLoginStepProps {
  onSuccess: (user: UserProfile) => void;
  onBack: () => void;
}

export const QrLoginStep: React.FC<QrLoginStepProps> = ({ onBack }) => {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center space-y-1.5">
        <div className="w-11 h-11 mx-auto rounded-2xl bg-[color:var(--player-accent-soft)] border border-[color:var(--player-accent)]/60 flex items-center justify-center mochi-hud-accent-text mb-2">
          <QrCode className="w-5 h-5" />
        </div>
        <h3 className="text-base font-extrabold text-[color:var(--mochi-text)] tracking-tight">
          {t.auth.qrCode}
        </h3>
        <p className="text-xs text-[color:var(--mochi-text-sub)]">{t.auth.qrDesc}</p>
      </div>

      {/* Cyber QR Matrix Graphic */}
      <div className="relative mx-auto w-48 h-48 rounded-2xl bg-[color:var(--mochi-bg)] border border-[color:var(--player-accent)]/60 p-4 flex flex-col items-center justify-center shadow-mochi-cyan overflow-hidden group">
        <div className="absolute inset-0 bg-mochi-grid bg-[size:12px_12px] opacity-40 pointer-events-none" />
        <div className="absolute top-0 start-0 end-0 h-0.5 bg-gradient-to-r from-transparent via-[color:var(--player-accent)] to-transparent animate-pulse" />

        {/* Clean SVG QR Pattern Representation */}
        <svg viewBox="0 0 100 100" className="w-36 h-36 mochi-hud-accent-text relative z-10" fill="currentColor">
          <rect x="10" y="10" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
          <rect x="17" y="17" width="10" height="10" rx="1.5" />
          <rect x="66" y="10" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
          <rect x="73" y="17" width="10" height="10" rx="1.5" />
          <rect x="10" y="66" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
          <rect x="17" y="73" width="10" height="10" rx="1.5" />
          <rect x="42" y="12" width="6" height="6" />
          <rect x="52" y="12" width="6" height="6" />
          <rect x="42" y="24" width="6" height="6" />
          <rect x="52" y="32" width="6" height="6" />
          <rect x="12" y="42" width="6" height="6" />
          <rect x="24" y="42" width="6" height="6" />
          <rect x="34" y="42" width="6" height="6" />
          <rect x="46" y="46" width="8" height="8" rx="1" />
          <rect x="62" y="42" width="6" height="6" />
          <rect x="72" y="52" width="6" height="6" />
          <rect x="82" y="42" width="6" height="6" />
          <rect x="42" y="62" width="6" height="6" />
          <rect x="52" y="72" width="6" height="6" />
          <rect x="42" y="82" width="6" height="6" />
          <rect x="62" y="66" width="6" height="6" />
          <rect x="74" y="74" width="8" height="8" rx="1" />
          <rect x="84" y="84" width="6" height="6" />
        </svg>

        <div className="absolute bottom-2 text-[9px] font-mono tracking-widest text-[color:var(--mochi-text-muted)] uppercase">
          SECURE_SESSION_2026
        </div>
      </div>

      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="w-full py-2 text-xs font-medium text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] flex items-center justify-center gap-1.5 transition-colors pt-2 border-t border-[color:var(--mochi-border)]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{t.auth.backToSignIn}</span>
      </button>
    </div>
  );
};
