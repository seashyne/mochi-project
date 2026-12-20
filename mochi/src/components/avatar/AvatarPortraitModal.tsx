// Interactive 3D Avatar Portrait Studio Modal:
// Captures the player's live WebGL 3D avatar (headshot or full body, pose, studio backdrop),
// previews Circle & Card crops, and uploads directly to R2 via /api/v1/auth/avatar-photo.

import React, { useEffect, useState } from 'react';
import { Camera, Check, Loader2, RefreshCw, X } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { profileSessionsApi } from '../../api/profileSessions';
import { useAuthStore } from '../../store/useAuthStore';
import {
  STAGE_BACKDROPS,
  type PortraitCaptureOptions,
  type PortraitFraming,
  type PortraitPose,
  type StageBackdropId
} from '../../engine/avatar/avatarPortraitCapture';
import type { ClothingTranslations } from '../../i18n/clothingTypes';

export interface AvatarPortraitModalProps {
  isOpen: boolean;
  initialBackdrop: StageBackdropId;
  onCapture: (options: PortraitCaptureOptions) => string;
  onClose: () => void;
}

const POSES: Array<{ id: PortraitPose; labelKey: keyof ClothingTranslations }> = [
  { id: 'front', labelKey: 'portraitFront' },
  { id: 'threeQuarter', labelKey: 'portraitThreeQuarter' },
  { id: 'wave', labelKey: 'poseWave' },
  { id: 'cheer', labelKey: 'poseCheer' }
];

export const AvatarPortraitModal: React.FC<AvatarPortraitModalProps> = ({
  isOpen,
  initialBackdrop,
  onCapture,
  onClose
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [framing, setFraming] = useState<PortraitFraming>('headshot');
  const [pose, setPose] = useState<PortraitPose>('threeQuarter');
  const [backdrop, setBackdrop] = useState<StageBackdropId>(initialBackdrop);
  const [dataUrl, setDataUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  useEffect(() => {
    if (!isOpen) return undefined;
    setBackdrop(initialBackdrop);
    setStatus('idle');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, initialBackdrop, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const captured = onCapture({ framing, pose, backdrop, size: 256 });
    setDataUrl(captured);
    setStatus('idle');
  }, [isOpen, framing, pose, backdrop, onCapture]);

  if (!isOpen) return null;

  const handleApply = async () => {
    if (!user || !token) return;
    const img = dataUrl || onCapture({ framing, pose, backdrop, size: 256 });
    if (!img) {
      setStatus('error');
      return;
    }
    setStatus('saving');
    try {
      const res = await profileSessionsApi.uploadAvatarPhoto(img, token);
      if (res?.user) updateUser(res.user);
      else if (res?.avatarUrl) updateUser({ avatarUrl: res.avatarUrl });
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div
      data-testid="avatar-portrait-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      style={{ overscrollBehavior: 'contain' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-portrait-title"
        className="mochi-modal-pop w-full max-w-2xl max-h-[90dvh] rounded-2xl bg-[var(--mochi-panel)] border border-[color:var(--mochi-border-light)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[color-mix(in_oklab,var(--mochi-blue)_16%,transparent)] text-[color:var(--mochi-blue-hover,var(--mochi-blue))] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="avatar-portrait-title" className="text-base font-extrabold text-[color:var(--mochi-text)] truncate">
                {t.clothing.portraitTitle}
              </h2>
              <p className="text-xs text-[color:var(--mochi-text-sub)]">{t.clothing.portraitSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.avatarEditor.close}
            className="p-2 rounded-xl text-[color:var(--mochi-text-muted)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-mochi-ui"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col items-center gap-2 p-4 rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-bg)]">
              <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-[color:var(--mochi-blue)] bg-[var(--mochi-surface)] shadow-lg flex items-center justify-center">
                {dataUrl ? (
                  <img src={dataUrl} alt={t.clothing.portraitPreviewCircle} className="w-full h-full object-cover" />
                ) : (
                  <RefreshCw className="w-5 h-5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
                )}
              </div>
              <span className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)]">
                {t.clothing.portraitPreviewCircle}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 p-4 rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-bg)]">
              <div className={`w-28 ${framing === 'fullbody' ? 'h-36' : 'h-28'} rounded-2xl overflow-hidden border border-[color:var(--mochi-border-light)] bg-[var(--mochi-surface)] shadow-lg flex items-center justify-center`}>
                {dataUrl ? (
                  <img src={dataUrl} alt={t.clothing.portraitPreviewCard} className="w-full h-full object-cover" />
                ) : (
                  <RefreshCw className="w-5 h-5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
                )}
              </div>
              <span className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)]">
                {t.clothing.portraitPreviewCard}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[color:var(--mochi-text)]">{t.clothing.portraitFraming}</span>
              <div className="grid grid-cols-2 gap-2">
                {(['headshot', 'fullbody'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={framing === mode}
                    onClick={() => setFraming(mode)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-mochi-ui ${
                      framing === mode
                        ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_16%,var(--mochi-card))] text-[color:var(--mochi-text)]'
                        : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                    }`}
                  >
                    {mode === 'headshot' ? t.clothing.portraitHeadshot : t.clothing.portraitFullBody}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[color:var(--mochi-text)]">{t.clothing.portraitPose}</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {POSES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={pose === p.id}
                    onClick={() => setPose(p.id)}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-mochi-ui ${
                      pose === p.id
                        ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_16%,var(--mochi-card))] text-[color:var(--mochi-text)]'
                        : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                    }`}
                  >
                    {t.clothing[p.labelKey]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[color:var(--mochi-text)]">{t.clothing.portraitBackdrop}</span>
              <div className="flex flex-wrap items-center gap-2.5">
                {STAGE_BACKDROPS.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    aria-pressed={backdrop === spec.id}
                    aria-label={spec.id}
                    onClick={() => setBackdrop(spec.id)}
                    style={{ background: spec.swatch }}
                    className={`w-9 h-9 rounded-xl border transition-studio-transform duration-fast hover:scale-105 ${
                      backdrop === spec.id
                        ? 'border-[color:var(--mochi-blue)] ring-2 ring-[var(--mochi-glow-cyan)]'
                        : 'border-[color:var(--mochi-border-light)]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {!user && (
            <p className="text-xs text-[color:var(--mochi-text-muted)]">{t.clothing.portraitSignIn}</p>
          )}
          {status === 'error' && (
            <p className="text-xs text-rose-400 font-semibold">{t.clothing.portraitError}</p>
          )}
          {status === 'done' && (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-bold">
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{t.clothing.portraitApplied}</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
          <button type="button" onClick={onClose} className="mochi-btn-secondary px-4 py-2 rounded-xl text-xs font-bold">
            {t.avatarEditor.close}
          </button>
          <button
            type="button"
            disabled={!user || !token || status === 'saving'}
            onClick={() => void handleApply()}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            {status === 'saving' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Camera className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{status === 'saving' ? t.clothing.portraitUploading : t.clothing.portraitApply}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
