// Duotone icons for Explorer Services, Activity Rail navigation, Dock tabs,
// and floating Viewport controls.

import React from 'react';
import { solid, T, tint, type StudioIconProps } from './iconTokens';

const base = (className = 'w-4 h-4') => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  'aria-hidden': true as const,
  className: `${className} shrink-0`
});

// ---- Explorer Service Icons ----
export const IconSvcWorkspace: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.5" fill={tint(T.accent, 0.22)} stroke={solid(T.accent)} strokeWidth="1.5" />
    <ellipse cx="12" cy="12" rx="4.2" ry="8.4" stroke={solid(T.info)} strokeWidth="1.25" />
    <path d="M3.8 12h16.4M5.4 8h13.2M5.4 16h13.2" stroke={tint(T.accent, 0.72)} strokeWidth="1.15" />
  </svg>
);

export const IconSvcPlayers: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="9.2" cy="8.2" r="2.8" fill={tint(T.info, 0.42)} stroke={solid(T.info)} strokeWidth="1.45" />
    <path d="M4.2 18.8c0-2.9 2.2-5 5-5s5 2.1 5 5" fill={tint(T.info, 0.24)} stroke={solid(T.info)} strokeWidth="1.45" strokeLinecap="round" />
    <circle cx="16.2" cy="9.2" r="2.2" fill={tint(T.accent, 0.36)} stroke={solid(T.accent)} strokeWidth="1.35" />
    <path d="M15.8 14.2c2.2.3 4 2 4 4.4" stroke={solid(T.accent)} strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconSvcLighting: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="4.4" fill={tint(T.warning, 0.48)} stroke={solid(T.warning)} strokeWidth="1.55" />
    <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke={solid(T.warning)} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const IconSvcSky: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="16.5" cy="7.5" r="2.5" fill={tint(T.warning, 0.52)} stroke={solid(T.warning)} strokeWidth="1.3" />
    <path d="M6.8 18.2h10.4a3.6 3.6 0 0 0 .4-7.1 5.1 5.1 0 0 0-9.9-1A3.7 3.7 0 0 0 6.8 18.2Z" fill={tint(T.info, 0.35)} stroke={solid(T.info)} strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const IconSvcAtmosphere: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4.5 9.5h13a2.5 2.5 0 1 0-2.2-3.7" stroke={solid(T.info)} strokeWidth="1.6" strokeLinecap="round" />
    <path d="M3.5 13.5h16" stroke={solid(T.accent)} strokeWidth="1.6" strokeLinecap="round" />
    <path d="M6 17.5h10.5a2 2 0 1 1-1.8 2.8" stroke={tint(T.muted, 0.85)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconSvcMaterial: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.2" fill={tint(T.violet, 0.25)} stroke={solid(T.violet)} strokeWidth="1.5" />
    <path d="M12 3.8a8.2 8.2 0 0 1 8.2 8.2H12V3.8Z" fill={tint(T.accent, 0.42)} />
    <path d="M3.8 12H12v8.2A8.2 8.2 0 0 1 3.8 12Z" fill={tint(T.info, 0.35)} />
    <circle cx="12" cy="12" r="2.4" fill={solid(T.text)} />
  </svg>
);

export const IconSvcDatabase: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <ellipse cx="12" cy="6.5" rx="7.2" ry="2.8" fill={tint(T.info, 0.44)} stroke={solid(T.info)} strokeWidth="1.45" />
    <path d="M4.8 6.5v11c0 1.6 3.2 2.8 7.2 2.8s7.2-1.2 7.2-2.8v-11" fill={tint(T.info, 0.18)} stroke={solid(T.info)} strokeWidth="1.45" />
    <path d="M4.8 12c0 1.6 3.2 2.8 7.2 2.8s7.2-1.2 7.2-2.8" stroke={solid(T.info)} strokeWidth="1.35" />
  </svg>
);

