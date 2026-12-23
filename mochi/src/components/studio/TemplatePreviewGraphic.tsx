// Isometric starter scenes share the same palette as their Explorer objects.
import React from 'react';
import { T, solid } from '../../design-system/studio/icons/iconTokens';

function Tile({ x, y, size, color }: { x: number; y: number; size: number; color: string }): React.ReactElement {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} fill={solid(color)}>
      <path d="M-10 0 0 5 10 0v3L0 8l-10-5Z" />
      <path d="M0 5 10 0v3L0 8Z" fill={solid(T.text)} opacity=".28" />
      <path d="M-10 0 0-5 10 0 0 5Z" />
      <path d="M-10 0 0-5 10 0 0 5Z" fill={solid(T.text)} opacity=".16" />
    </g>
  );
}

function Pine({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0v-9" stroke={solid(T.text)} strokeWidth="2" />
      <path d="M-8-5 0-27 8-5 0-3Z" fill={solid(T.success)} />
      <path d="M0-27 8-5 0-3Z" fill={solid(T.text)} opacity=".28" />
    </g>
  );
}

export function TemplatePreviewGraphic({ type }: { type: string }) {
  return (
    <svg className="w-full h-full" viewBox="0 0 120 88" fill="none" aria-hidden="true">
      {type === 'grid' ? (
        <>
          <Tile x={60} y={40} size={5} color={T.muted} />
          <g transform="matrix(1 .5 -1 .5 60 15)" stroke={solid(T.text)} opacity=".7">
            {[10, 20, 30, 40].map(n => <path key={n} d={`M${n} 0v50M0 ${n}h50`} />)}
          </g>
          <Tile x={60} y={36} size={1.4} color={T.accent} />
          <circle cx="60" cy="36" r="3" fill={solid(T.text)} />
        </>
      ) : type === 'terrain' ? (
        <>
          <Tile x={60} y={43} size={4.8} color={T.success} />
          <path d="M29 51 54 39l15 7 21-10" stroke={solid(T.info)} strokeWidth="7" />
          <Pine x={46} y={37} />
          <Pine x={63} y={32} />
          <Pine x={82} y={50} />
        </>
      ) : (
        <>
          <Tile x={95} y={30} size={1.6} color={T.success} />
          <path d="M95 30V7" stroke={solid(T.text)} strokeWidth="2" />
          <path d="M96 7h15l-5 5 5 5H96Z" fill={solid(T.warning)} />
          <Tile x={67} y={30} size={1} color={T.warning} />
          <Tile x={45} y={39} size={1.1} color={T.violet} />
          <Tile x={60} y={53} size={1.2} color={T.info} />
          <Tile x={30} y={64} size={2} color={T.accent} />
        </>
      )}
    </svg>
  );
}
