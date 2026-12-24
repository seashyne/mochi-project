// Compact "Currently Wearing" pill strip showing equipped items across all 10 wearable slots
// with one-click removal.

import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { AccessoryKind, AvatarCatalogItem } from '../../api/types';
import { ALL_WEARABLE_KINDS, slotFieldForKind, type AvatarDraft, type WearableSlotField } from './avatarDraft';

export interface AvatarWearingStripProps {
  draft: AvatarDraft;
  catalog: AvatarCatalogItem[];
  onUnequip: (field: WearableSlotField) => void;
}

export const AvatarWearingStrip: React.FC<AvatarWearingStripProps> = ({ draft, catalog, onUnequip }) => {
  const { t } = useI18n();

  const labelForKind = (kind: AccessoryKind): string => {
    switch (kind) {
      case 'hat': return t.avatarEditor.hats;
      case 'hair': return t.clothing.hairSlot;
      case 'face': return t.clothing.faceSlot;
      case 'shirt': return t.avatarEditor.shirts;
      case 'pants': return t.clothing.pantsSlot;
      case 'back': return t.clothing.backSlot;
      case 'skin': return t.clothing.skinSlot;
      case 'headDecal': return t.clothing.headDecalSlot;
      case 'wrist': return t.clothing.wristSlot;
      case 'waist': return t.clothing.waistSlot;
    }
  };

  const equipped = ALL_WEARABLE_KINDS.map((kind) => {
    const field = slotFieldForKind(kind);
    const id = draft[field];
    if (!id) return null;
    const item = catalog.find((entry) => entry.id === id);
    return { kind, field, id, name: item?.name ?? id, slotLabel: labelForKind(kind) };
  }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <div
      data-testid="avatar-wearing-strip"
      className="p-3 rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--mochi-text-muted)]">
          {t.clothing.wearingTitle}
        </span>
        <span className="text-[10px] font-mono text-[color:var(--mochi-text-muted)]">
          {equipped.length}/{ALL_WEARABLE_KINDS.length}
        </span>
      </div>

      {equipped.length === 0 ? (
        <p className="text-[11px] text-[color:var(--mochi-text-muted)]">{t.clothing.wearingEmpty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {equipped.map((entry) => (
            <button
              key={entry.field}
              type="button"
              onClick={() => onUnequip(entry.field)}
              title={`${entry.slotLabel}: ${entry.name}`}
              className="inline-flex items-center gap-1.5 ps-2.5 pe-1.5 py-1 rounded-full bg-[var(--mochi-bg)] border border-[color:var(--mochi-border-light)] hover:border-rose-500/50 text-[11px] text-[color:var(--mochi-text)] transition-mochi-ui"
            >
              <span className="text-[10px] text-[color:var(--mochi-text-muted)]">{entry.slotLabel}</span>
              <span className="font-semibold max-w-[100px] truncate">{entry.name}</span>
              <X className="w-3 h-3 text-[color:var(--mochi-text-muted)] hover:text-rose-400" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
