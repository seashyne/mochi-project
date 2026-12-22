// Ribbon primitives shared by every ribbon tab: flat borderless pro-IDE tool buttons,
// subtle hairline group separators, and compact readout chips.

import React from 'react';

export interface RibbonButtonProps {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  testId?: string;
}

const BASE =
  'studio-command group flex flex-col items-center justify-center gap-1 min-w-[52px] px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium leading-none transition-studio-transform duration-fast ease-studio-out select-none';
const IDLE =
  'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/90';
const ACTIVE =
  'border-studio-accent/55 bg-studio-accent/[0.14] text-studio-text font-semibold';
const DISABLED = 'opacity-35 cursor-not-allowed';

export const RibbonButton: React.FC<RibbonButtonProps> = ({
  icon,
  label,
  onClick,
  active,
  disabled = false,
  title,
  testId
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={active}
    title={title ?? label}
    data-testid={testId}
    className={`${BASE} ${active ? ACTIVE : IDLE} ${disabled ? DISABLED : ''}`}
  >
    <span className="flex items-center justify-center w-6 h-6 transition-studio-transform duration-fast ease-studio-out group-hover:scale-105">
      {icon}
    </span>
    <span className="truncate max-w-[112px]">{label}</span>
  </button>
);

export const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children
}) => (
  <div className="flex flex-col items-center justify-between gap-0.5 pe-2.5 me-1 border-e border-studio-border/50 last:border-e-0 last:pe-0 last:me-0 shrink-0">
    <div className="flex items-center gap-0.5">{children}</div>
    <span className="text-[9px] uppercase tracking-wider text-studio-muted/75 font-semibold leading-none">
      {label}
    </span>
  </div>
);

export const RibbonDivider: React.FC = () => (
  <div className="w-px self-stretch my-1.5 bg-studio-border/45 shrink-0 hidden" />
);

export const RibbonChip: React.FC<{
  label: string;
  value: string;
  onClick?: () => void;
  active?: boolean;
  title?: string;
}> = ({ label, value, onClick, active = false, title }) => (
  <button
    type="button"
    onClick={onClick}
    title={title ?? label}
    className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-md border text-[9px] font-mono leading-none transition-studio-transform duration-fast ease-studio-out ${
      active
        ? 'border-studio-accent/60 bg-studio-accent/20 text-studio-text'
        : 'border-studio-border/60 bg-studio-bg/70 text-studio-muted hover:text-studio-text hover:bg-studio-card'
    }`}
  >
    <span className="uppercase tracking-wide">{label}</span>
    <span className="text-[10.5px] font-bold text-studio-text">{value}</span>
  </button>
);
