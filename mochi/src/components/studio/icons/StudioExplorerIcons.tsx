// Bespoke duotone vector icons for Scripting, Networking, Prompts, and UI Explorer nodes.
import React from 'react';
import type { StudioIconProps } from './iconTokens';

export const IconScriptServer: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5 2.5h7l3.5 3.5V16a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16V4A1.5 1.5 0 0 1 5 2.5Z" fill="#22c55e" fillOpacity="0.22" stroke="#4ade80" strokeWidth="1.4" />
    <path d="M12 2.5V6h3.5" stroke="#4ade80" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M6.8 10.2 9 12l-2.2 1.8M10.2 13.8h3" stroke="#86efac" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconLocalScript: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5 2.5h7l3.5 3.5V16a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16V4A1.5 1.5 0 0 1 5 2.5Z" fill="#3b82f6" fillOpacity="0.24" stroke="#60a5fa" strokeWidth="1.4" />
    <circle cx="9.8" cy="10.2" r="1.6" fill="#93c5fd" />
    <path d="M6.8 14.8c.6-1.4 1.8-2.1 3-2.1s2.4.7 3 2.1" stroke="#93c5fd" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconModuleScript: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="14" height="12" rx="2" fill="#8b5cf6" fillOpacity="0.24" stroke="#a78bfa" strokeWidth="1.4" />
    <path d="M8 7.5 5.8 10 8 12.5M12 7.5 14.2 10 12 12.5M10.7 7l-1.4 6" stroke="#c4b5fd" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconRemoteEvent: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="7" fill="#f59e0b" fillOpacity="0.2" stroke="#fbbf24" strokeWidth="1.4" />
    <path d="M11 4.8 7.3 10.4h3l-1.3 4.8 4-5.7H9.9L11 4.8Z" fill="#fde68a" />
  </svg>
);

export const IconRemoteFunction: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="2.8" y="4" width="14.4" height="12" rx="2.5" fill="#ec4899" fillOpacity="0.22" stroke="#f472b6" strokeWidth="1.4" />
    <path d="M6.5 8.5h7l-1.8-1.8M13.5 11.5h-7l1.8 1.8" stroke="#fbcfe8" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconBindableEvent: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="14" height="12" rx="2.5" fill="#14b8a6" fillOpacity="0.22" stroke="#2dd4bf" strokeWidth="1.4" />
    <circle cx="7.5" cy="10" r="1.7" fill="#99f6e4" />
    <circle cx="12.5" cy="10" r="1.7" fill="#99f6e4" />
    <path d="M9.2 10h1.6" stroke="#99f6e4" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconProximityPrompt: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="13" height="13" rx="3" fill="#f97316" fillOpacity="0.24" stroke="#fb923c" strokeWidth="1.4" />
    <path d="M12.3 7.3H8.3v5.4h4M8.3 10h3.1" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconBillboardGui: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3.5" width="14" height="9.5" rx="2" fill="#a855f7" fillOpacity="0.24" stroke="#c084fc" strokeWidth="1.4" />
    <path d="M6 7h8M6 9.8h5" stroke="#e9d5ff" strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="10" cy="16.2" r="1.6" fill="#c084fc" />
  </svg>
);

export const IconSurfaceGui: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M4 5.5 16 3.5v11L4 16.5V5.5Z" fill="#0ea5e9" fillOpacity="0.24" stroke="#38bdf8" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M6.8 8.6 13 7.6M6.8 11.8l4.5-.7" stroke="#bae6fd" strokeWidth="1.35" strokeLinecap="round" />
  </svg>
);

export const IconHighlight: React.FC<StudioIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="12" height="12" rx="2" fill="#6366f1" fillOpacity="0.22" stroke="#818cf8" strokeWidth="1.4" strokeDasharray="3 1.5" />
    <path d="M10 6.5v7M6.5 10h7" stroke="#c7d2fe" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);
