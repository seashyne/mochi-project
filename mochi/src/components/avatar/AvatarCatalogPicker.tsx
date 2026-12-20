// Visual accessory picker grid for equippable hats and shirts with custom cosmetic vector icons

import React from 'react';
import { Ban, Check, Paintbrush } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { AccessoryKind, AvatarCatalogItem } from '../../api/types';
import { ShopItemThumbnail } from '../shop/ShopItemThumbnail';
import { openOutfitStudio } from '../../routes/outfitRouting';

export interface AvatarCatalogPickerProps {
  kind: AccessoryKind;
  items: AvatarCatalogItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onCreate?: () => void;
}

export const AvatarCatalogPicker: React.FC<AvatarCatalogPickerProps> = ({
  kind,
  items,
  selectedId,
  onSelect,
  onCreate = () => openOutfitStudio(() => {})
}) => {
  const { t } = useI18n();
  const safeItems = Array.isArray(items) ? items : [];
  const options = safeItems.filter((item) => item.kind === kind);
  const heading = kind === 'hat' ? t.avatarEditor.hats
    : kind === 'skin' ? t.clothing.skinSlot
      : kind === 'headDecal' ? t.clothing.headDecalSlot
        : kind === 'wrist' ? t.clothing.wristSlot
          : kind === 'waist' ? t.clothing.waistSlot
            : t.avatarEditor.shirts;
  // A delisted or unreadable asset disappears from the registry-backed catalog.
  // Show the stored id as a removable chip instead of silently losing the slot.
  const unavailableSelection = selectedId !== '' && !options.some((item) => item.id === selectedId);

  return (
    <div className="space-y-2" data-testid={`avatar-catalog-${kind}`}>
      <div className="text-xs font-bold text-slate-600 dark:text-slate-300">{heading}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onSelect('')}
          aria-pressed={selectedId === ''}
          className={`flex items-center gap-2 p-2 rounded-xl border text-start text-xs font-semibold transition-mochi-ui ${
            selectedId === ''
              ? 'border-tone-accent/60 bg-tone-accent/12 text-tone-accent shadow-sm'
              : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/50 dark:bg-white/[0.02] text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
          }`}
        >
          <span className="w-8 h-8 rounded-lg border border-dashed border-slate-400/60 dark:border-slate-500/60 flex items-center justify-center shrink-0">
            <Ban className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          </span>
          <span className="truncate flex-1">{t.avatarEditor.none}</span>
          {selectedId === '' && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        </button>

        {unavailableSelection && (
          <button
            type="button"
            onClick={() => onSelect('')}
            title={selectedId}
            aria-label={`${t.avatarEditor.none}: ${selectedId}`}
            data-testid={`avatar-unavailable-${kind}`}
            className="col-span-full flex items-center gap-2 p-2 rounded-xl border border-dashed border-slate-400/60 dark:border-slate-500/60 text-start text-xs text-slate-500 dark:text-slate-400"
          >
            <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate flex-1 font-mono text-[11px]">{selectedId}</span>
            <span className="shrink-0">{t.avatarEditor.none}</span>
          </button>
        )}

        {options.length === 0 && (
          <div className="col-span-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[color:var(--mochi-border)] p-2.5" data-testid={`avatar-catalog-empty-${kind}`}>
            <span className="text-xs text-tone-text-sub">{t.clothing.emptySlotHint}</span>
            {(kind === 'shirt' || kind === 'skin' || kind === 'headDecal') && (
              <button
                type="button"
                onClick={onCreate}
                className="mochi-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold"
              >
                <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" /> {t.clothing.paintYourOwn}
              </button>
            )}
          </div>
        )}

        {options.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={isSelected}
              title={item.name}
              className={`flex items-center gap-2 p-2 rounded-xl border text-start text-xs font-semibold transition-mochi-ui ${
                isSelected
                  ? 'border-tone-accent/60 bg-tone-accent/12 text-tone-accent shadow-sm'
                  : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/50 dark:bg-white/[0.02] text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-tone-bg/70 overflow-hidden shrink-0">
                <ShopItemThumbnail
                  itemId={item.id}
                  slot={item.kind}
                  name={item.name}
                  style={item.style}
                  color={item.color}
                  size="sm"
                />
              </span>
              <span className="truncate flex-1">{item.name}</span>
              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AvatarCatalogPicker;
