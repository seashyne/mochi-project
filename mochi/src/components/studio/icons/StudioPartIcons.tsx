// Sculpted 3D isometric primitive, gameplay, and interactive object icons.
// Three-tone shaded facets + crisp highlights give instant visual depth in
// the Ribbon, Explorer tree, and 3D Object Palette.

import React from 'react';
import { solid, T, tint, type StudioIconProps } from './iconTokens';

const base = (className = 'w-4 h-4') => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  'aria-hidden': true as const,
  className: `${className} shrink-0`
});

export const IconBlock: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,2.5 20.5,7.2 12,12 3.5,7.2" fill={tint(T.block, 0.48)} />
    <polygon points="3.5,7.2 12,12 12,21.5 3.5,16.8" fill={tint(T.block, 0.28)} />
    <polygon points="20.5,7.2 12,12 12,21.5 20.5,16.8" fill={tint(T.block, 0.14)} />
    <path d="M12 2.5 20.5 7.2v9.6L12 21.5l-8.5-4.7V7.2L12 2.5Z" stroke={solid(T.block)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M3.5 7.2 12 12l8.5-4.8M12 12v9.5" stroke={solid(T.block)} strokeWidth="1.35" strokeLinejoin="round" />
  </svg>
);

export const IconSphere: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.75" fill={tint(T.sphere, 0.24)} stroke={solid(T.sphere)} strokeWidth="1.5" />
    <ellipse cx="12" cy="12.5" rx="8.4" ry="3.1" fill={tint(T.sphere, 0.16)} stroke={tint(T.sphere, 0.6)} strokeWidth="1.1" />
    <path d="M7.8 7.5a5.5 5.5 0 0 1 4.2-1.9" stroke={solid(T.text)} strokeOpacity="0.7" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="9.2" cy="8.5" r="2.2" fill={tint(T.sphere, 0.45)} />
  </svg>
);

export const IconCylinder: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M5 6.5v11c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5v-11" fill={tint(T.cylinder, 0.22)} />
    <path d="M12 10v11c3.9 0 7-1.6 7-3.5v-11c0 1.9-3.1 3.5-7 3.5Z" fill={tint(T.cylinder, 0.14)} />
    <ellipse cx="12" cy="6.5" rx="7" ry="3.2" fill={tint(T.cylinder, 0.48)} stroke={solid(T.cylinder)} strokeWidth="1.5" />
    <path d="M5 6.5v11c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5v-11" stroke={solid(T.cylinder)} strokeWidth="1.5" />
  </svg>
);

export const IconWedge: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="4,17.5 16.5,5 20.5,7.2 8,19.7" fill={tint(T.ramp, 0.48)} />
    <polygon points="8,19.7 20.5,7.2 20.5,19.7" fill={tint(T.ramp, 0.2)} />
    <polygon points="4,17.5 8,19.7 20.5,19.7 16.5,5" fill="none" stroke={solid(T.ramp)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M4 17.5 16.5 5l4 2.2v12.5H8L4 17.5Zm4 2.2L20.5 7.2" stroke={solid(T.ramp)} strokeWidth="1.45" strokeLinejoin="round" />
  </svg>
);

export const IconCornerWedge: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,3.5 20.5,17 12,20.5" fill={tint(T.ramp, 0.22)} />
    <polygon points="12,3.5 3.5,17 12,20.5" fill={tint(T.ramp, 0.46)} />
    <path d="M12 3.5 20.5 17 12 20.5 3.5 17 12 3.5Zm0 0v17" stroke={solid(T.ramp)} strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const IconPlatform: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,5.5 21,9.5 12,13.5 3,9.5" fill={tint(T.platform, 0.48)} />
    <polygon points="3,9.5 12,13.5 12,16.5 3,12.5" fill={tint(T.platform, 0.26)} />
    <polygon points="21,9.5 12,13.5 12,16.5 21,12.5" fill={tint(T.platform, 0.14)} />
    <path d="M12 5.5 21 9.5v3L12 16.5l-9-4v-3l9-4Z" stroke={solid(T.platform)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M3 9.5 12 13.5l9-4" stroke={solid(T.platform)} strokeWidth="1.25" />
    <path d="M7.5 19.5h9" stroke={tint(T.platform, 0.55)} strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2.5" />
  </svg>
);

