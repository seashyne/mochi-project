// In-game radial/card Emote Wheel overlay toggled with `B` in PlayerViewport (M31).

import React from 'react';
import { Smile, X } from 'lucide-react';
import { STARTER_EMOTES } from '../../engine/avatar/avatarEmotes';

export interface EmoteOption {
  id: string;
  label: string;
}

export interface EmoteWheelOverlayProps {
  isOpen: boolean;
  equippedEmotes?: string[];
  customEmotes?: EmoteOption[];
  activeEmoteId: string | null;
  onTriggerEmote: (emoteId: string) => void;
  onClose: () => void;
}

export const EmoteWheelOverlay: React.FC<EmoteWheelOverlayProps> = ({
  isOpen,
  equippedEmotes,
  customEmotes,
  activeEmoteId,
  onTriggerEmote,
  onClose
}) => {
  if (!isOpen) return null;
  const starters = STARTER_EMOTES.filter((e) => !equippedEmotes?.length || equippedEmotes.includes(e.id) || e.id === 'emote_wave');
  const owned = (customEmotes ?? []).filter((e) => !starters.some((starter) => starter.id === e.id));
  const shown = starters.length + owned.length > 0 ? [...starters, ...owned] : STARTER_EMOTES;

  return (
    <div className="mochi-dialog-backdrop fixed inset-0 z-40 flex items-center justify-center pointer-events-auto" onClick={onClose}>
      <div className="mochi-dialog-surface w-72 rounded-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between text-xs font-bold mochi-hud-text">
          <span className="inline-flex items-center gap-1.5"><Smile className="w-4 h-4 mochi-hud-accent-text" /> Emotes (B)</span>
          <button type="button" onClick={onClose} className="mochi-hud-text-sub hover:mochi-hud-text"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {shown.map((emote, idx) => (
            <button
              key={emote.id}
              type="button"
              data-testid={`emote-option-${emote.id}`}
              onClick={() => { onTriggerEmote(emote.id); onClose(); }}
              className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors text-start ${
                activeEmoteId === emote.id
                  ? 'bg-[color:var(--player-active)] border-[color:var(--player-accent)] mochi-hud-text'
                  : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text-sub hover:mochi-hud-text'
              }`}
            >
              <span className="text-[10px] font-mono mochi-hud-text-sub me-1.5">{idx + 1}</span>
              {emote.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
