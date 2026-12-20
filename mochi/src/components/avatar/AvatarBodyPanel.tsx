// Body tab panel: unified quick skin-tone row, 6-part colors, and 6 modular body-part selectors.

import React from 'react';
import { useI18n } from '../../i18n/context';
import type { AvatarCatalogItem, BodyPartId } from '../../api/types';
import { BODY_PART_NAMES } from '../../engine/avatar/rigContract';
import type { HumanoidPart } from '../../engine/avatar/avatarBuilder';
import type { ClothingTranslations } from '../../i18n/clothingTypes';
import { AvatarColorControls } from './AvatarColorControls';
import { UNIFIED_SKIN_TONES, type AvatarDraft } from './avatarDraft';

const PART_LABEL: Record<BodyPartId, keyof ClothingTranslations> = {
  head: 'partHead',
  torso: 'partTorso',
  leftArm: 'partLeftArm',
  rightArm: 'partRightArm',
  leftLeg: 'partLeftLeg',
  rightLeg: 'partRightLeg'
};

export interface AvatarBodyPanelProps {
  draft: AvatarDraft;
  catalog: AvatarCatalogItem[];
  onSkinTone: (hex: string) => void;
  onColorChange: (part: HumanoidPart, hexColor: string) => void;
  onPartSelect: (part: BodyPartId, id: string) => void;
}

export const AvatarBodyPanel: React.FC<AvatarBodyPanelProps> = ({
  draft,
  catalog,
  onSkinTone,
  onColorChange,
  onPartSelect
}) => {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <div className="p-3 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[color:var(--mochi-text)]">{t.clothing.skinToneLabel}</span>
          <span className="text-[11px] text-[color:var(--mochi-text-muted)]">{t.clothing.skinToneAll}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {UNIFIED_SKIN_TONES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onSkinTone(hex)}
              aria-label={`${t.clothing.skinToneLabel} ${hex}`}
              style={{ backgroundColor: hex }}
              className="w-7 h-7 rounded-full border border-[color:var(--mochi-border-light)] hover:scale-110 transition-studio-transform duration-fast"
            />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
          {t.avatarEditor.bodyColors}
        </h3>
        <AvatarColorControls colors={draft} onChange={onColorChange} />
      </div>

      <div className="space-y-3 pt-2 border-t border-[color:var(--mochi-border)]">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
          {t.clothing.bodyParts}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="avatar-body-parts">
          {BODY_PART_NAMES.map((part) => (
            <label key={part} className="flex flex-col gap-1.5 text-xs font-semibold text-[color:var(--mochi-text-sub)]">
              {t.clothing[PART_LABEL[part]]}
              <select
                value={draft.partIds[part] ?? ''}
                onChange={(e) => onPartSelect(part, e.target.value)}
                className="mochi-input-soft text-xs"
              >
                <option value="">{t.clothing.defaultPart}</option>
                {catalog.filter((item) => (item.kind as string) === part).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