export const IconTruss: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="6" y="3" width="12" height="18" rx="1.5" fill={tint(T.muted, 0.16)} stroke={solid(T.text)} strokeOpacity="0.82" strokeWidth="1.5" />
    <path d="M6 9h12M6 15h12M6 3l12 6M18 3 6 9M6 9l12 6M18 9 6 15M6 15l12 6M18 15 6 21" stroke={solid(T.info)} strokeWidth="1.25" strokeLinecap="round" />
  </svg>
);

export const IconModel: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,3 17.5,6 12,9 6.5,6" fill={tint(T.model, 0.52)} stroke={solid(T.model)} strokeWidth="1.35" strokeLinejoin="round" />
    <polygon points="7.5,11 12,13.5 12,20 3.5,15.5 3.5,13" fill={tint(T.model, 0.28)} />
    <path d="M6.5 6v4.5L12 13.5l5.5-3V6" stroke={solid(T.model)} strokeWidth="1.35" strokeLinejoin="round" />
    <polygon points="7.2,12 12,14.6 7.2,17.2 2.5,14.6" fill={tint(T.accent, 0.44)} stroke={solid(T.accent)} strokeWidth="1.3" strokeLinejoin="round" />
    <polygon points="16.8,12 21.5,14.6 16.8,17.2 12,14.6" fill={tint(T.info, 0.44)} stroke={solid(T.info)} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M2.5 14.6v3.6L7.2 21l4.8-2.8 4.8 2.8 4.7-2.8v-3.6M12 14.6v3.6" stroke={solid(T.model)} strokeWidth="1.35" strokeLinejoin="round" />
  </svg>
);

export const IconFolder: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 7.5A2 2 0 0 1 5 5.5h4.3l2 2.2H19a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-10Z" fill={tint(T.warning, 0.25)} stroke={solid(T.warning)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M3 10.5h18" stroke={tint(T.warning, 0.65)} strokeWidth="1.2" />
  </svg>
);

export const IconCoin: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.5" fill={tint(T.coin, 0.28)} stroke={solid(T.coin)} strokeWidth="1.6" />
    <circle cx="12" cy="12" r="5.6" fill={tint(T.coin, 0.22)} stroke={tint(T.coin, 0.75)} strokeWidth="1.1" />
    <polygon points="12,8.4 14.8,12 12,15.6 9.2,12" fill={solid(T.coin)} />
  </svg>
);

export const IconJumpPad: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <ellipse cx="12" cy="18.2" rx="8.2" ry="2.6" fill={tint(T.jump, 0.32)} stroke={solid(T.jump)} strokeWidth="1.5" />
    <path d="m7.5 13 4.5-4.2 4.5 4.2" stroke={solid(T.jump)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m8.8 8.3 3.2-3.2 3.2 3.2" stroke={tint(T.jump, 0.75)} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconHazard: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M12.3 3.2c.6 3.2-2.1 4.6-2.1 7.2 0 1.4 1 2.4 2.1 2.4 1.4 0 2.4-1.3 2.1-3.3 2.5 1.8 4.1 4.2 4.1 6.7a6.5 6.5 0 0 1-13 0c0-3.3 2.4-6.3 6.8-13Z" fill={tint(T.hazard, 0.34)} stroke={solid(T.hazard)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 19.5c-1.8 0-3-1.2-3-2.9 0-1.5 1.2-2.7 2.5-3.8.2 1.2 1 1.8 1.8 1.8.8 0 1.5-.6 1.7-1.4.7.9 1 1.9 1 3 0 1.9-1.5 3.3-4 3.3Z" fill={solid(T.warning)} fillOpacity="0.85" />
  </svg>
);

export const IconSpawn: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <polygon points="12,13 20.5,17 12,21 3.5,17" fill={tint(T.spawn, 0.32)} stroke={solid(T.spawn)} strokeWidth="1.45" strokeLinejoin="round" />
    <circle cx="12" cy="17" r="1.6" fill={solid(T.spawn)} />
    <path d="M12 14.5V4.5m0 0-3 3m3-3 3 3" stroke={solid(T.info)} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconAgent: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="6.8" r="3.1" fill={tint(T.agent, 0.42)} stroke={solid(T.agent)} strokeWidth="1.5" />
    <path d="M6.8 18.8c0-3.2 2.3-5.6 5.2-5.6s5.2 2.4 5.2 5.6" fill={tint(T.agent, 0.25)} stroke={solid(T.agent)} strokeWidth="1.5" strokeLinecap="round" />
    <ellipse cx="12" cy="20.2" rx="7" ry="1.6" stroke={tint(T.agent, 0.55)} strokeWidth="1.2" />
  </svg>
);

