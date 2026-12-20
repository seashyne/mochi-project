// Shared 3D Avatar Customizer Workbench used by both Full-Page AvatarPage and quick AvatarEditorModal.

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { UserAvatar, type BodyPartId } from '../../api/types';
import { BODY_PART_NAMES } from '../../engine/avatar/rigContract';
import { resolveAvatarAccessories } from '../../api/avatars';
import {
  DEFAULT_AVATAR_COLORS,
  HumanoidPart,
  UserAvatarColors
} from '../../engine/avatar/avatarBuilder';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useAuthStore } from '../../store/useAuthStore';
import { AvatarPreviewCanvas } from './AvatarPreviewCanvas';
import { AvatarColorControls } from './AvatarColorControls';
import { AvatarCatalogPicker } from './AvatarCatalogPicker';
import type { ClothingTranslations } from '../../i18n/clothingTypes';

const PART_LABEL: Record<BodyPartId, keyof ClothingTranslations> = {
  head: 'partHead', torso: 'partTorso', leftArm: 'partLeftArm',
  rightArm: 'partRightArm', leftLeg: 'partLeftLeg', rightLeg: 'partRightLeg'
};

export interface AvatarWorkbenchProps {
  active?: boolean;
  className?: string;
}

function toDraft(avatar: UserAvatar | null): UserAvatarColors {
  return {
    headColor: avatar?.headColor || DEFAULT_AVATAR_COLORS.headColor,
    torsoColor: avatar?.torsoColor || DEFAULT_AVATAR_COLORS.torsoColor,
    leftArmColor: avatar?.leftArmColor || DEFAULT_AVATAR_COLORS.leftArmColor,
    rightArmColor: avatar?.rightArmColor || DEFAULT_AVATAR_COLORS.rightArmColor,
    leftLegColor: avatar?.leftLegColor || DEFAULT_AVATAR_COLORS.leftLegColor,
    rightLegColor: avatar?.rightLegColor || DEFAULT_AVATAR_COLORS.rightLegColor,
    hatId: avatar?.hatId || '',
    shirtId: avatar?.shirtId || '',
    skinId: avatar?.skinId || '',
    headDecalId: avatar?.headDecalId || '',
    wristId: avatar?.wristId || '',
    waistId: avatar?.waistId || ''
  };
}

