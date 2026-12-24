// Renders AuthModal and lazy-loads the post-signup AvatarWelcomeModal so three.js
// stays out of the initial portal bundle.

import React, { Suspense } from 'react';
import { AuthModal, type AuthMode } from './AuthModal';
import type { UserProfile } from '../api/types';

const AvatarWelcomeModal = React.lazy(() =>
  import('./avatar/AvatarWelcomeModal').then((m) => ({ default: m.AvatarWelcomeModal }))
);

export interface PortalAuthOverlaysProps {
  isAuthModalOpen: boolean;
  authMode: AuthMode;
  isAvatarSetupOpen: boolean;
  userId?: string | null;
  onCloseAuth: () => void;
  onAuthSuccess: (user: UserProfile, completedMode?: AuthMode) => void;
  onCloseAvatarSetup: () => void;
  onOpenAvatarPage: () => void;
}

export const PortalAuthOverlays: React.FC<PortalAuthOverlaysProps> = ({
  isAuthModalOpen,
  authMode,
  isAvatarSetupOpen,
  userId,
  onCloseAuth,
  onAuthSuccess,
  onCloseAvatarSetup,
  onOpenAvatarPage
}) => (
  <>
    <AuthModal
      isOpen={isAuthModalOpen}
      onClose={onCloseAuth}
      onSuccess={onAuthSuccess}
      initialMode={authMode}
    />
    {isAvatarSetupOpen && (
      <Suspense fallback={null}>
        <AvatarWelcomeModal
          isOpen={isAvatarSetupOpen}
          userId={userId}
          onClose={onCloseAvatarSetup}
          onOpenFullStudio={onOpenAvatarPage}
        />
      </Suspense>
    )}
  </>
);
