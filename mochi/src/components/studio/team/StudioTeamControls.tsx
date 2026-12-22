// Always-mounted Team Create trigger and its drawer. Keeps the panel open state
// out of StudioPage so the editor shell only needs one line of JSX.

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Users } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import type { TeamCreateApi } from './useTeamCreate';
import { StudioTeamPanel } from './StudioTeamPanel';

export interface StudioTeamControlsProps {
  team: TeamCreateApi;
}

export const StudioTeamControls: React.FC<StudioTeamControlsProps> = ({ team }) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid="team-create-open" title={t.team.buttonLabel} aria-label={t.team.buttonLabel} aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className={`h-8 px-2 rounded-[var(--studio-radius-control)] border text-xs font-bold shadow-lg flex items-center gap-2 transition-studio-transform duration-fast ease-studio-out ${team.isLive ? 'bg-studio-success/15 border-studio-success/50 text-studio-success' : 'bg-studio-card border-studio-border text-studio-text hover:border-studio-accent'}`}
      >
        <Users className="w-3.5 h-3.5" />
        <span className="hidden 2xl:inline">{t.team.buttonLabel}</span>
        {team.collaborators.length > 0 && <span className="font-mono">{team.collaborators.length}</span>}
      </button>
      {isOpen && createPortal(<StudioTeamPanel team={team} onClose={() => setIsOpen(false)} />, document.body)}
    </>
  );
};
