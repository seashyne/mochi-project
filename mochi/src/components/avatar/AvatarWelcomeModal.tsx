// Post-signup Welcome Modal: lets new users pick their display language and starting
// 3D avatar look right after creating an account, with Skip and Open Full Studio actions.

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Globe, Loader2, Shirt, Sparkles, X } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { SUPPORTED_LANGUAGES } from '../../i18n/types';
import { resolveAvatarAccessories } from '../../api/avatars';
import { useAvatarStore } from '../../store/useAvatarStore';
import { AvatarPreviewCanvas } from './AvatarPreviewCanvas';
import { AvatarStarterPresets } from './AvatarStarterPresets';
import { AVATAR_STARTER_PRESETS, type AvatarStarterPreset } from './avatarStarterPresets';
import { markAvatarOnboardingDone } from './avatarOnboarding';

export interface AvatarWelcomeModalProps {
  isOpen: boolean;
  userId?: string | null;
  onClose: () => void;
  onOpenFullStudio: () => void;
}

export const AvatarWelcomeModal: React.FC<AvatarWelcomeModalProps> = ({
  isOpen,
  userId,
  onClose,
  onOpenFullStudio
}) => {
  const { lang, setLang, t } = useI18n();
  const catalog = useAvatarStore((s) => s.catalog);
  const save = useAvatarStore((s) => s.save);
  const isSaving = useAvatarStore((s) => s.isSaving);

  const [selectedPreset, setSelectedPreset] = useState<AvatarStarterPreset>(AVATAR_STARTER_PRESETS[0]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        markAvatarOnboardingDone(userId);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, userId, onClose]);

  const accessories = useMemo(() => resolveAvatarAccessories({}, catalog), [catalog]);

  if (!isOpen) return null;

  const handleSkip = () => {
    markAvatarOnboardingDone(userId);
    onClose();
  };

  const handleOpenStudio = () => {
    markAvatarOnboardingDone(userId);
    onClose();
    onOpenFullStudio();
  };

  const handleSaveAndContinue = async () => {
    await save({ ...selectedPreset.colors });
    markAvatarOnboardingDone(userId);
    onClose();
  };

  return (
    <div
      data-testid="avatar-welcome-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      style={{ overscrollBehavior: 'contain' }}
      onClick={(e) => { if (e.target === e.currentTarget) handleSkip(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-welcome-title"
        className="mochi-modal-pop relative w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border-light)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[color-mix(in_oklab,var(--mochi-blue)_16%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="avatar-welcome-title" className="text-base sm:text-lg font-extrabold text-[color:var(--mochi-text)] truncate">
                {t.clothing.welcomeTitle}
              </h2>
              <p className="text-xs text-[color:var(--mochi-text-sub)]">{t.clothing.welcomeSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label={t.avatarEditor.close}
            className="p-2 rounded-xl text-[color:var(--mochi-text-muted)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="p-5 border-b lg:border-b-0 lg:border-e border-[color:var(--mochi-border)] bg-[var(--mochi-bg)] flex flex-col gap-3">
            <div className="relative h-64 lg:h-full lg:min-h-[300px] rounded-2xl border border-[color:var(--mochi-border)] bg-[radial-gradient(circle_at_50%_25%,color-mix(in_oklab,var(--mochi-blue)_16%,transparent),var(--mochi-surface)_72%)] overflow-hidden">
              <AvatarPreviewCanvas
                colors={selectedPreset.colors}
                accessories={accessories}
                className="w-full h-full min-h-[256px]"
              />
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[color:var(--mochi-text)]">
                <Globe className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))]" aria-hidden="true" />
                <span>{t.clothing.welcomeLanguageLabel}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_LANGUAGES.map((item) => {
                  const active = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLang(item.code)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-mochi-ui ${
                        active
                          ? 'bg-[color-mix(in_oklab,var(--mochi-blue)_18%,var(--mochi-card))] border-[color:var(--mochi-blue)] text-[color:var(--mochi-text)]'
                          : 'bg-[var(--mochi-surface)] border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:border-[color:var(--mochi-border-light)]'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-80">{item.shortCode}</span>
                      <span>{item.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[color:var(--mochi-border)]">
              <AvatarStarterPresets
                colors={selectedPreset.colors}
                onSelect={setSelectedPreset}
                compact
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 border-t border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSkip}
              className="mochi-btn-ghost text-xs font-semibold"
            >
              {t.clothing.welcomeSkip}
            </button>
            <button
              type="button"
              onClick={handleOpenStudio}
              className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <Shirt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.clothing.welcomeCustomize}</span>
            </button>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveAndContinue()}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{t.clothing.welcomeSave}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
