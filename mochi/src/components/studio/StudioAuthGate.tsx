// Sign-in gate for the standalone Studio app, mirroring the Player portal:
// an unauthenticated visitor cannot use the workbench until they sign in
// with the same account session the Player web app issues.
//
// The gate is a full-screen Studio surface (not a floating modal) because
// Studio is its own build on studio.tonnam.online; AuthModal stays the
// shared sign-in surface, the same one the Player portal opens.

import React from 'react';
import { LogIn, Lock } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { MochiBrandMark } from '../common/MochiBrandMark';

export interface StudioAuthGateProps {
  onOpenSignIn: () => void;
  onOpenSignUp: () => void;
}

export const StudioAuthGate: React.FC<StudioAuthGateProps> = ({
  onOpenSignIn,
  onOpenSignUp
}) => {
  const { t } = useI18n();

  return (
    <div
      data-testid="studio-auth-gate"
      className="h-screen w-screen flex items-center justify-center bg-studio-bg text-studio-text font-sans select-none"
    >
      <div className="w-full max-w-md px-6 py-8 mx-4 rounded-2xl bg-studio-panel/90 border border-studio-border shadow-2xl">
        <div className="flex flex-col items-center text-center gap-4">
          <MochiBrandMark size={52} variant="studio" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-studio-text">{t.studio.authGateTitle}</h1>
            <p className="text-xs text-studio-muted leading-relaxed">
              {t.studio.authGateSubtitle}
            </p>
          </div>
          <div className="w-full space-y-2 pt-1">
            <button
              type="button"
              data-testid="studio-auth-signin-btn"
              onClick={onOpenSignIn}
              className="w-full px-3 py-2 rounded-lg text-xs font-bold bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.studio.authGateSignIn}</span>
            </button>
            <button
              type="button"
              data-testid="studio-auth-signup-btn"
              onClick={onOpenSignUp}
              className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-studio-card hover:bg-studio-panel border border-studio-border text-studio-text flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>{t.studio.authGateSignUp}</span>
            </button>
          </div>
          <p className="text-[11px] text-studio-muted flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>{t.studio.authGateNote}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
