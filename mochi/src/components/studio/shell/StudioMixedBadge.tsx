// Affordances for a property whose value differs across the current
// multi-selection. Editing such a row applies to every selected part, so the
// dock says so instead of silently showing one part's value.

import React from 'react';

export interface StudioMixedBadgeProps {
  /** Localized word for the mixed state. */
  label: string;
  /** Localized explanation shown on hover. */
  title?: string;
  /** Compact form for icon buttons: a dot instead of a word. */
  compact?: boolean;
}

/** Marks a row whose value differs across the current multi-selection. */
export const StudioMixedBadge: React.FC<StudioMixedBadgeProps> = ({
  label,
  title,
  compact = false
}) => {
  if (compact) {
    return (
      <span
        role="img"
        aria-label={label}
        title={title ?? label}
        className="w-1.5 h-1.5 rounded-full bg-studio-warning shrink-0"
      />
    );
  }
  return (
    <span
      title={title ?? label}
      className="shrink-0 rounded-[3px] bg-studio-warning/15 px-1 text-[9px] font-semibold uppercase tracking-wide text-studio-warning"
    >
      {label}
    </span>
  );
};

export interface StudioMixedDashProps {
  /** Localized explanation shown on hover. */
  title?: string;
}

/**
 * The indeterminate mark that replaces a toggle's knob when the selection
 * disagrees: no definite on or off, so the control must not claim one.
 */
export const StudioMixedDash: React.FC<StudioMixedDashProps> = ({ title }) => (
  <span
    title={title}
    aria-hidden="true"
    className="absolute top-[1.5px] start-[12px] w-2 h-[2px] rounded-full bg-studio-warning"
  />
);