export const IconTerrain: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M2.5 19 9.5 6.8 14 13.8l2.8-4.2L21.5 19H2.5Z" fill={tint(T.jump, 0.3)} stroke={solid(T.jump)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M7.3 10.6 9.5 6.8l2.3 3.7-1.5.9-1.2-.8-1.8 0Z" fill={solid(T.text)} fillOpacity="0.65" />
    <path d="M5 19h14" stroke={solid(T.jump)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconConstraint: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3" y="4.5" width="7" height="7" rx="1.8" fill={tint(T.cylinder, 0.36)} stroke={solid(T.cylinder)} strokeWidth="1.5" />
    <rect x="14" y="12.5" width="7" height="7" rx="1.8" fill={tint(T.accent, 0.36)} stroke={solid(T.accent)} strokeWidth="1.5" />
    <path d="m9.5 10.5 5 3" stroke={solid(T.warning)} strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="12" r="2" fill={solid(T.warning)} />
  </svg>
);

export const IconParticle: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="m12 3 1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3Z" fill={tint(T.coin, 0.4)} stroke={solid(T.coin)} strokeWidth="1.45" strokeLinejoin="round" />
    <circle cx="18.2" cy="5.5" r="1.4" fill={solid(T.info)} />
    <circle cx="6.2" cy="17.8" r="1.5" fill={solid(T.accent)} />
    <circle cx="17.8" cy="17.5" r="1.1" fill={solid(T.warning)} />
  </svg>
);

export const IconLight3D: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M12 4.5a5.2 5.2 0 0 0-3.2 9.3c.6.5 1 1.2 1 2h4.4c0-.8.4-1.5 1-2A5.2 5.2 0 0 0 12 4.5Z" fill={tint(T.warning, 0.38)} stroke={solid(T.warning)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M9.8 18.5h4.4M10.6 20.8h2.8M12 1.8v1.2M4.8 4.8l.9.9M19.2 4.8l-.9.9" stroke={solid(T.warning)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconSound3D: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4 9.5h3.5L12.5 5.5v13l-5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill={tint(T.info, 0.36)} stroke={solid(T.info)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M15.8 8.8a4.6 4.6 0 0 1 0 6.4M18.4 6.5a8 8 0 0 1 0 11" stroke={solid(T.accent)} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const IconTool: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M14.7 6.3a4.3 4.3 0 0 0 5.1 5.1l-8.4 8.4a2 2 0 1 1-2.8-2.8l8.4-8.4a4.3 4.3 0 0 0-5.1-5.1L14 5.6l-1.4 1.4-2.1-2.1" fill={tint(T.success, 0.28)} stroke={solid(T.success)} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconSeat: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M6.5 5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2V12h-11V5.5Z" fill={tint(T.info, 0.34)} stroke={solid(T.info)} strokeWidth="1.5" />
    <rect x="4.5" y="12" width="15" height="4.2" rx="1.4" fill={tint(T.info, 0.2)} stroke={solid(T.info)} strokeWidth="1.5" />
    <path d="M7.5 16.5v4M16.5 16.5v4" stroke={solid(T.info)} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const IconVehicleSeat: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.2" fill={tint(T.accent, 0.22)} stroke={solid(T.accent)} strokeWidth="1.7" />
    <circle cx="12" cy="12" r="2.2" fill={solid(T.accent)} />
    <path d="M4.5 10.8h5.3M14.2 10.8h5.3M12 14.2v5.8" stroke={solid(T.accent)} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);
