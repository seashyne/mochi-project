import React from 'react';
import type { TerrainBiomeId } from '@/engine/studio/advancedTypes';
import { TERRAIN_MATERIAL_COLORS as palette } from '@/engine/studio/advancedTypes';

// Original miniature landscapes. Pigments come from the same palette as the mesh.
export function Landscape({ id }: { id: TerrainBiomeId }) {
  const gid = React.useId().replace(/:/g, '');
  const sand = id === 'dunes', night = id === 'cavern', snow = id === 'mountains' || id === 'lake';
  const flat = id === 'flat', island = id === 'island';
  const front = sand ? palette.sand : night ? palette.basalt : snow ? palette.rock : palette.grass;
  const sky = night ? palette.asphalt : sand ? palette.sand : palette.water;
  const fir = <g fill={palette.basalt} opacity=".66"><path d="M0 0l7-13H4l5-11 5 11h-3l7 13H0Z" /></g>;
  return <svg viewBox="0 0 160 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id={gid} x2="0" y2="1">
        <stop stopColor={sky} /><stop offset=".74" stopColor={night ? palette.rock : palette.ice} />
      </linearGradient>
    </defs>
    <rect width="160" height="64" fill={'url(#' + gid + ')'} />
    <circle cx={sand ? 45 : 120} cy={sand ? 20 : 15} r={sand ? 13 : 7} fill={palette.snow} opacity=".94" />
    <path d="M0 37L32 19 54 32 98 17 121 32 153 25 160 28V64H0Z" fill={sky} opacity=".47" />
    {!flat && !sand && <g transform={island ? 'translate(36 15) scale(.6)' : undefined}>
      <path d="M0 48L39 13 62 32 87 4 146 48Z" fill={snow ? palette.rock : front} />
      <path d="M39 13L31 41 67 37ZM87 4L74 34 142 46Z" fill={palette.asphalt} opacity=".42" />
      {snow && <path d="M17 33L39 13 58 29 43 24 38 28 31 25ZM64 30L87 4 121 29 96 20 87 25 79 19Z" fill={palette.snow} />}
    </g>}
    <path d={sand ? 'M0 38Q34 17 78 36T160 23V64H0Z' : 'M0 33Q54 48 91 38T160 30V64H0Z'} fill={front}/>
    <path d="M0 46Q37 32 87 49T160 42V64H0Z" fill={sand ? palette.dirt : palette.basalt} opacity=".32" />
    {(id === 'lake' || island) && <g>
      <path d="M0 41H160V64H0Z" fill={palette.water}/>
      {island && <><ellipse fill={palette.sand} cx="77" cy="43" rx="49" ry="8" />
        <path d="M32 43L57 34 92 32 118 43Q81 50 32 43" fill={front}/></>}
      <path d="M17 54H43M95 57H124M137 47H155M55 60H68" stroke={palette.ice} opacity=".8"/>
    </g>}
    {id === 'river' && <path fill={palette.ice} d="M79 35Q45 41 86 44T37 64H86Q139 48 93 43T83 35"/>}
    {sand && <ellipse cx="97" cy="48" rx="24" ry="4" fill={palette.water}/>}
    {!sand && !night && !island && <g>
      <g transform="translate(11 49)">{fir}</g><g transform="translate(28 51) scale(.68)">{fir}</g>
      <g transform="translate(131 53) scale(1.33)">{fir}</g>
    </g>}
    {night && <path fill={palette.basalt} d="M0 0H160V64H125L102 35 89 16 67 13 47 29 31 64H0Z" />}
  </svg>;
}
