// Notice shown in the Properties dock when several parts are selected: how
// many, which one is being edited, and which rows write to the whole selection.
// Copy comes from the Studio i18n domain; the part name is user data and is
// interpolated in JSX like every other dynamic value in this codebase.

import React from 'react';
import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';

export interface StudioSelectionNoticeProps {
  /** Number of parts in the current selection (always greater than one). */
  count: number;
  /** Name of the primary part, or null when the selection has no resolvable object. */
  primaryName: string | null;
}

export const StudioSelectionNotice: React.FC<StudioSelectionNoticeProps> = ({ count, primaryName }) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  return (
    <div
      className="mx-2.5 my-2 px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-accent/12 text-xs text-studio-accent"
      data-testid="studio-selection-notice"
    >
      {count} {studioT.propsSelectionParts} - {studioT.propsSelectionEditing}{' '}
      {primaryName ?? studioT.propsSelectionPrimary} ({studioT.propsSelectionSyncHint})
    </div>
  );
};
