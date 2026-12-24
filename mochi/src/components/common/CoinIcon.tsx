// Shared real-SVG brand and currency icons (zero raster PNG dependency, crisp at every DPI).

import React from 'react';

export interface CoinIconProps {
  className?: string;
}

export const CoinIcon: React.FC<CoinIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={`inline-block shrink-0 select-none ${className}`}
  >
    <circle cx="12" cy="12" r="10.5" fill="#d97706" />
    <circle cx="12" cy="11.6" r="9.4" fill="#f59e0b" />
    <circle cx="12" cy="11.6" r="7.2" fill="#fbbf24" stroke="#b45309" strokeWidth="0.9" strokeOpacity="0.45" />
    <path
      d="M12 6.8L15.8 11.6L12 16.4L8.2 11.6L12 6.8Z"
      fill="#fef3c7"
      stroke="#b45309"
      strokeWidth="0.85"
      strokeLinejoin="round"
    />
    <path
      d="M12 8.9L14.1 11.6L12 14.3L9.9 11.6L12 8.9Z"
      fill="#f59e0b"
      fillOpacity="0.55"
    />
  </svg>
);

export const BrandIcon: React.FC<CoinIconProps> = ({ className = 'w-8 h-8 rounded-[10px]' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex shrink-0 items-center justify-center select-none bg-[var(--mochi-blue,rgb(var(--studio-accent-rgb,112_152_214)))] text-[var(--mochi-on-accent,rgb(var(--studio-on-accent-rgb,12_17_27)))] ${className}`}
  >
    <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none">
      <rect x="3.5" y="4.5" width="17" height="15" rx="5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.9" />
      <rect x="8.2" y="9.2" width="2.4" height="3.2" rx="1.1" fill="currentColor" />
      <rect x="13.4" y="9.2" width="2.4" height="3.2" rx="1.1" fill="currentColor" />
      <path d="M8.8 15c1.1 1.2 2.2 1.6 3.2 1.6s2.1-.4 3.2-1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  </span>
);
