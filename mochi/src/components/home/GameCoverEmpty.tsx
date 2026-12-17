// Neutral placeholder for a published game that has no creator-supplied cover art.
// No stock artwork is substituted, so an empty catalog never looks like fake content.

import React from 'react';
import { ImageOff } from 'lucide-react';

export interface GameCoverEmptyProps {
  className?: string;
}

export const GameCoverEmpty: React.FC<GameCoverEmptyProps> = ({ className = '' }) => (
  <div
    data-testid="game-cover-empty"
    aria-hidden="true"
    className={`flex w-full h-full items-center justify-center ${className}`}
    style={{ background: 'var(--mochi-bg)', color: 'var(--mochi-text-muted)' }}
  >
    <ImageOff className="w-8 h-8 opacity-40" />
  </div>
);
