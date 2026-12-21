// Main portal viewport switcher: renders the active Mochi page for the current route.
// Only the landing and catalog surfaces ship in the initial bundle; everything
// else is code-split so first paint never pays for three.js, the Lua VM or the
// admin tools.

import React, { Suspense, useState } from 'react';
import { LandingHero } from './LandingHero';
import { NativePlayerWelcome } from './player/NativePlayerWelcome';
import { isTauri } from '../native/tauriBridge';
import { DashboardHome } from './DashboardHome';
import { GameCatalog } from './GameCatalog';
import { AdminForbidden } from './admin/AdminForbidden';
import { GameLaunchOverlay } from './player/GameLaunchOverlay';
import { ThemePreviewBanner } from './theme/ThemePreviewBanner';
import { useSocialStore } from '../store/useSocialStore';
import { canAccessAdminPortal } from '../api/admin';
import { AuthMode } from './AuthModal';
import type { MochiNavTab } from './MochiNavbar';
import { GameSummary, UserProfile } from '../api/types';
import { openOutfitStudio } from '../routes/outfitRouting';

const PlayerViewport = React.lazy(() => import('./PlayerViewport'));
const AdminPortal = React.lazy(() => import('./admin/AdminPortal'));
const ShopPage = React.lazy(() => import('./shop/ShopPage').then((m) => ({ default: m.ShopPage })));
const ThemeStorePage = React.lazy(() => import('../pages/ThemeStorePage'));
const AvatarPage = React.lazy(() => import('../pages/AvatarPage'));
const FriendsPage = React.lazy(() => import('../pages/FriendsPage'));
const MessagesPage = React.lazy(() => import('../pages/MessagesPage'));
const InventoryPage = React.lazy(() => import('../pages/InventoryPage'));
const TradePage = React.lazy(() => import('../pages/TradePage'));
const GroupsPage = React.lazy(() => import('../pages/GroupsPage'));
const NewsPage = React.lazy(() => import('../pages/NewsPage'));
const SettingsPage = React.lazy(() => import('../pages/SettingsPage'));
const MochiPlusPage = React.lazy(() => import('../pages/MochiPlusPage'));
const TopupPage = React.lazy(() => import('../pages/TopupPage'));
const GameDetailPage = React.lazy(() => import('./games/GameDetailPage'));
const DownloadPage = React.lazy(() => import('../pages/DownloadPage'));

const RouteFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center py-24">
    <div className="w-8 h-8 rounded-full border-2 border-tone-accent/25 border-t-tone-accent animate-spin" />
  </div>
);