export const AvatarWorkbench: React.FC<AvatarWorkbenchProps> = ({ active = true, className = '' }) => {
  const { t } = useI18n();
  const avatar = useAvatarStore((state) => state.avatar);
  const signedInUserId = useAuthStore((state) => state.user?.id);
  const catalog = useAvatarStore((state) => state.catalog);
  const isLoading = useAvatarStore((state) => state.isLoading);
  const isSaving = useAvatarStore((state) => state.isSaving);
  const error = useAvatarStore((state) => state.error);
  const load = useAvatarStore((state) => state.load);
  const save = useAvatarStore((state) => state.save);
  const resetToStarter = useAvatarStore((state) => state.resetToStarter);

  const [draft, setDraft] = useState<UserAvatarColors>(() => toDraft(null));
  const [partIds, setPartIds] = useState<Partial<Record<BodyPartId, string>>>(() => ({}));
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!active) return;
    setJustSaved(false);
    void load();
  }, [active, load]);

  useEffect(() => {
    if (active) { setDraft(toDraft(avatar)); setPartIds({ ...(avatar?.partIds ?? {}) }); }
  }, [active, avatar]);

  const accessories = useMemo(
    () => resolveAvatarAccessories({ hatId: draft.hatId, shirtId: draft.shirtId, skinId: draft.skinId, headDecalId: draft.headDecalId, wristId: draft.wristId, waistId: draft.waistId }, catalog),
    [draft.hatId, draft.shirtId, draft.skinId, draft.headDecalId, draft.wristId, draft.waistId, catalog]
  );

  const handlePartSelect = (part: BodyPartId, id: string) => {
    setJustSaved(false);
    setPartIds((prev) => ({ ...prev, [part]: id || undefined }));
  };

  const isDirty = JSON.stringify(draft) !== JSON.stringify(toDraft(avatar))
    || JSON.stringify(partIds) !== JSON.stringify(avatar?.partIds ?? {});

  const handleColorChange = (part: HumanoidPart, hexColor: string) => {
    setJustSaved(false);
    setDraft((prev) => ({ ...prev, [`${part}Color`]: hexColor }));
  };

  const handleAccessorySelect = (field: 'hatId' | 'shirtId' | 'skinId' | 'headDecalId' | 'wristId' | 'waistId', id: string) => {
    setJustSaved(false);
    setDraft((prev) => ({ ...prev, [field]: id }));
  };

  const handleSave = async () => {
    const succeeded = await save({
      headColor: draft.headColor,
      torsoColor: draft.torsoColor,
      leftArmColor: draft.leftArmColor,
      rightArmColor: draft.rightArmColor,
      leftLegColor: draft.leftLegColor,
      rightLegColor: draft.rightLegColor,
      hatId: draft.hatId || '',
      shirtId: draft.shirtId || '',
      skinId: draft.skinId || '',
      headDecalId: draft.headDecalId || '',
      wristId: draft.wristId || '',
      waistId: draft.waistId || '',
      partIds
    });
    if (succeeded) setJustSaved(true);
  };

  return (
    <div className={`flex-1 min-h-0 flex flex-col ${className}`}>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        <div className="lg:w-[360px] shrink-0 p-5 border-b lg:border-b-0 lg:border-e border-[color:var(--mochi-border)] flex flex-col gap-3 bg-[var(--mochi-surface)]">
          <div className="relative flex-1 min-h-[260px] rounded-2xl border border-[color:var(--mochi-border)] bg-gradient-to-b from-tone-surface to-tone-bg overflow-hidden">
            <AvatarPreviewCanvas
              colors={draft}
              accessories={accessories}
              userId={signedInUserId}
              className="w-full h-full min-h-[260px]"
            />
            {isLoading && !avatar && (
              <div className="absolute inset-0 flex items-center justify-center bg-tone-bg/65 text-xs text-tone-text-sub gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.avatarEditor.loading}</span>
              </div>
            )}
          </div>
          <p className="text-xs text-center text-[color:var(--mochi-text-muted)]">
            {t.avatarEditor.previewHint}
          </p>
        </div>

        <div className="flex-1 min-w-0 lg:overflow-y-auto p-5 sm:p-6 space-y-5">
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
              {t.avatarEditor.bodyColors}
            </h3>
            <AvatarColorControls colors={draft} onChange={handleColorChange} />
          </section>

          <section className="space-y-3.5 pt-4 border-t border-[color:var(--mochi-border)]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
              {t.avatarEditor.accessories}
            </h3>
            <AvatarCatalogPicker
              kind="hat"
              items={catalog}
              selectedId={draft.hatId || ''}
              onSelect={(id) => handleAccessorySelect('hatId', id)}
            />
            <AvatarCatalogPicker
              kind="shirt"
              items={catalog}
              selectedId={draft.shirtId || ''}
              onSelect={(id) => handleAccessorySelect('shirtId', id)}
            />
            <AvatarCatalogPicker
              kind="skin"
              items={catalog}
              selectedId={draft.skinId || ''}
              onSelect={(id) => handleAccessorySelect('skinId', id)}
            />
            <AvatarCatalogPicker
              kind="headDecal"
              items={catalog}
              selectedId={draft.headDecalId || ''}
              onSelect={(id) => handleAccessorySelect('headDecalId', id)}
            />
            <AvatarCatalogPicker
              kind="wrist"
              items={catalog}
              selectedId={draft.wristId || ''}
              onSelect={(id) => handleAccessorySelect('wristId', id)}
            />
            <AvatarCatalogPicker
              kind="waist"
              items={catalog}
              selectedId={draft.waistId || ''}
              onSelect={(id) => handleAccessorySelect('waistId', id)}
            />
          </section>

          <section className="space-y-2.5 pt-4 border-t border-[color:var(--mochi-border)]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
              {t.clothing.bodyParts}
            </h3>
            <div className="grid grid-cols-2 gap-2" data-testid="avatar-body-parts">
              {BODY_PART_NAMES.map((part) => (
                <label key={part} className="flex flex-col gap-1 text-[10px] text-tone-text-sub">
                  {t.clothing[PART_LABEL[part]]}
                  <select
                    value={partIds[part] ?? ''}
                    onChange={(event) => handlePartSelect(part, event.target.value)}
                    className="mochi-input text-xs"
                  >
                    <option value="">{t.clothing.defaultPart}</option>
                    {catalog.filter((item) => (item.kind as string) === part).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>

      {error && (
        <div className="mx-6 mb-3 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 dark:text-rose-300">
          <span>{t.avatarEditor[error]}</span>
          <button type="button" onClick={() => void load()} className="font-bold underline shrink-0 hover:text-rose-400">
            {t.avatarEditor.retry}
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
        <button
          type="button"
          onClick={() => void resetToStarter()}
          disabled={isSaving}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.avatarEditor.reset}</span>
        </button>

        <div className="flex items-center gap-3">
          {justSaved && !isDirty && (
            <span className="text-xs font-bold text-emerald-500 dark:text-emerald-400">
              {t.avatarEditor.saved}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving || !isDirty}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSaving ? t.avatarEditor.saving : t.avatarEditor.save}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
