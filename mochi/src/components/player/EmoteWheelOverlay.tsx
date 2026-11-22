// In-game radial/card Emote Wheel overlay toggled with `B` in PlayerViewport (M31).

import React from 'react';
import { Smile, X } from 'lucide-react';
import { STARTER_EMOTES } from '../../engine/avatar/avatarEmotes';

export interface EmoteWheelOverlayProps {
  isOpen: boolean;
  equippedEmotes?: string[];
  activeEmoteId: string | null;
  onTriggerEmote: (emoteId: string) => void;
  onClose: () => void;
}

export const EmoteWheelOverlay: React.FC<EmoteWheelOverlayProps> = ({
  isOpen,
  equippedEmotes,
  activeEmoteId,
  onTriggerEmote,
  onClose
}) => {
  if (!isOpen) return null;
  const list = STARTER_EMOTES.filter((e) => !equippedEmotes?.length || equippedEmotes.includes(e.id) || e.id === 'emote_wave');
  const shown = list.length > 0 ? list : STARTER_EMOTES;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 backdrop-blur-xs pointer-events-auto" onClick={onClose}>
      <div className="w-72 rounded-2xl bg-[#111622]/95 border border-white/15 p-4 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between text-xs font-bold text-white">
          <span className="inline-flex items-center gap-1.5"><Smile className="w-4 h-4 text-[#00a2ff]" /> Emotes (B)</span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {shown.map((emote, idx) => (
            <button
              key={emote.id}
              type="button"
              onClick={() => { onTriggerEmote(emote.id); onClose(); }}
              className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors text-start ${
                activeEmoteId === emote.id
                  ? 'bg-[#00a2ff]/25 border-[#00a2ff] text-white'
                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span className="text-[10px] font-mono text-slate-400 me-1.5">{idx + 1}</span>
              {emote.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
