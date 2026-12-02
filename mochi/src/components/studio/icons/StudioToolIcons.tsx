// Precision 3D Studio tool icons: tri-axis RGB transform gizmos, CSG boolean
// operations, alignment, grouping, lighting bake, and sculpted terrain brushes.

import React from 'react';
import { solid, T, tint, type StudioIconProps } from './iconTokens';

const base = (className = 'w-5 h-5') => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  'aria-hidden': true as const,
  className: `${className} shrink-0`
});

export const IconGizmoMove: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M12 13V4m0 0-2.6 2.8M12 4l2.6 2.8" stroke={solid(T.success)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 13h8.2m0 0-2.5-2.5M20.2 13l-2.5 2.5" stroke={solid(T.danger)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 13 5.2 19.2m0 0 3.3-.2M5.2 19.2l.4-3.3" stroke={solid(T.accent)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="13" r="2.2" fill={solid(T.text)} />
  </svg>
);

export const IconGizmoRotate: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <ellipse cx="12" cy="12" rx="8.5" ry="4.2" transform="rotate(-28 12 12)" stroke={solid(T.accent)} strokeWidth="1.6" />
    <ellipse cx="12" cy="12" rx="8.5" ry="4.2" transform="rotate(32 12 12)" stroke={solid(T.danger)} strokeWidth="1.5" strokeOpacity="0.85" />
    <circle cx="12" cy="12" r="6.8" stroke={solid(T.success)} strokeWidth="1.35" strokeDasharray="3.2 2.4" />
    <circle cx="12" cy="12" r="2.1" fill={solid(T.warning)} />
  </svg>
);

export const IconGizmoScale: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M12 13V5.5" stroke={solid(T.success)} strokeWidth="1.75" strokeLinecap="round" />
    <path d="M12 13h7" stroke={solid(T.danger)} strokeWidth="1.75" strokeLinecap="round" />
    <path d="m12 13-5.8 5.2" stroke={solid(T.accent)} strokeWidth="1.75" strokeLinecap="round" />
    <rect x="9.8" y="3" width="4.4" height="4.4" rx="1" fill={solid(T.success)} />
    <rect x="17" y="10.8" width="4.4" height="4.4" rx="1" fill={solid(T.danger)} />
    <rect x="3.5" y="16.4" width="4.4" height="4.4" rx="1" fill={solid(T.accent)} />
    <rect x="10.2" y="11.2" width="3.6" height="3.6" rx="0.8" fill={solid(T.text)} />
  </svg>
);

export const IconCsgUnion: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h7.5A1.5 1.5 0 0 1 15 5.5V9h3.5A1.5 1.5 0 0 1 20 10.5V18a1.5 1.5 0 0 1-1.5 1.5H11A1.5 1.5 0 0 1 9.5 18v-3.5H6A1.5 1.5 0 0 1 4.5 13V5.5Z" fill={tint(T.accent, 0.36)} stroke={solid(T.accent)} strokeWidth="1.6" strokeLinejoin="round" />
    <rect x="9.5" y="9" width="5.5" height="5.5" rx="0.8" fill={tint(T.info, 0.55)} />
  </svg>
);

export const IconCsgSubtract: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h7.5A1.5 1.5 0 0 1 15 5.5V9H9.5v5.5H6A1.5 1.5 0 0 1 4.5 13V5.5Z" fill={tint(T.warning, 0.36)} stroke={solid(T.warning)} strokeWidth="1.6" strokeLinejoin="round" />
    <rect x="9.5" y="9" width="10" height="10" rx="1.5" fill={tint(T.danger, 0.16)} stroke={solid(T.danger)} strokeWidth="1.5" strokeDasharray="2.8 2" />
  </svg>
);

export const IconCsgSeparate: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="3.5" width="8.2" height="8.2" rx="1.5" fill={tint(T.info, 0.36)} stroke={solid(T.info)} strokeWidth="1.5" />
    <rect x="12.3" y="12.3" width="8.2" height="8.2" rx="1.5" fill={tint(T.violet, 0.36)} stroke={solid(T.violet)} strokeWidth="1.5" />
    <path d="m14.8 9.2 4.2-4.2m0 0h-3m3 0v3M9.2 14.8 5 19m0 0h3m-3 0v-3" stroke={solid(T.text)} strokeOpacity="0.8" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconSnapGrid: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4.5 9h15M4.5 15h15M9 4.5v15M15 4.5v15" stroke={tint(T.muted, 0.65)} strokeWidth="1.4" strokeLinecap="round" />
    <rect x="6.8" y="6.8" width="4.4" height="4.4" rx="1" fill={tint(T.warning, 0.4)} stroke={solid(T.warning)} strokeWidth="1.4" />
    <circle cx="15" cy="15" r="2.2" fill={solid(T.accent)} />
  </svg>
);

