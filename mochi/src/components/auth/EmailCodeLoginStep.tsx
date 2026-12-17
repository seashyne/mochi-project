// Glassmorphic Email OTP Direct Passwordless Login Step
// Dispatches 6-digit login code to user's real email and creates/authenticates user session in D1

import React, { useState } from 'react';
import { Mail, ShieldCheck, AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { authApi } from '../../api/auth';
import { UserProfile } from '../../api/types';
import { useAuthStore } from '../../store/useAuthStore';

export interface EmailCodeLoginStepProps {
  initialEmail?: string;
  onSuccess: (user: UserProfile) => void;
  onBack: () => void;
}

export const EmailCodeLoginStep: React.FC<EmailCodeLoginStepProps> = ({
  initialEmail = '',
  onSuccess,
  onBack
}) => {
  const { t } = useI18n();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState<string>(initialEmail);
  const [code, setCode] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(t.auth.email);
      return;
    }

    setIsLoading(true);
    setError(null);
    setInfoMessage(null);

    try {
      const res = await authApi.sendLoginCode(cleanEmail);
      setInfoMessage(res.message || t.auth.loginCodeSent);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.failed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim();
    if (cleanCode.length < 6) {
      setError(t.auth.otpPlaceholder);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await authApi.verifyLoginCode(email.trim().toLowerCase(), cleanCode);
      if (res && res.user) {
        if (res.token) {
          useAuthStore.getState().login(res.token, res.user);
        }
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.failed);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center space-y-1.5">
        <div className="w-11 h-11 mx-auto rounded-2xl bg-[color:var(--player-accent-soft)] border border-[color:var(--player-accent)]/60 flex items-center justify-center mochi-hud-accent-text mb-2">
          <Mail className="w-5 h-5" />
        </div>
        <h3 className="text-base font-extrabold text-[color:var(--mochi-text)] tracking-tight">
          {step === 'email' ? t.auth.emailCode : t.auth.verifyEmailTitle}
        </h3>
        <p className="text-xs text-[color:var(--mochi-text-sub)]">
          {step === 'email' ? t.auth.emailCodeDesc : t.auth.emailCodeCodeDesc}
        </p>
      </div>

      {infoMessage && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{infoMessage}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === 'email' ? (
        <form onSubmit={handleSendCode} className="space-y-3">
          <div className="relative">
            <Mail className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.auth.email}
              required
              autoFocus
              className="mochi-input w-full ps-10 pe-3.5 py-2.5 rounded-xl text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mochi-btn-primary w-full py-3 rounded-xl text-xs font-bold tracking-wide disabled:opacity-50"
          >
            {isLoading ? t.auth.verifying : t.auth.sendLoginCode}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyCode} className="space-y-3">
          <div className="text-center text-xs font-mono text-[color:var(--player-accent)] bg-[color:var(--mochi-card)] p-2 rounded-xl border border-[color:var(--mochi-border)] truncate">
            {email}
          </div>

          <div className="relative">
            <ShieldCheck className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={t.auth.otpPlaceholder}
              required
              maxLength={6}
              autoFocus
              className="mochi-input w-full ps-10 pe-3.5 py-2.5 rounded-xl text-xs font-mono tracking-widest text-center"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mochi-btn-primary w-full py-3 rounded-xl text-xs font-bold tracking-wide disabled:opacity-50"
          >
            {isLoading ? t.auth.verifying : t.auth.verifyBtn}
          </button>
        </form>
      )}

      {/* Back Navigation Button */}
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
