// Compact Modal wrapper around AvatarWorkbench for in-game / quick-profile avatar edits.

import React from 'react';
import { Shirt, X } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { AvatarWorkbench } from './AvatarWorkbench';

export interface AvatarEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AvatarEditorModal: React.FC<AvatarEditorModalProps> = ({ isOpen, onClose }) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-tone-bg/85 backdrop-blur-md">
      <div className="mochi-glass-panel rounded-2xl w-full max-w-5xl lg:h-[min(86dvh,46rem)] max-h-[92dvh] overflow-hidden shadow-mochi-glass flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-tone-accent/15 border border-tone-accent/30 flex items-center justify-center text-tone-hud shrink-0">
              <Shirt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[color:var(--mochi-text)] tracking-tight truncate">
                {t.avatarEditor.title}
              </h2>
              <p className="text-xs text-[color:var(--mochi-text-muted)] truncate">
                {t.avatarEditor.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.avatarEditor.close}
            className="p-2 rounded-xl text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AvatarWorkbench active={isOpen} />
      </div>
    </div>
  );
};

export default AvatarEditorModal;