export const IconSvcServer: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="4.5" width="17" height="6.2" rx="1.6" fill={tint(T.success, 0.26)} stroke={solid(T.success)} strokeWidth="1.45" />
    <rect x="3.5" y="13.3" width="17" height="6.2" rx="1.6" fill={tint(T.success, 0.18)} stroke={solid(T.success)} strokeWidth="1.45" />
    <circle cx="7" cy="7.6" r="1.1" fill={solid(T.success)} />
    <circle cx="7" cy="16.4" r="1.1" fill={solid(T.info)} />
    <path d="M11 7.6h6M11 16.4h6" stroke={solid(T.text)} strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconSvcGui: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" fill={tint(T.violet, 0.22)} stroke={solid(T.violet)} strokeWidth="1.5" />
    <path d="M3.5 9h17M9.5 9v10.5" stroke={solid(T.violet)} strokeWidth="1.35" />
    <rect x="11.8" y="11.5" width="6.2" height="5.5" rx="1" fill={tint(T.accent, 0.45)} />
  </svg>
);

export const IconSvcBackpack: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M9 6.5V5a3 3 0 0 1 6 0v1.5" stroke={solid(T.warning)} strokeWidth="1.5" />
    <rect x="5" y="6.5" width="14" height="13.5" rx="2.8" fill={tint(T.warning, 0.28)} stroke={solid(T.warning)} strokeWidth="1.5" />
    <rect x="8.2" y="11.5" width="7.6" height="5.2" rx="1.2" fill={tint(T.warning, 0.42)} stroke={solid(T.warning)} strokeWidth="1.25" />
  </svg>
);

export const IconSvcPlayerRig: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="6.5" width="17" height="11" rx="3.2" fill={tint(T.info, 0.25)} stroke={solid(T.info)} strokeWidth="1.5" />
    <path d="M8.5 9.8v4.4M6.3 12h4.4" stroke={solid(T.info)} strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="15.5" cy="11" r="1.1" fill={solid(T.success)} />
    <circle cx="17.5" cy="13.2" r="1.1" fill={solid(T.accent)} />
  </svg>
);

export const IconSvcSound: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M9.5 16.8V6.2l9-1.8v10.2" stroke={solid(T.violet)} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="7.2" cy="17.2" r="2.5" fill={tint(T.violet, 0.44)} stroke={solid(T.violet)} strokeWidth="1.45" />
    <circle cx="16.2" cy="15.2" r="2.5" fill={tint(T.accent, 0.44)} stroke={solid(T.accent)} strokeWidth="1.45" />
  </svg>
);

export const IconSvcTest: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M9.5 4h5M10.5 4v5.2L5.8 17.5a2 2 0 0 0 1.7 3h9a2 2 0 0 0 1.7-3L13.5 9.2V4" fill={tint(T.success, 0.22)} stroke={solid(T.success)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M7.6 15.2h8.8" stroke={solid(T.info)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

// ---- Activity Rail, Dock Tabs & Viewport Aux Icons (bold 2px strokes for razor-sharp legibility) ----
export const IconNavMap: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3.5 6.2 9 4l6 2.2 5.5-2.2v13.8L15 20l-6-2.2-5.5 2.2V6.2Z" fill={tint(T.accent, 0.28)} stroke={solid(T.accent)} strokeWidth="1.95" strokeLinejoin="round" />
    <path d="M9 4v13.8M15 6.2V20" stroke={solid(T.accent)} strokeOpacity="0.8" strokeWidth="1.65" />
    <circle cx="12" cy="11" r="2.2" fill={solid(T.warning)} />
  </svg>
);

