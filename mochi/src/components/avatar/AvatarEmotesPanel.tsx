// Quick-wheel emotes equip panel (up to 4 emotes) with live turntable preview triggers.

import React from 'react';
import { Check, Play, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { AvatarCatalogItem } from '../../api/types';
import { STARTER_EMOTES } from '../../engine/avatar/avatarEmotes';
import type { StagePreviewPose } from '../../engine/avatar/avatarPortraitCapture';

export interface AvatarEmotesPanelProps {
  catalog: AvatarCatalogItem[];
  selectedIds: string[];
  onToggle: (emoteId: string) => void;
  onPreview: (pose: StagePreviewPose) => void;
}

function emoteToPose(emoteId: string): StagePreviewPose {
  if (emoteId.includes('wave')) return 'wave';
  if (emoteId.includes('dance')) return 'dance';
  if (emoteId.includes('cheer')) return 'cheer';
  if (emoteId.includes('spin')) return 'spin';
  return 'idle';
}

export const AvatarEmotesPanel: React.FC<AvatarEmotesPanelProps> = ({
  catalog,
  selectedIds,
  onToggle,
  onPreview
}) => {
  const { t } = useI18n();
  const catalogEmotes = catalog.filter((item) => item.kind === 'emote');
  const items = [
    ...STARTER_EMOTES.map((e) => ({ id: e.id, label: e.label, durationSec: e.durationSec })),
    ...catalogEmotes.map((e) => ({ id: e.id, label: e.name, durationSec: 2.0 }))
  ];

  return (
    <div className="space-y-3" data-testid="avatar-emotes-panel">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">
            {t.clothing.emotesTitle}
          </h3>
          <p className="text-xs text-[color:var(--mochi-text-sub)]">{t.clothing.emotesHint}</p>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text-sub)]">
          {selectedIds.length}/4
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((emote) => {
          const active = selectedIds.includes(emote.id);
          const maxed = !active && selectedIds.length >= 4;
          return (
            <div
              key={emote.id}
              className={`flex items-center justify-between gap-2 p-3 rounded-2xl border transition-mochi-ui ${
                active
                  ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_12%,var(--mochi-card))]'
                  : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]'
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                disabled={maxed}
                onClick={() => onToggle(emote.id)}
                className="flex-1 flex items-center gap-2.5 text-start min-w-0 disabled:opacity-50"
              >
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                  active
                    ? 'bg-[var(--mochi-blue)] text-[color:var(--mochi-on-accent)] border-transparent'
                    : 'bg-[var(--mochi-bg)] text-[color:var(--mochi-text-sub)] border-[color:var(--mochi-border)]'
                }`}>
                  {active ? <Check className="w-4 h-4" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[color:var(--mochi-text)] truncate">{emote.label}</span>
                  <span className="block text-[10px] font-mono text-[color:var(--mochi-text-muted)]">{emote.durationSec.toFixed(1)}s</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onPreview(emoteToPose(emote.id))}
                aria-label={`${emote.label}`}
                className="p-2 rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-bg)] hover:border-[color:var(--mochi-blue)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)] transition-mochi-ui shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