export const IconAnchor: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="5.5" r="2.3" fill={tint(T.accent, 0.35)} stroke={solid(T.accent)} strokeWidth="1.6" />
    <path d="M12 7.8v11.7M8.5 10.8h7M5 13.5a7 7 0 0 0 14 0" stroke={solid(T.accent)} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m4.2 14.6.8-1.6 1.8.6M19.8 14.6l-.8-1.6-1.8.6" stroke={solid(T.info)} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconWeld: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="3.5" y="6.5" width="7.5" height="11" rx="1.5" fill={tint(T.success, 0.3)} stroke={solid(T.success)} strokeWidth="1.5" />
    <rect x="13" y="6.5" width="7.5" height="11" rx="1.5" fill={tint(T.info, 0.28)} stroke={solid(T.info)} strokeWidth="1.5" />
    <path d="M11 9.5h2M11 14.5h2M12 3.5v2M12 18.5v2" stroke={solid(T.warning)} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IconAlignBottom: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="5" y="6" width="5.5" height="10.5" rx="1.2" fill={tint(T.accent, 0.38)} stroke={solid(T.accent)} strokeWidth="1.45" />
    <rect x="13.5" y="10" width="5.5" height="6.5" rx="1.2" fill={tint(T.info, 0.32)} stroke={solid(T.info)} strokeWidth="1.45" />
    <path d="M3.5 19.5h17" stroke={solid(T.warning)} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IconCenterX: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M12 3v18" stroke={solid(T.warning)} strokeWidth="1.5" strokeDasharray="2.5 2" strokeLinecap="round" />
    <rect x="4.5" y="6" width="15" height="4.8" rx="1.2" fill={tint(T.accent, 0.34)} stroke={solid(T.accent)} strokeWidth="1.45" />
    <rect x="7" y="13.2" width="10" height="4.8" rx="1.2" fill={tint(T.info, 0.34)} stroke={solid(T.info)} strokeWidth="1.45" />
  </svg>
);

export const IconLockPart: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" stroke={solid(T.muted)} strokeWidth="1.65" strokeLinecap="round" />
    <rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill={tint(T.warning, 0.3)} stroke={solid(T.warning)} strokeWidth="1.55" />
    <circle cx="12" cy="15.2" r="1.4" fill={solid(T.warning)} />
  </svg>
);

export const IconGroupParts: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M4 7.5V4h3.5M20 7.5V4h-3.5M4 16.5V20h3.5M20 16.5V20h-3.5" stroke={solid(T.info)} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="6.5" y="6.5" width="6" height="6" rx="1.2" fill={tint(T.accent, 0.4)} stroke={solid(T.accent)} strokeWidth="1.4" />
    <rect x="11.5" y="11.5" width="6" height="6" rx="1.2" fill={tint(T.model, 0.42)} stroke={solid(T.model)} strokeWidth="1.4" />
  </svg>
);

export const IconUngroupParts: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="4" y="4" width="7" height="7" rx="1.3" fill={tint(T.warning, 0.34)} stroke={solid(T.warning)} strokeWidth="1.45" />
    <rect x="13" y="13" width="7" height="7" rx="1.3" fill={tint(T.info, 0.34)} stroke={solid(T.info)} strokeWidth="1.45" />
    <path d="m14.5 9.5 3.5-3.5M9.5 14.5 6 18" stroke={solid(T.muted)} strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2" />
  </svg>
);

export const IconBakeLight: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="8.5" r="3.6" fill={tint(T.warning, 0.45)} stroke={solid(T.warning)} strokeWidth="1.5" />
    <path d="M12 2.5v1.3M6.2 5.2l1 1M17.8 5.2l-1 1M9.2 13l-2.5 5M14.8 13l2.5 5M12 13.2V18" stroke={solid(T.warning)} strokeWidth="1.45" strokeLinecap="round" />
    <polygon points="12,16.5 20.5,19.5 12,22 3.5,19.5" fill={tint(T.accent, 0.32)} stroke={solid(T.accent)} strokeWidth="1.35" strokeLinejoin="round" />
  </svg>
);

export const IconPlaytest: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="8.8" fill={tint(T.success, 0.2)} stroke={solid(T.success)} strokeWidth="1.5" />
    <polygon points="10,8.2 16.8,12 10,15.8" fill={solid(T.success)} stroke={solid(T.success)} strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const IconDuplicate: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <rect x="4" y="4" width="10.5" height="10.5" rx="2" fill={tint(T.muted, 0.2)} stroke={solid(T.muted)} strokeWidth="1.45" />
    <rect x="9.5" y="9.5" width="10.5" height="10.5" rx="2" fill={tint(T.accent, 0.35)} stroke={solid(T.accent)} strokeWidth="1.5" />
  </svg>
);

