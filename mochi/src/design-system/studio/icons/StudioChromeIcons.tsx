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

// ---- Activity Rail, Dock Tabs & Viewport Aux Icons ----
function navigationIcon(name: string, color: string, outline: string, detail: string) {
  const Icon: React.FC<StudioIconProps> = ({ className }) => (
    <svg {...base(className)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={outline} fill={tint(color, 0.16)} stroke={solid(color)} />
      <path d={detail} stroke={solid(T.text)} />
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

export const IconNavMap = navigationIcon('Map', T.accent,
  'M2.5 5.5 9 3l6 2.5L21.5 3v15.5L15 21l-6-2.5L2.5 21Z',
  'M9 3v15.5m6-13V21');

export const IconNavElements = navigationIcon('Elements', T.block,
  'M12 2 22 7l-10 5L2 7Z', 'M3 12l9 4.5 9-4.5M3 17l9 4.5 9-4.5');

export const IconNavUpload = navigationIcon('Upload', T.success,
  'M3 14h4l2 3h6l2-3h4v5q0 2-2 2H5q-2 0-2-2Z', 'M12 13V3M7 8l5-5 5 5');

export const IconNavAssets = navigationIcon('Assets', T.warning,
  'M3 4h7l2 3h9v12q0 1-1 1H4q-1 0-1-1Z', 'M8 14h8m-4-3v6');

export const IconNavScripts = navigationIcon('Scripts', T.violet,
  'M4 2.5h11l5 5v14H4ZM15 3v5h5', 'M10 11l-3 3 3 3m4-6 3 3-3 3');

export const IconNavExplorer = navigationIcon('Explorer', T.info,
  'M3 3h7v6H3ZM13 9h8v5h-8Zm0 8h8v5h-8Z', 'M6.5 9v10.5H13m-6.5-8H13');

export const IconNavProperties = navigationIcon('Properties', T.violet,
  'M3 6h4m5 0h9M3 12h10m5 0h3M3 18h4m5 0h9',
  'M7 4h5v4H7Zm6 6h5v4h-5Zm-6 6h5v4H7Z');

export const IconNavOutput = navigationIcon('Output', T.success,
  'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z', 'M7 9l3 3-3 3m6 0h4');

export const IconNavViewport = navigationIcon('Viewport', T.accent,
  'M12 2 21 7v10l-9 5-9-5V7Z', 'M3 7l9 5 9-5m-9 5v10');

export const IconNavTheme = navigationIcon('Theme', T.violet,
  'M12 2a10 10 0 1 0 0 20c5 0-2-7 5-7q5 0 5-4a10 10 0 0 0-10-9Z',
  'M7 10h.6M11 6.5h.6M16 8h.6M6.5 15h.6');

export const IconFlyCam: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="m4.5 11.2 15.2-6.2-5.8 15-2.4-6-7-2.8Z" fill={tint(T.success, 0.36)} stroke={solid(T.success)} strokeWidth="1.95" strokeLinejoin="round" />
  </svg>
);
