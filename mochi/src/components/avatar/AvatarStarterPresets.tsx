// Visual grid of 1-click starter avatar look presets with proportional mini-humanoid silhouettes.

import React from 'react';
import { Check } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { UserAvatarColors } from '../../engine/avatar/avatarBuilder';
import { AVATAR_STARTER_PRESETS, matchesPreset, type AvatarStarterPreset } from './avatarStarterPresets';

export interface AvatarStarterPresetsProps {
  colors: Partial<UserAvatarColors>;
  onSelect: (preset: AvatarStarterPreset) => void;
  compact?: boolean;
}

export const AvatarStarterPresets: React.FC<AvatarStarterPresetsProps> = ({
  colors,
  onSelect,
  compact = false
}) => {
  const { t } = useI18n();

  return (
    <div className="space-y-3" data-testid="avatar-starter-presets">
      {!compact && (
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-[color:var(--mochi-text)]">{t.clothing.presetsTitle}</h3>
          <p className="text-xs text-[color:var(--mochi-text-sub)]">{t.clothing.presetsHint}</p>
        </div>
      )}

      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
        {AVATAR_STARTER_PRESETS.map((preset) => {
          const active = matchesPreset(colors, preset);
          const { headColor, torsoColor, leftArmColor, rightArmColor, leftLegColor, rightLegColor } = preset.colors;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              data-testid={`avatar-preset-${preset.id}`}
              onClick={() => onSelect(preset)}
              className={`group relative flex flex-col items-center gap-2.5 p-3 rounded-2xl border text-center transition-mochi-ui duration-fast ease-mochi-out ${
                active
                  ? 'bg-[color-mix(in_oklab,var(--mochi-blue)_14%,var(--mochi-card))] border-[color:var(--mochi-blue)] shadow-sm'
                  : 'bg-[var(--mochi-surface)] border-[color:var(--mochi-border)] hover:bg-[var(--mochi-card)] hover:border-[color:var(--mochi-border-light)]'
              }`}
            >
              {active && (
                <span className="absolute top-2 end-2 w-5 h-5 rounded-full bg-[var(--mochi-blue)] text-[color:var(--mochi-on-accent)] inline-flex items-center justify-center">
                  <Check className="w-3 h-3" aria-hidden="true" />
                </span>
              )}

              {/* Mini proportional R6 character preview */}
              <div className="w-16 h-16 rounded-xl bg-[var(--mochi-bg)] border border-[color:var(--mochi-border)] flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
                  <rect x="24" y="6" width="16" height="15" rx="4" fill={headColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <circle cx="29" cy="13" r="1.4" fill="rgba(17,18,20,0.75)" />
                  <circle cx="35" cy="13" r="1.4" fill="rgba(17,18,20,0.75)" />
                  <rect x="21" y="23" width="22" height="20" rx="3" fill={torsoColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="11" y="23" width="8.5" height="19" rx="2.5" fill={leftArmColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="44.5" y="23" width="8.5" height="19" rx="2.5" fill={rightArmColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="21.5" y="45" width="9.5" height="14" rx="2.2" fill={leftLegColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="33" y="45" width="9.5" height="14" rx="2.2" fill={rightLegColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                </svg>
              </div>

              <span className="text-xs font-bold text-[color:var(--mochi-text)] truncate w-full">
                {t.clothing[preset.labelKey]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
