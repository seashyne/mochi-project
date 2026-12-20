// Per-part body color editor styled with Modern Gaming Clean semantic --mochi-* tokens.

import React from 'react';
import { useI18n } from '../../i18n/context';
import { HumanoidPart, UserAvatarColors } from '../../engine/avatar/avatarBuilder';

const PARTS: HumanoidPart[] = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

const PRESET_COLORS = [
  '#fcd34d', '#0284c7', '#1e293b', '#ef4444',
  '#10b981', '#8b5cf6', '#f8fafc', '#f472b6'
];

export interface AvatarColorControlsProps {
  colors: UserAvatarColors;
  onChange: (part: HumanoidPart, hexColor: string) => void;
}

function toInputColor(hex: string): string {
  const value = hex.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
  }
  return value.toLowerCase();
}

export const AvatarColorControls: React.FC<AvatarColorControlsProps> = ({ colors, onChange }) => {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="avatar-color-controls">
      {PARTS.map((part) => {
        const colorKey = `${part}Color` as keyof UserAvatarColors;
        const value = String(colors[colorKey] || '#ffffff');
        const label = t.avatarEditor[part];

        return (
          <div
            key={part}
            className="p-3 rounded-2xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-[color:var(--mochi-border-light)] shrink-0"
                  style={{ backgroundColor: toInputColor(value) }}
                />
                <span className="text-xs font-bold text-[color:var(--mochi-text)] truncate">{label}</span>
              </div>
              <span className="text-[11px] font-mono text-[color:var(--mochi-text-muted)]">{value}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange(part, hex)}
                  aria-label={`${label} ${hex}`}
                  aria-pressed={toInputColor(value) === hex}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-lg border transition-studio-transform duration-fast hover:scale-110 ${
                    toInputColor(value) === hex
                      ? 'border-[color:var(--mochi-blue)] ring-2 ring-[var(--mochi-glow-cyan)]'
                      : 'border-[color:var(--mochi-border-light)]'
                  }`}
                />
              ))}
              <input
                type="color"
                value={toInputColor(value)}
                onChange={(event) => onChange(part, event.target.value)}
                aria-label={`${label} ${t.avatarEditor.customColor}`}
                title={t.avatarEditor.customColor}
                className="w-7 h-6 rounded-lg cursor-pointer bg-[var(--mochi-bg)] border border-[color:var(--mochi-border-light)]"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default AvatarColorControls;