export interface AppContentProps {
  activeTab: MochiNavTab;
  user: UserProfile | null;
  games: GameSummary[];
  activeGame: GameSummary | null;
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

export const AppContent: React.FC<AppContentProps> = ({
  activeTab,
  user,
  games,
  activeGame,
  playMapId,
  currentPlayGame,
  catalogSearch,
  detailGame,
  profileLookup,
  onClearProfileLookup,
  onPlayGame,
  onInspectGame,
  onFollowFriend,
  onOpenCreator,
  onNavigateTab,
  onOpenAuth,
  onSignOut,
  onOpenProfile,
  onCatalogChanged,
  isPlayerMenuOpen = false,
  onTogglePlayerMenu,
  onLeaveGame,
  isGameSettingsOpen = false,
  onOpenGameSettings,
  onCloseGameSettings
}) => {
  const [messageFocus, setMessageFocus] = useState<string | null>(null);

  const openMessages = (name: string) => {
    const threadId = useSocialStore.getState().ensureThread(name);
    setMessageFocus(threadId);
    onNavigateTab('messages');
  };

  const renderRoute = (): React.ReactNode => {
    if (activeTab === 'admin') {
      if (user && canAccessAdminPortal(user)) {
        return <AdminPortal currentUser={user} onCatalogChanged={onCatalogChanged} />;
      }
      return (
        <AdminForbidden
          isAuthenticated={Boolean(user)}
          onReturnHome={() => onNavigateTab('home')}
          onOpenSignIn={() => onOpenAuth('signin')}
        />
      );
    }

    if (activeTab === 'shop') {
      return (
        <ShopPage
          onOpenAuth={() => onOpenAuth('signin')}
          onOpenThemeStore={() => onNavigateTab('themes')}
          onNavigateTab={(tab) => onNavigateTab(tab)}
          onCreateOutfit={() => openOutfitStudio(() => onNavigateTab('avatar'))}
        />
      );
    }

    if (activeTab === 'themes') {
      return <ThemeStorePage onOpenAuth={() => onOpenAuth('signin')} onNavigateTab={(tab) => onNavigateTab(tab)} />;
    }

    if (activeTab === 'profile') {
      return (
        <SettingsPage
          user={user}
          initialSection="profile"
          lookupIdentifier={profileLookup}
          onSelectGame={onInspectGame ?? onPlayGame}
          onClearLookup={onClearProfileLookup}
          onSignOut={onSignOut}
          onOpenProfile={onOpenProfile}
          onOpenThemeStore={() => onNavigateTab('themes')}
          onFollowFriend={onFollowFriend}
          onOpenMessages={openMessages}
        />
      );
    }

    if (activeTab === 'settings') {
      return (
        <SettingsPage
          user={user}
          initialSection="security"
          onSelectGame={onInspectGame ?? onPlayGame}
          onSignOut={onSignOut}
          onOpenProfile={onOpenProfile}
          onOpenThemeStore={() => onNavigateTab('themes')}
          onFollowFriend={onFollowFriend}
          onOpenMessages={openMessages}
        />
      );
    }

    if (activeTab === 'download') {
      return <DownloadPage onPlayWeb={() => onNavigateTab('catalog')} />;
    }

    if (!user) {
      if (activeTab === 'game' && detailGame) {
        return (
          <GameDetailPage key={typeof detailGame === 'string' ? detailGame : detailGame.id}
            game={detailGame}
            onBack={() => onNavigateTab('catalog')}
            onPlayGame={onPlayGame}
            onOpenCreator={onOpenCreator}
            onRequireAuth={() => onOpenAuth('signin')}
          />
        );
      }
      if (activeTab === 'catalog') {
        return (
          <div className="max-w-7xl mx-auto w-full px-2 sm:px-4 py-4">
            <GameCatalog games={games} onPlayGame={onPlayGame} onInspectGame={onInspectGame} initialSearch={catalogSearch} />
          </div>
        );
      }
      if (isTauri()) {
        return (
          <NativePlayerWelcome onInspectGame={onInspectGame}
            games={games}
            onOpenSignIn={() => onOpenAuth('signin')}
            onOpenSignUp={() => onOpenAuth('signup')}
            onRequestPlay={onPlayGame}
            onBrowseCatalog={() => onNavigateTab('catalog')}
          />
        );
      }
      return (
        <LandingHero onInspectGame={onInspectGame}
          games={games}
          onOpenSignIn={() => onOpenAuth('signin')}
          onOpenSignUp={() => onOpenAuth('signup')}
          onRequestPlay={onPlayGame}
        />
      );
    }

    switch (activeTab) {
      case 'player':
        return (
          <PlayerViewport
            activeGame={playMapId ? currentPlayGame : activeGame}
            isSidebarOpen={isPlayerMenuOpen}
            onToggleSidebar={onTogglePlayerMenu}
            onLeaveGame={onLeaveGame ?? (() => onNavigateTab('home'))}
            onTeleportGame={(t) => onFollowFriend?.(t.targetGameId, t.shard ?? null, t.accessCode)}
            isSettingsOpen={isGameSettingsOpen}
            onOpenSettings={onOpenGameSettings}
            onCloseSettings={onCloseGameSettings}
          />
        );
      case 'game':
        return detailGame ? (
          <GameDetailPage key={typeof detailGame === 'string' ? detailGame : detailGame.id}
            game={detailGame} onBack={() => onNavigateTab('catalog')} onPlayGame={onPlayGame}
            onOpenCreator={onOpenCreator} onRequireAuth={() => onOpenAuth('signin')}
          />
        ) : (
          <DashboardHome games={games} onPlayGame={onPlayGame} onInspectGame={onInspectGame} onFollowFriend={onFollowFriend} onNavigateTab={onNavigateTab} />
        );
      case 'avatar':
        return <AvatarPage />;
      case 'catalog':
        return (
          <div className="max-w-7xl mx-auto w-full px-2 sm:px-4 py-4">
            <GameCatalog games={games} onPlayGame={onPlayGame} onInspectGame={onInspectGame} initialSearch={catalogSearch} />
          </div>
        );
      case 'friends':
        return (
          <FriendsPage
            onOpenMessages={openMessages}
            onFollowFriend={onFollowFriend}
            onOpenProfile={onOpenCreator}
          />
        );
      case 'messages':
        return <MessagesPage key={messageFocus || 'inbox'} initialThreadId={messageFocus} />;
      case 'inventory':
        return <InventoryPage onGoShop={() => onNavigateTab('shop')} />;
      case 'trade':
        return <TradePage onGoShop={() => onNavigateTab('shop')} onOpenFriends={() => onNavigateTab('friends')} />;
      case 'groups':
        return <GroupsPage />;
      case 'news':
        return <NewsPage />;
      case 'plus':
        return <MochiPlusPage onNavigateTab={(tab) => onNavigateTab(tab)} onOpenAuth={() => onOpenAuth('signin')} />;
      case 'topup':
        return <TopupPage onNavigateTab={(tab) => onNavigateTab(tab)} onOpenAuth={() => onOpenAuth('signin')} />;
      case 'home':
      default:
        return <DashboardHome games={games} onPlayGame={onPlayGame} onInspectGame={onInspectGame} onFollowFriend={onFollowFriend} onNavigateTab={onNavigateTab} />;
    }
  };

  const suspenseFallback =
    activeTab === 'player' && Boolean(user) ? (
      <section className="mochi-player-shell">
        <GameLaunchOverlay
          game={playMapId ? currentPlayGame : activeGame}
          phase="loading"
          isMenuOpen={isPlayerMenuOpen}
          onToggleMenu={onTogglePlayerMenu}
          onLeaveGame={onLeaveGame ?? (() => onNavigateTab('home'))}
        />
      </section>
    ) : (
      <RouteFallback />
    );

  return (
    <>
      <Suspense fallback={suspenseFallback}>{renderRoute()}</Suspense>
      {activeTab !== 'player' && (
        <ThemePreviewBanner onOpenThemeStore={() => onNavigateTab('themes')} />
      )}
    </>
  );
};

export default AppContent;