export const IconNavElements: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,3 20.5,7.4 12,11.8 3.5,7.4" fill={tint(T.block, 0.48)} stroke={solid(T.block)} strokeWidth="1.95" strokeLinejoin="round" />
    <path d="m3.5 12.2 8.5 4.4 8.5-4.4" stroke={solid(T.info)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m3.5 16.8 8.5 4.4 8.5-4.4" stroke={solid(T.accent)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconNavUpload: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M7.2 18.2h10a3.8 3.8 0 0 0 .6-7.5A5.4 5.4 0 0 0 7.4 9.5a3.8 3.8 0 0 0-.2 8.7Z" fill={tint(T.info, 0.28)} stroke={solid(T.info)} strokeWidth="1.95" strokeLinejoin="round" />
    <path d="M12 16.2V10m0 0-2.6 2.6M12 10l2.6 2.6" stroke={solid(T.accent)} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconNavAssets: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="3.5" width="7.4" height="7.4" rx="1.8" fill={tint(T.accent, 0.36)} stroke={solid(T.accent)} strokeWidth="1.95" />
    <rect x="13.1" y="3.5" width="7.4" height="7.4" rx="1.8" fill={tint(T.violet, 0.34)} stroke={solid(T.violet)} strokeWidth="1.95" />
    <rect x="3.5" y="13.1" width="7.4" height="7.4" rx="1.8" fill={tint(T.warning, 0.34)} stroke={solid(T.warning)} strokeWidth="1.95" />
    <rect x="13.1" y="13.1" width="7.4" height="7.4" rx="1.8" fill={tint(T.info, 0.34)} stroke={solid(T.info)} strokeWidth="1.95" />
  </svg>
);

export const IconNavScripts: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.6" fill={tint(T.info, 0.24)} stroke={solid(T.info)} strokeWidth="1.95" />
    <path d="m9.2 9.2-2.8 2.8 2.8 2.8M14.8 9.2l2.8 2.8-2.8 2.8M12.8 8.5l-1.6 7" stroke={solid(T.accent)} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconNavExplorer: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="3.5" width="6.5" height="4.8" rx="1.4" fill={tint(T.accent, 0.45)} stroke={solid(T.accent)} strokeWidth="1.9" />
    <rect x="11.5" y="9.8" width="9" height="4.4" rx="1.4" fill={tint(T.info, 0.38)} stroke={solid(T.info)} strokeWidth="1.9" />
    <rect x="11.5" y="16.2" width="9" height="4.4" rx="1.4" fill={tint(T.success, 0.35)} stroke={solid(T.success)} strokeWidth="1.9" />
    <path d="M6.8 8.5v10h4.5M6.8 12h4.5" stroke={solid(T.text)} strokeOpacity="0.75" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconNavProperties: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3.8 6.8h16.4M3.8 12h16.4M3.8 17.2h16.4" stroke={solid(T.text)} strokeOpacity="0.65" strokeWidth="1.95" strokeLinecap="round" />
    <circle cx="8.8" cy="6.8" r="2.6" fill={solid(T.accent)} />
    <circle cx="15.5" cy="12" r="2.6" fill={solid(T.info)} />
    <circle cx="10.8" cy="17.2" r="2.6" fill={solid(T.warning)} />
  </svg>
);

export const IconNavOutput: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.6" fill={tint(T.muted, 0.2)} stroke={solid(T.text)} strokeOpacity="0.7" strokeWidth="1.95" />
    <path d="m7 9.4 3.2 2.6L7 14.6" stroke={solid(T.success)} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12.2 14.6h4.8" stroke={solid(T.accent)} strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const IconNavViewport: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3" y="4" width="18" height="16" rx="2.6" fill={tint(T.accent, 0.18)} stroke={solid(T.accent)} strokeWidth="1.95" />
    <polygon points="12,7.2 16.5,9.8 12,12.4 7.5,9.8" fill={tint(T.info, 0.55)} />
    <path d="M12 7.2 16.5 9.8v4.6L12 17l-4.5-2.6V9.8L12 7.2Zm0 5.2V17" stroke={solid(T.info)} strokeWidth="1.85" strokeLinejoin="round" />
  </svg>
);

export const IconNavTheme: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.2" fill={tint(T.violet, 0.28)} stroke={solid(T.violet)} strokeWidth="1.95" />
    <circle cx="8.6" cy="9.5" r="1.7" fill={solid(T.danger)} />
    <circle cx="12.5" cy="7.8" r="1.7" fill={solid(T.warning)} />
    <circle cx="16" cy="10.2" r="1.7" fill={solid(T.success)} />
    <circle cx="14.5" cy="14.8" r="1.9" fill={solid(T.accent)} />
  </svg>
);

export const IconFlyCam: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="m4.5 11.2 15.2-6.2-5.8 15-2.4-6-7-2.8Z" fill={tint(T.success, 0.36)} stroke={solid(T.success)} strokeWidth="1.95" strokeLinejoin="round" />
  </svg>
);
