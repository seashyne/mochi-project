// Bespoke geometric Mochi brand emblem used in native window titlebars,
// the Studio Workbench Launcher, and the engine boot splash screen.

import React from 'react';

export interface MochiBrandMarkProps {
  size?: number;
  variant?: 'studio' | 'player';
  className?: string;
}

export const MochiBrandMark: React.FC<MochiBrandMarkProps> = ({
  size = 24,
  variant = 'studio',
  className = ''
}) => {
  const gradId = variant === 'studio' ? 'mochi-mark-studio' : 'mochi-mark-player';
  const start = variant === 'studio' ? '#3b82f6' : '#3b82f6';
  const end = variant === 'studio' ? '#6366f1' : '#60a5fa';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={start} />
          <stop offset="100%" stopColor={end} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#${gradId})`} fillOpacity="0.16" stroke={`url(#${gradId})`} strokeWidth="1.6" />
      <path
        d="M16 7.5L23.5 11.8V20.2L16 24.5L8.5 20.2V11.8L16 7.5Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.28"
        stroke={`url(#${gradId})`}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 11.8L16 16L23.5 11.8M16 16V24.5"
        stroke={`url(#${gradId})`}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="2.1" fill="#ffffff" />
    </svg>
  );
};
