// Full-Page Avatar Customizer Route (/avatar): 2-column 3D Avatar studio.

import React from 'react';
import { Shirt } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { PageHeader } from '../components/pages/PageHeader';
import { AvatarWorkbench } from '../components/avatar/AvatarWorkbench';

export const AvatarPage: React.FC = () => {
  const { t } = useI18n();

  return (
    <div data-testid="avatar-page" className="mochi-page">
      <PageHeader
        eyebrow="AVATAR STUDIO"
        icon={Shirt}
        title={t.avatarEditor.title}
        subtitle={t.pages.avatarPageHint}
      />

      <section className="mochi-panel rounded-2xl border border-[color:var(--mochi-border)] overflow-hidden min-h-[540px] flex flex-col">
        <AvatarWorkbench active />
      </section>
    </div>
  );
};

export default AvatarPage;
