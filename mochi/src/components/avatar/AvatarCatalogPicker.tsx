// Visual accessory picker grid styled with Modern Gaming Clean semantic --mochi-* tokens.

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
    : kind === 'hair' ? t.clothing.hairSlot
      : kind === 'face' ? t.clothing.faceSlot
        : kind === 'pants' ? t.clothing.pantsSlot
          : kind === 'back' ? t.clothing.backSlot
            : kind === 'skin' ? t.clothing.skinSlot
              : kind === 'headDecal' ? t.clothing.headDecalSlot
                : kind === 'wrist' ? t.clothing.wristSlot
                  : kind === 'waist' ? t.clothing.waistSlot
                    : t.avatarEditor.shirts;
  const unavailableSelection = selectedId !== '' && !options.some((item) => item.id === selectedId);

  return (
    <div className="space-y-2" data-testid={`avatar-catalog-${kind}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[color:var(--mochi-text)]">{heading}</span>
        {options.length > 0 && (
          <span className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">{options.length}</span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onSelect('')}
          aria-pressed={selectedId === ''}
          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-start text-xs font-semibold transition-mochi-ui ${
            selectedId === ''
              ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_14%,var(--mochi-card))] text-[color:var(--mochi-text)] shadow-sm'
              : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text-sub)] hover:bg-[var(--mochi-card)] hover:border-[color:var(--mochi-border-light)]'
          }`}
        >
          <span className="w-8 h-8 rounded-lg border border-[color:var(--mochi-border-light)] bg-[var(--mochi-bg)] flex items-center justify-center shrink-0">
            <Ban className="w-3.5 h-3.5 text-[color:var(--mochi-text-muted)]" aria-hidden="true" />
          </span>
          <span className="truncate flex-1">{t.avatarEditor.none}</span>
          {selectedId === '' && <Check className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />}
        </button>

        {unavailableSelection && (
          <button
            type="button"
            onClick={() => onSelect('')}
            title={selectedId}
            aria-label={`${t.avatarEditor.none}: ${selectedId}`}
            data-testid={`avatar-unavailable-${kind}`}
            className="col-span-full flex items-center gap-2 p-2.5 rounded-xl border border-[color:var(--mochi-border-light)] bg-[var(--mochi-surface)] text-start text-xs text-[color:var(--mochi-text-sub)]"
          >
            <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate flex-1 font-mono text-[11px]">{selectedId}</span>
            <span className="shrink-0 font-semibold">{t.avatarEditor.none}</span>
          </button>
        )}

        {options.length === 0 && (
          <div
            className="col-span-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3"
            data-testid={`avatar-catalog-empty-${kind}`}
          >
            <span className="text-xs text-[color:var(--mochi-text-muted)]">{t.clothing.emptySlotHint}</span>
            {(kind === 'shirt' || kind === 'pants' || kind === 'skin' || kind === 'headDecal') && (
              <button
                type="button"
                onClick={onCreate}
                className="mochi-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
              >
                <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.clothing.paintYourOwn}</span>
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
              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-start text-xs font-semibold transition-mochi-ui ${
                isSelected
                  ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_14%,var(--mochi-card))] text-[color:var(--mochi-text)] shadow-sm'
                  : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] hover:border-[color:var(--mochi-border-light)]'
              }`}
            >
              <span className="w-8 h-8 rounded-lg border border-[color:var(--mochi-border)] bg-[var(--mochi-bg)] overflow-hidden shrink-0">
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
              {isSelected && <Check className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))] shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AvatarCatalogPicker;
