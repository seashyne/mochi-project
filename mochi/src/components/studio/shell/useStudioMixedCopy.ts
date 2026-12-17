// Copy for the mixed-state affordance, shared by every Studio surface that
// shows a property whose value differs across the current multi-selection.

import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';

export interface StudioMixedCopy {
  /** Word for the mixed state. */
  label: string;
  /** Explanation shown on hover. */
  title: string;
}

export function useStudioMixedCopy(): StudioMixedCopy {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  return { label: studioT.propsMixed, title: studioT.propsMixedTitle };
}
