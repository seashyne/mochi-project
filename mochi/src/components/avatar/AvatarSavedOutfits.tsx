// Saved Outfits ("My Looks") gallery: save current avatar draft, preview shaded bust
// portraits, equip in one click, or remove. Persists cleanly per user in this browser.

import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { buildAvatarSnapshotSvg } from '../../engine/avatar/avatarSnapshot';
import type { AvatarDraft } from './avatarDraft';
import { deleteOutfit, listSavedOutfits, saveOutfit, type SavedAvatarOutfit } from './avatarOutfits';

export interface AvatarSavedOutfitsProps {
  userId?: string | null;
  currentDraft: AvatarDraft;
  onApply: (draft: AvatarDraft) => void;
}

export const AvatarSavedOutfits: React.FC<AvatarSavedOutfitsProps> = ({
  userId,
  currentDraft,
  onApply
}) => {
  const { t } = useI18n();
  const [outfits, setOutfits] = useState<SavedAvatarOutfit[]>([]);
  const [name, setName] = useState('');

  useEffect(() => {
    setOutfits(listSavedOutfits(userId));
  }, [userId]);

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setOutfits(saveOutfit(userId, clean, currentDraft));
    setName('');
  };

  const handleDelete = (outfitId: string) => {
    setOutfits(deleteOutfit(userId, outfitId));
  };

  return (
    <div className="space-y-3 pt-4 border-t border-[color:var(--mochi-border)]" data-testid="avatar-saved-outfits">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
          {t.clothing.savedOutfitsTitle}
        </h3>
        <span className="text-[11px] text-[color:var(--mochi-text-muted)]">{t.clothing.outfitLocalNote}</span>
      </div>

      <form onSubmit={handleSave} className="flex flex-wrap sm:flex-nowrap gap-2">
        <input
          type="text"
          value={name}
          maxLength={32}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.clothing.outfitNamePlaceholder}
          className="mochi-input-soft flex-1 min-w-[180px] text-xs"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 disabled:opacity-50"
        >
          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.clothing.saveCurrentLook}</span>
        </button>
      </form>

      {outfits.length === 0 ? (
        <p className="text-xs text-[color:var(--mochi-text-muted)] rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3">
          {t.clothing.savedOutfitsEmpty}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {outfits.map((outfit) => {
            const thumb = buildAvatarSnapshotSvg(outfit.name, {
              headColor: outfit.draft.headColor,
              torsoColor: outfit.draft.torsoColor,
              leftArmColor: outfit.draft.leftArmColor,
              rightArmColor: outfit.draft.rightArmColor,
              hatId: outfit.draft.hatId || undefined,
              hairId: outfit.draft.hairId || undefined,
              faceId: outfit.draft.faceId || undefined,
              backId: outfit.draft.backId || undefined,
              shirtId: outfit.draft.shirtId || undefined
            });
            return (
              <div
                key={outfit.id}
                className="flex flex-col gap-2 p-2.5 rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]"
              >
                <img
                  src={thumb}
                  alt={outfit.name}
                  className="w-full aspect-square rounded-xl border border-[color:var(--mochi-border)] object-cover bg-[var(--mochi-bg)]"
                />
                <div className="text-xs font-bold text-[color:var(--mochi-text)] truncate">{outfit.name}</div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApply(outfit.draft)}
                    className="mochi-btn-primary flex-1 py-1.5 rounded-lg text-[11px] font-bold"
                  >
                    {t.clothing.wearOutfit}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(outfit.id)}
                    aria-label={`${t.clothing.deleteOutfit}: ${outfit.name}`}
                    className="p-1.5 rounded-lg border border-[color:var(--mochi-border)] hover:bg-rose-500/15 hover:text-rose-400 text-[color:var(--mochi-text-muted)] transition-mochi-ui"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
