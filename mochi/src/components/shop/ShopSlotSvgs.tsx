// Custom vector illustrations for M31 Shop slots: hair, face, back, pants & emotes.

export function renderHairSvg(style: string, color: string) {
  if (style === 'afro') {
    return <circle cx="50" cy="44" r="24" fill={color} />;
  }
  if (style === 'ponytail') {
    return (
      <g>
        <path d="M26 52 C26 24 74 24 74 52 Z" fill={color} />
        <path d="M70 36 C86 38 88 64 74 72 C76 58 70 48 64 44 Z" fill={color} opacity="0.88" />
      </g>
    );
  }
  return (
    <path d="M24 56 L30 24 L42 38 L50 18 L58 38 L70 24 L76 56 Z" fill={color} stroke="#ffffff33" strokeWidth="1.5" />
  );
}

export function renderFaceSvg(style: string, color: string) {
  if (style === 'smile') {
    return (
      <g>
        <circle cx="38" cy="40" r="4" fill="#e2e8f0" />
        <circle cx="62" cy="40" r="4" fill="#e2e8f0" />
        <path d="M35 56 Q50 70 65 56" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g>
      <rect x="20" y="38" width="26" height="16" rx="4" fill={color} stroke="#94a3b8" strokeWidth="2" />
      <rect x="54" y="38" width="26" height="16" rx="4" fill={color} stroke="#94a3b8" strokeWidth="2" />
      <rect x="46" y="43" width="8" height="4" fill="#cbd5e1" />
    </g>
  );
}

export function renderBackSvg(style: string, color: string) {
  if (style === 'pack') {
    return (
      <g>
        <rect x="30" y="26" width="40" height="48" rx="10" fill={color} stroke="#ffffff33" strokeWidth="2" />
        <rect x="36" y="46" width="28" height="20" rx="5" fill="#0f172a" opacity="0.35" />
      </g>
    );
  }
  if (style === 'katana') {
    return (
      <g>
        <line x1="24" y1="22" x2="76" y2="74" stroke={color} strokeWidth="6" strokeLinecap="round" />
        <line x1="76" y1="22" x2="24" y2="74" stroke={color} strokeWidth="6" strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g>
      <path d="M46 48 L14 26 L20 62 L46 56 Z" fill={color} opacity="0.88" />
      <path d="M54 48 L86 26 L80 62 L54 56 Z" fill={color} opacity="0.88" />
    </g>
  );
}

export function renderPantsSvg(style: string, color: string) {
  const shortY = style === 'shorts' ? 54 : 76;
  return (
    <g>
      <path d={`M30 26 L70 26 L72 ${shortY} L54 ${shortY} L50 48 L46 ${shortY} L28 ${shortY} Z`} fill={color} stroke="#ffffff26" strokeWidth="2" />
      {style === 'stripe' && <rect x="33" y="64" width="12" height="5" fill="#f8fafc" opacity="0.85" />}
    </g>
  );
}

export function renderEmoteSvg(color: string) {
  return (
    <g>
      <circle cx="50" cy="28" r="10" fill={color} />
      <path d="M50 40 L50 62 M34 48 L50 44 L72 30 M40 76 L50 62 L60 76" stroke={color} strokeWidth="5" strokeLinecap="round" fill="none" />
    </g>
  );
}
