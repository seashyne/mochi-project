// Signature Mochi Engine boot splash shared by the Studio and Player native/web entries.

import React from 'react';
import { MochiBrandMark } from '../../components/common/MochiBrandMark';

export interface AppLoadingScreenProps {
  background?: string;
  mode?: 'studio' | 'player';
}

export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  background = 'var(--mochi-bg)',
  mode = 'player'
}) => (
  <div
    className="h-screen w-screen flex items-center justify-center select-none font-sans"
    style={{ background }}
  >
    <div className="flex flex-col items-center gap-4 px-8 py-7 rounded-2xl bg-tone-panel/90 border border-tone-border shadow-2xl min-w-[260px]">
      <MochiBrandMark size={48} variant={mode} />
      <div className="text-center space-y-1">
        <div className="text-xs font-bold tracking-[0.2em] text-tone-text uppercase">
          {mode === 'studio' ? 'MOCHI STUDIO' : 'MOCHI PLAYER'}
        </div>
        <div className="text-xs text-tone-text-muted">
          {mode === 'studio' ? 'Preparing 3D Workspace...' : 'Loading Mochi Player...'}
        </div>
      </div>
      <div className="w-44 h-1 rounded-full bg-tone-bg overflow-hidden border border-tone-border">
        <div className="h-full w-1/2 rounded-full bg-tone-accent animate-pulse" />
      </div>
    </div>
  </div>
);

export default AppLoadingScreen;
