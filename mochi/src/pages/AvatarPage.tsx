// Full-Page Avatar Customizer Route (/avatar): 2-column 3D Avatar studio.
// The Outfit Studio (/avatar/outfits) is a sub-view of the same tab.

import React, { useEffect, useState } from 'react';
import { Brush, Shirt } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { PageHeader } from '../components/pages/PageHeader';
import { AvatarWorkbench } from '../components/avatar/AvatarWorkbench';
import { OutfitStudioPage } from './OutfitStudioPage';
import { OUTFIT_STUDIO_PATH, OPEN_OUTFIT_EVENT, isOutfitStudioPathname } from '../routes/outfitRouting';

const PANEL_CLASSES = 'mochi-panel rounded-2xl border border-[color:var(--mochi-border)]';

function showingOutfitStudio(): boolean {
  return typeof window !== 'undefined' && isOutfitStudioPathname(window.location.pathname);
}

function openPath(path: string): void {
  if (typeof window !== 'undefined' && window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
}

export const AvatarPage: React.FC = () => {
  const { t } = useI18n();
  const [outfitStudio, setOutfitStudio] = useState(showingOutfitStudio);

  // Browser back/forward between the editor and the Outfit Studio.
  useEffect(() => {
    const sync = () => setOutfitStudio(showingOutfitStudio());
    const open = () => setOutfitStudio(true);
    window.addEventListener('popstate', sync);
    window.addEventListener(OPEN_OUTFIT_EVENT, open);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(OPEN_OUTFIT_EVENT, open);
    };
  }, []);

  if (outfitStudio) {
    return <OutfitStudioPage onBack={() => { openPath('/avatar'); setOutfitStudio(false); }} />;
  }

  return (
    <div data-testid="avatar-page" className="mochi-page">
      <PageHeader
        eyebrow="AVATAR STUDIO"
        icon={Shirt}
        title={t.avatarEditor.title}
        subtitle={t.pages.avatarPageHint}
      />

      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={() => { openPath(OUTFIT_STUDIO_PATH); setOutfitStudio(true); }}
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
          data-testid="open-outfit-studio"
        >
          <Brush className="w-3.5 h-3.5" /> {t.clothing.createOutfit}
        </button>
      </div>

      <section className={`${PANEL_CLASSES} overflow-hidden min-h-[540px] flex flex-col`}>
        <AvatarWorkbench active />
      </section>
    </div>
  );
};

export default AvatarPage;
