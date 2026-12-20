// Ribbon primitives shared by every ribbon tab: elevated duotone tool buttons,
// grouped sections with crisp captions, and hairline vertical separators.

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
  'group flex flex-col items-center justify-start gap-1.5 min-w-[60px] px-2 py-1.5 rounded-xl border text-[11px] font-medium leading-none transition-studio-transform duration-fast ease-studio-out select-none';
const IDLE =
  'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/85 hover:border-studio-border/65';
const ACTIVE =
  'border-studio-accent/65 bg-studio-accent/18 text-studio-text font-semibold shadow-sm';
const DISABLED = 'opacity-35 cursor-not-allowed';

export const RibbonButton: React.FC<RibbonButtonProps> = ({
  icon,
  label,
  onClick,
  active = false,
  disabled = false,
  title,
  testId
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title ?? label}
    data-testid={testId}
    className={`${BASE} ${active ? ACTIVE : IDLE} ${disabled ? DISABLED : ''}`}
  >
    <span
      className={`flex items-center justify-center w-9 h-9 rounded-lg border transition-studio-transform duration-fast ease-studio-out ${
        active
          ? 'bg-studio-accent/22 border-studio-accent/50 shadow-sm'
          : 'bg-studio-bg/65 border-studio-border/55 group-hover:bg-studio-bg group-hover:border-studio-border group-hover:scale-[1.05]'
      }`}
    >
      {icon}
    </span>
    <span className="truncate max-w-[74px]">{label}</span>
  </button>
);

export const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children
}) => (
  <div className="flex flex-col items-center gap-1 px-2 py-1 rounded-xl bg-studio-panel/65 border border-studio-border/55 shrink-0">
    <div className="flex items-start gap-1">{children}</div>
    <span className="text-[10px] uppercase tracking-wider text-studio-muted/80 font-semibold">
      {label}
    </span>
  </div>
);

export const RibbonDivider: React.FC = () => (
  <div className="w-px self-stretch my-2 bg-studio-border/45 shrink-0 hidden" />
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
    className={`flex flex-col items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-[9px] font-mono leading-none transition-studio-transform duration-fast ease-studio-out ${
      active
        ? 'border-studio-accent/60 bg-studio-accent/20 text-studio-text'
        : 'border-studio-border bg-studio-bg text-studio-muted hover:text-studio-text'
    }`}
  >
    <span className="uppercase tracking-wide">{label}</span>
    <span className="text-[11px] font-bold text-studio-text">{value}</span>
  </button>
);
