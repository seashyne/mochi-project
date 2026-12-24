import type { ReactElement } from 'react';
import { CalendarDays, Gamepad2, UsersRound } from 'lucide-react';
import type { GameSummary } from '../../api/types';
import { useI18n } from '../../i18n/context';

export function GameProfileStats({ game }: { game: GameSummary }): ReactElement {
  const { t, lang } = useI18n();
  const updated = new Date(game.updatedAt);
  const metrics = [
    { icon: Gamepad2, label: t.pages.gameTotalPlays, value: game.playCount?.toLocaleString(lang) },
    { icon: UsersRound, label: t.creatorPortal.expMaxPlayersLabel, value: game.maxPlayers?.toLocaleString(lang) },
    {
      icon: CalendarDays, label: t.creatorPortal.updatedLabel,
      value: Number.isNaN(updated.valueOf()) ? null : updated.toLocaleDateString(lang, { dateStyle: 'medium' })
    }
  ];
  return (
    <dl className="mochi-profile-stats">
      {metrics.map(({ icon: Icon, label, value }) => (
        <div key={label}>
          <dt><Icon aria-hidden="true" className="w-4 h-4 shrink-0" />{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
