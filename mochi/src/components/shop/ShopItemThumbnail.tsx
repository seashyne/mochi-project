// Procedural vector/pedestal artwork thumbnail for shop, inventory, and avatar catalog items

import React from 'react';
import type { CosmeticSlot } from '../../api/shopTypes';
import { renderBackSvg, renderEmoteSvg, renderFaceSvg, renderHairSvg, renderPantsSvg } from './ShopSlotSvgs';

export interface ShopItemThumbnailProps {
  itemId: string;
  slot: CosmeticSlot | string;
  name: string;
  style?: string;
  color?: string;
  thumbUrl?: string | null;
  size?: 'sm' | 'lg';
}

const KNOWN_VISUALS: Record<string, { style: string; color: string }> = {
  hat_cyber_beanie: { style: 'beanie', color: '#00e5ff' },
  hat_cap_classic: { style: 'cap', color: '#ef4444' },
  hat_crown_royal: { style: 'crown', color: '#fbbf24' },
  hat_halo_neon: { style: 'halo', color: '#a3e635' },
  hat_horns_imp: { style: 'horns', color: '#f43f5e' },
  hat_bucket_studio: { style: 'bucket', color: '#8b5cf6' },
  shirt_tee_plain: { style: 'tee', color: '#94a3b8' },
  shirt_space_cadet: { style: 'decal', color: '#6366f1' },
  shirt_stripes_racer: { style: 'stripes', color: '#38bdf8' },
  shirt_hoodie_zip: { style: 'hoodie', color: '#64748b' },
  shirt_vest_tech: { style: 'vest', color: '#0ea5e9' },
  shirt_jacket_denim: { style: 'jacket', color: '#2563eb' },
  hair_spikes: { style: 'spikes', color: '#0ea5e9' },
  hair_afro: { style: 'afro', color: '#1f2937' },
  hair_ponytail: { style: 'ponytail', color: '#a855f7' },
  face_visor: { style: 'visor', color: '#38bdf8' },
  face_shades: { style: 'shades', color: '#0f172a' },
  face_smile: { style: 'smile', color: '#f43f5e' },
  back_wings: { style: 'wings', color: '#22d3ee' },
  back_pack: { style: 'pack', color: '#f97316' },
  back_katana: { style: 'katana', color: '#e2e8f0' },
  pants_cargo: { style: 'cargo', color: '#334155' },
  pants_stripe: { style: 'stripe', color: '#2563eb' },
  pants_shorts: { style: 'shorts', color: '#0f766e' },
  emote_wave: { style: 'wave', color: '#38bdf8' },
  emote_dance: { style: 'dance', color: '#a855f7' },
  emote_cheer: { style: 'cheer', color: '#fbbf24' },
  emote_spin: { style: 'spin', color: '#34d399' }
};

function renderHatSvg(style: string, color: string) {
  switch (style) {
    case 'crown':
      return (
        <g>
          <path d="M22 58 L26 30 L40 43 L50 24 L60 43 L74 30 L78 58 Z" fill={color} stroke="#fef3c7" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="22" y="58" width="56" height="10" rx="4" fill={color} opacity="0.88" />
          <circle cx="50" cy="48" r="4" fill="#ef4444" />
          <circle cx="35" cy="51" r="3" fill="#38bdf8" />
          <circle cx="65" cy="51" r="3" fill="#38bdf8" />
        </g>
      );
    case 'halo':
      return (
        <g>
          <ellipse cx="50" cy="42" rx="28" ry="10" fill="none" stroke={color} strokeWidth="6" />
          <ellipse cx="50" cy="42" rx="28" ry="10" fill="none" stroke="#ffffff" strokeWidth="1.5" opacity="0.7" />
        </g>
      );
    case 'horns':
      return (
        <g>
          <path d="M36 62 C24 58 18 42 26 24 C29 38 35 44 43 48 Z" fill={color} />
          <path d="M64 62 C76 58 82 42 74 24 C71 38 65 44 57 48 Z" fill={color} />
          <rect x="34" y="56" width="32" height="8" rx="4" fill="#1e293b" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M24 54 C24 32 72 32 72 54 Z" fill={color} />
          <path d="M22 54 L84 58 C82 64 68 65 24 60 Z" fill={color} opacity="0.82" />
          <circle cx="48" cy="34" r="3" fill="#f8fafc" opacity="0.8" />
        </g>
      );
    case 'bucket':
      return (
        <g>
          <path d="M32 32 L68 32 L72 52 L28 52 Z" fill={color} />
          <path d="M18 56 Q50 48 82 56 L76 64 Q50 58 24 64 Z" fill={color} opacity="0.85" />
        </g>
      );
    default: // beanie
      return (
        <g>
          <path d="M26 56 C26 30 74 30 74 56 Z" fill={color} />
          <rect x="23" y="52" width="54" height="14" rx="6" fill={color} opacity="0.85" stroke="#0f172a" strokeOpacity="0.2" strokeWidth="2" />
          <circle cx="50" cy="27" r="6" fill="#f8fafc" opacity="0.85" />
        </g>
      );
  }
}

