// Visual grid of 1-click starter avatar look presets with proportional mini-humanoid silhouettes.

import React from 'react';
import { EXPLORER_FRINGE, EXPLORER_PINS } from '../../engine/avatar/avatarSnapshot';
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
                  <rect x="21" y="23" width="22" height="20" rx="3" fill={torsoColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="11" y="23" width="8.5" height="19" rx="2.5" fill={leftArmColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="44.5" y="23" width="8.5" height="19" rx="2.5" fill={rightArmColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="21.5" y="45" width="9.5" height="14" rx="2.2" fill={leftLegColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <rect x="33" y="45" width="9.5" height="14" rx="2.2" fill={rightLegColor} stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
                  <path d="M15.25 27V35M48.75 27V35" stroke={torsoColor} strokeWidth="9" strokeLinecap="round" />
                  <path d="M11 37H19.5M44.5 37H53M21 57H31M32.5 57H43" stroke="#237573" strokeWidth="4" />
                  <path d="M21 60H31M32.5 60H43M32 25V43" stroke="#fff7de" strokeWidth="2" />
                  <path d="M24 24H40M28 25L25 31" stroke="#ff6535" strokeWidth="4" strokeLinecap="round" />
                  <circle cx="37" cy="31" r="2" fill="#143b47" stroke="#fff7de" />
                  <g transform="translate(11.2 -1.5) scale(.65)">
                    <rect x="18" y="12" width="28" height="26" rx="7" fill={headColor} />
                    <circle cx="26" cy="26" r="2.5" fill="#21182a" />
                    <circle cx="38" cy="26" r="2.5" fill="#21182a" />
                    <path d="M28 31Q32 35 36 31" stroke="#21182a" strokeWidth="2.4" fill="none" />
                    <path d={EXPLORER_FRINGE} fill="#562e36" />
                    <path d={EXPLORER_PINS} stroke="#ffb438" strokeWidth="1.5" />
                  </g>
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
