// Unified User Avatar component: displays custom uploaded profile photo or automatic 3D Avatar Snapshot SVG fallback.
import React, { useState, useEffect } from 'react';
import type { UserAvatar as AvatarModel } from '../../api/types';
import { buildAvatarSnapshotSvg } from '../../engine/avatar/avatarSnapshot';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  avatarModel?: Partial<AvatarModel> | null;
  size?: UserAvatarSize;
  online?: boolean;
  tone?: 'portal' | 'studio';
  className?: string;
}

const SIZE_MAP: Record<UserAvatarSize, { box: string; text: string; dot: string }> = {
  xs: { box: 'w-6 h-6 rounded-full', text: 'text-[10px]', dot: 'w-2 h-2 -bottom-0.5 -end-0.5' },
  sm: { box: 'w-8 h-8 rounded-full', text: 'text-xs', dot: 'w-2.5 h-2.5 -bottom-0.5 -end-0.5' },
  md: { box: 'w-10 h-10 rounded-xl', text: 'text-sm', dot: 'w-3 h-3 -bottom-0.5 -end-0.5' },
  lg: { box: 'w-14 h-14 rounded-2xl', text: 'text-base', dot: 'w-3.5 h-3.5 bottom-0 end-0' },
  xl: { box: 'w-20 h-20 rounded-2xl', text: 'text-xl', dot: 'w-4 h-4 bottom-0.5 end-0.5' }
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  avatarModel,
  size = 'sm',
  online,
  tone = 'portal',
  className = ''
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeName = (name || 'Player').trim() || 'Player';
  const initials = safeName.slice(0, 2).toUpperCase();
  const dims = SIZE_MAP[size];

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const fallbackSvg = buildAvatarSnapshotSvg(safeName, avatarModel);
  const effectiveSrc = !imgFailed && avatarUrl ? avatarUrl : fallbackSvg;
  const surfaceRing =
    tone === 'studio'
      ? 'border-tone-border bg-tone-bg text-tone-text'
      : 'border-[color:var(--mochi-border-light)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text)]';

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${dims.box} ${className}`}>
      {effectiveSrc ? (
        <img
          src={effectiveSrc}
          alt={safeName}
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover border ${dims.box} ${surfaceRing}`}
        />
      ) : (
        <span
          aria-label={safeName}
          className={`w-full h-full flex items-center justify-center font-bold border ${dims.box} ${dims.text} ${surfaceRing}`}
        >
          {initials}
        </span>
      )}
      {online !== undefined && (
        <span
          aria-hidden="true"
          className={`absolute rounded-full border-2 ${dims.dot} ${
            tone === 'studio' ? 'border-tone-panel' : 'border-[color:var(--mochi-card)]'
          } ${online ? 'bg-emerald-500' : 'bg-zinc-500'}`}
        />
      )}
    </span>
  );
};
