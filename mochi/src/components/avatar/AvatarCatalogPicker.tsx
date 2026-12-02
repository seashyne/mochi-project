// Visual accessory picker grid for equippable hats and shirts with custom cosmetic vector icons

import React from 'react';
import { Ban, Check } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { AccessoryKind, AvatarCatalogItem } from '../../api/types';
import { ShopItemThumbnail } from '../shop/ShopItemThumbnail';

export interface AvatarCatalogPickerProps {
  kind: AccessoryKind;
  items: AvatarCatalogItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export const AvatarCatalogPicker: React.FC<AvatarCatalogPickerProps> = ({
  kind,
  items,
  selectedId,
  onSelect
}) => {
  const { t } = useI18n();
  const safeItems = Array.isArray(items) ? items : [];
  const options = safeItems.filter((item) => item.kind === kind);
  const heading = kind === 'hat' ? t.avatarEditor.hats : t.avatarEditor.shirts;

  return (
    <div className="space-y-2" data-testid={`avatar-catalog-${kind}`}>
      <div className="text-xs font-bold text-slate-600 dark:text-slate-300">{heading}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onSelect('')}
          aria-pressed={selectedId === ''}
          className={`flex items-center gap-2 p-2 rounded-xl border text-start text-xs font-semibold transition-all ${
            selectedId === ''
              ? 'border-[#00a2ff]/60 bg-[#00a2ff]/12 text-[#0284c7] dark:text-[#38bdf8] shadow-sm'
              : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/50 dark:bg-white/[0.02] text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
          }`}
        >
          <span className="w-8 h-8 rounded-lg border border-dashed border-slate-400/60 dark:border-slate-500/60 flex items-center justify-center shrink-0">
            <Ban className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          </span>
          <span className="truncate flex-1">{t.avatarEditor.none}</span>
          {selectedId === '' && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        </button>

        {options.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={isSelected}
              title={item.name}
              className={`flex items-center gap-2 p-2 rounded-xl border text-start text-xs font-semibold transition-all ${
                isSelected
                  ? 'border-[#00a2ff]/60 bg-[#00a2ff]/12 text-[#0284c7] dark:text-[#38bdf8] shadow-sm'
                  : 'border-slate-200 dark:border-white/[0.08] bg-slate-100/50 dark:bg-white/[0.02] text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-[#0c111d]/70 overflow-hidden shrink-0">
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
