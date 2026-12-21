// A geometric placeholder, never a screenshot or a stock world. Title seeds
// the palette so the same unpublished artwork is recognizable on every route.
import React from 'react';

export interface GameCoverEmptyProps {
  className?: string;
  title?: string;
}

const palettes = [
  ['#252062', '#8270ff'], ['#073754', '#13bdb3'], ['#532060', '#ef7598'],
  ['#193672', '#4ea6ff'], ['#42316d', '#b981ed'], ['#82303f', '#ffa567']
];

export const GameCoverEmpty: React.FC<GameCoverEmptyProps> = ({ className = '', title = '' }) => {
  let seed = 0;
  for (const char of title) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const [ink, glow] = palettes[seed % palettes.length];
  return (
    <div data-testid="game-cover-empty" aria-hidden="true"
      className={`portal-cover w-full h-full ${className}`}
      style={{ backgroundImage: `radial-gradient(ellipse at 72% 14%, ${glow}, ${ink} 112%)` }}>
      <svg viewBox="0 0 320 180" fill="none" focusable="false">
        <g stroke="white" opacity=".16">
          <path d="M-20 92 160 2l180 90-180 90Z M-20 148 160 58l180 90M-20 36 160 126l180-90"/>
          <path d="m-10 42 170 85 170-85M-10 154l170-85 170 85" strokeDasharray="2 6" />
          <ellipse cx="160" cy="94" rx="118" ry="44" transform="rotate(-17 160 94)" />
        </g>
        <path fill={ink} opacity=".38" d="m102 129 58-29 58 29-58 29Z" />
        <g stroke="white" strokeLinejoin="round" strokeWidth="3">
          <path fill={ink} d="m160 36 48 24v48l-48 24-48-24V60Z" />
          <path fill={glow} d="m112 60 48 24v48l-48-24Z" />
          <path fill="white" fillOpacity=".9" d="m112 60 48-24 48 24-48 24Z" />
          <path stroke={ink} strokeWidth="5" d="m160 50 20 10-20 10-20-10Z" />
          <path d="M129 86v10m14-3v10" strokeWidth="5" strokeLinecap="round" />
        </g>
        <path d="m237 33 3 9 9 3-9 3-3 9-3-9-9-3 9-3ZM82 92l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="white" />
        <circle cx="80" cy="47" r="5" fill="white" opacity=".65" />
        <circle cx="250" cy="113" r="3" fill="white" />
      </svg>
    </div>
  );
};
