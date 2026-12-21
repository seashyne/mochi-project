// Explicit absence of media. A game title is never converted into cover art.
import type { ReactElement } from 'react';
import { ImageOff } from 'lucide-react';
import { useI18n } from '../../i18n/context';

export interface GameCoverEmptyProps {
  className?: string;
  title?: string;
}

export function GameCoverEmpty({ className = '' }: GameCoverEmptyProps): ReactElement {
  const { t } = useI18n();
  return (
    <div data-testid="game-cover-empty" className={`portal-no-cover ${className}`}>
      <ImageOff size={26} aria-hidden="true" />
      <span>{t.pages.gameNoCover}</span>
    </div>
  );
}