export const IconDelete: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M5.5 7.5h13l-1 11.5a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8l-1-11.5Z" fill={tint(T.danger, 0.24)} stroke={solid(T.danger)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M4 7.5h16M9.5 7.5V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2v2.3M10 11.5v5.5M14 11.5v5.5" stroke={solid(T.danger)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconUndo: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M9 7.5 4.5 11.5 9 15.5" stroke={solid(T.info)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5 11.5h9.5a5 5 0 1 1 0 10h-3" stroke={solid(T.text)} strokeOpacity="0.85" strokeWidth="1.65" strokeLinecap="round" />
  </svg>
);

export const IconSave: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h9.4L20 7.1V19.5A1.5 1.5 0 0 1 18.5 21h-12A1.5 1.5 0 0 1 5 19.5v-15Z" fill={tint(T.accent, 0.25)} stroke={solid(T.accent)} strokeWidth="1.5" strokeLinejoin="round" />
    <rect x="8" y="3.5" width="7" height="5" rx="0.8" fill={tint(T.text, 0.22)} stroke={solid(T.accent)} strokeWidth="1.3" />
    <rect x="8" y="13" width="8" height="7.5" rx="1" fill={tint(T.info, 0.35)} stroke={solid(T.info)} strokeWidth="1.3" />
  </svg>
);

export const IconBrushRaise: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 19c2.8 0 4.8-6.5 9-6.5S18.2 19 21 19H3Z" fill={tint(T.success, 0.36)} stroke={solid(T.success)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 10.5V4m0 0-2.8 2.8M12 4l2.8 2.8" stroke={solid(T.success)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconBrushLower: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 13.5c2.8 0 4.8 5.5 9 5.5s6.2-5.5 9-5.5V20H3v-6.5Z" fill={tint(T.warning, 0.32)} stroke={solid(T.warning)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 4v6.5m0 0-2.8-2.8M12 10.5l2.8-2.8" stroke={solid(T.warning)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconBrushSmooth: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 16.5c3-5.5 6-5.5 9 0s6 5.5 9 0" stroke={solid(T.info)} strokeWidth="1.8" strokeLinecap="round" />
    <path d="M3 11.5c3-5.5 6-5.5 9 0s6 5.5 9 0" stroke={tint(T.accent, 0.65)} strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconBrushFlatten: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 19 7 12.5h10L21 19H3Z" fill={tint(T.accent, 0.32)} stroke={solid(T.accent)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M4.5 9h15" stroke={solid(T.warning)} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IconBrushPaint: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="m14.8 4.2 5 5-7.4 7.4a3 3 0 0 1-2.1.9H6.5v-3.8c0-.8.3-1.5.9-2.1l7.4-7.4Z" fill={tint(T.violet, 0.34)} stroke={solid(T.violet)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M5.5 19.5c1.5 0 2.7-.8 3-2" stroke={solid(T.info)} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IconBrushErase: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="m14 5 6 6-6.8 6.8a2 2 0 0 1-1.4.6H7.2l-3.2-3.2a2 2 0 0 1 0-2.8L14 5Z" fill={tint(T.danger, 0.28)} stroke={solid(T.danger)} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M11 8 17 14M6 19.5h14" stroke={solid(T.danger)} strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

export const IconBrushCave: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 19.5 9.5 6.5 14.5 12l2.5-3.5L21 19.5H3Z" fill={tint(T.muted, 0.3)} stroke={solid(T.text)} strokeOpacity="0.82" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M9.5 19.5v-3.5a2.5 2.5 0 0 1 5 0v3.5h-5Z" fill={solid(T.accent)} fillOpacity="0.45" stroke={solid(T.accent)} strokeWidth="1.4" />
  </svg>
);

export const IconBrushWater: React.FC<StudioIconProps> = ({ className }) => (
  <svg {...base(className)}>
    <path d="M3 13.2c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0 3.6-1.4 5.4 0L21 14v5H3v-5.8Z" fill={tint(T.info, 0.34)} />
    <path d="M3 10.5c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0 3.6-1.4 5.4 0" stroke={solid(T.info)} strokeWidth="1.65" strokeLinecap="round" />
    <path d="M3 15.8c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0 3.6-1.4 5.4 0" stroke={solid(T.accent)} strokeWidth="1.65" strokeLinecap="round" />
  </svg>
);
