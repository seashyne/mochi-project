// Community Member Roster (with profile photos + role toggles) and Published Community Games panels.
import React from 'react';
import { Code2, Gamepad2, Play } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { GroupMemberDetail, GroupPublishedGame, GroupRole } from '../../api/groupStudio';
import { PlayingNow } from '../games/PlayingNow';
import { resolveGameDetailPath, resolvePlayPath } from '../../routes/studioRouting';
import { UserAvatar } from '../common/UserAvatar';

export interface GroupRosterPanelsProps {
  groupName: string;
  ownerId: string;
  isOwner: boolean;
  members: GroupMemberDetail[];
  games: GroupPublishedGame[];
  roleLabel: (role: GroupRole) => string;
  onToggleRole: (userId: string, currentRole: GroupRole) => Promise<void>;
}

export const GroupRosterPanels: React.FC<GroupRosterPanelsProps> = ({
  groupName,
  ownerId,
  isOwner,
  members,
  games,
  roleLabel,
  onToggleRole
}) => {
  const { t } = useI18n();
  const p = t.pages;

  return (
    <>
      <section className="mochi-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[color:var(--mochi-blue)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[color:var(--mochi-text)]">
              {p.groupMembersTitle}
            </h3>
          </div>
          <span className="mochi-chip text-[11px]">{members.length}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {members.map((member) => (
            <div key={member.userId} className="mochi-card-soft flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar
                  name={member.displayName || member.username}
                  avatarUrl={member.avatarUrl}
                  size="md"
                  online={member.presence !== 'offline'}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[color:var(--mochi-text)] truncate">
                    {member.displayName || member.username}
                  </div>
                  <div className="text-[11px] font-mono text-[color:var(--mochi-text-muted)] truncate">
                    @{member.username} • {roleLabel(member.role)}
                  </div>
                </div>
              </div>
              {isOwner && member.userId !== ownerId && (
                <button
                  type="button"
                  onClick={() => void onToggleRole(member.userId, member.role)}
                  className="mochi-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0"
                >
                  {member.role === 'developer' ? p.groupDemoteMemberBtn : p.groupPromoteDevBtn}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mochi-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-[color:var(--mochi-text)]">
              {p.groupGamesTitle}
            </h3>
          </div>
          <span className="mochi-chip text-[11px]">{games.length}</span>
        </div>

        {games.length === 0 ? (
          <p className="text-xs text-[color:var(--mochi-text-muted)]">{p.groupGamesEmpty}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {games.map((g) => (
              <div key={g.id} className="mochi-card-soft flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[color:var(--mochi-text)] truncate">
                    <a href={resolveGameDetailPath(g.id)} className="hover:underline">{g.title}</a>
                  </div>
                  <div className="text-[11px] text-[color:var(--mochi-text-muted)] truncate">
                    {g.creatorName || groupName} • <PlayingNow gameId={g.id} />
                  </div>
                </div>
                <a
                  href={resolvePlayPath(g.id)}
                  className="mochi-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>{t.catalog.playNow}</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
};