function renderShirtSvg(style: string, color: string) {
  return (
    <g>
      <path d="M28 28 L39 24 Q50 32 61 24 L72 28 L84 44 L73 53 L67 45 L67 74 L33 74 L33 45 L27 53 L16 44 Z" fill={color} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2" strokeLinejoin="round" />
      {style === 'stripes' && (
        <>
          <rect x="33" y="47" width="34" height="5" fill="#f8fafc" opacity="0.88" />
          <rect x="33" y="57" width="34" height="4" fill="#fbbf24" opacity="0.85" />
        </>
      )}
      {style === 'decal' && <polygon points="50,39 54,48 63,48 56,53 59,62 50,57 41,62 44,53 37,48 46,48" fill="#fef08a" />}
      {(style === 'hoodie' || style === 'jacket' || style === 'vest') && (
        <line x1="50" y1="30" x2="50" y2="74" stroke="#0f172a" strokeOpacity="0.45" strokeWidth="3" />
      )}
      {style === 'vest' && (
        <>
          <rect x="36" y="42" width="10" height="10" rx="2" fill="#e2e8f0" opacity="0.45" />
          <rect x="54" y="42" width="10" height="10" rx="2" fill="#e2e8f0" opacity="0.45" />
        </>
      )}
    </g>
  );
}

export const ShopItemThumbnail: React.FC<ShopItemThumbnailProps> = ({
  itemId,
  slot,
  name,
  style,
  color,
  thumbUrl,
  size = 'lg'
}) => {
  const known = KNOWN_VISUALS[itemId];
  const resolvedStyle = style || known?.style || (slot === 'hat' ? 'beanie' : 'tee');
  const resolvedColor = color || known?.color || (slot === 'hat' ? '#38bdf8' : '#6366f1');

  if (thumbUrl && /^https?:\/\//i.test(thumbUrl)) {
    return <img src={thumbUrl} alt={name} className="w-full h-full object-cover" />;
  }

  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden"
      style={{ background: `radial-gradient(circle at 50% 42%, ${resolvedColor}26, transparent 74%)` }}
    >
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={size === 'sm' ? 'w-8 h-8 drop-shadow' : 'w-20 h-20 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)] group-hover:scale-105 transition-transform duration-200'}
      >
        <ellipse cx="50" cy="82" rx="26" ry="5" fill="#000000" opacity="0.28" />
        {slot === 'hat' ? renderHatSvg(resolvedStyle, resolvedColor)
          : slot === 'hair' ? renderHairSvg(resolvedStyle, resolvedColor)
          : slot === 'face' ? renderFaceSvg(resolvedStyle, resolvedColor)
          : slot === 'back' ? renderBackSvg(resolvedStyle, resolvedColor)
          : slot === 'pants' ? renderPantsSvg(resolvedStyle, resolvedColor)
          : slot === 'emote' ? renderEmoteSvg(resolvedColor)
          : renderShirtSvg(resolvedStyle, resolvedColor)}
      </svg>
    </div>
  );
};
