import type { GameSummary, UserProfile } from '../api/types';
import type { AuthMode } from './AuthModal';
import type { MochiNavTab } from './MochiNavbar';

export interface AppContentProps {
  activeTab: MochiNavTab;
  user: UserProfile | null;
  games: GameSummary[];
  catalogState?: 'loading' | 'failed' | 'ready';
  playMapId: string | null;
  currentPlayGame: GameSummary | null;
  catalogSearch: string;
  detailGame?: GameSummary | string | null;
  profileLookup?: string | null;
  onClearProfileLookup?: () => void;
  onPlayGame: (game: GameSummary, shard?: number, accessCode?: string) => void;
  onInspectGame?: (game: GameSummary) => void;
  onFollowFriend?: (gameId: string, shard?: number | null, accessCode?: string) => void;
  onOpenCreator?: (identifier: string) => void;
  onNavigateTab: (tab: MochiNavTab) => void;
  onOpenAuth: (mode: AuthMode) => void;
  onSignOut: () => void;
  onOpenProfile?: () => void;
  onCatalogChanged?: () => void;
  isPlayerMenuOpen?: boolean;
  onTogglePlayerMenu?: () => void;
  onLeaveGame?: () => void;
  isGameSettingsOpen?: boolean;
  onOpenGameSettings?: () => void;
  onCloseGameSettings?: () => void;
}
