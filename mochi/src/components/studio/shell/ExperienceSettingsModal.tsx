// Per-Experience Settings native <dialog> modal (Basic Info, Permissions,
// World & Physics, Avatar & Camera, Security & Comms, Monetization).

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Coins, Globe2, Info, RotateCcw, Save, ShieldCheck, SlidersHorizontal, UserCheck, X
} from 'lucide-react';
import type { ExperienceSettings } from '@/engine/studio/experienceSettings';
import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';
import {
  ExpBasicInfoTab,
  ExpMonetizationTab,
  ExpPermissionsTab,
  ExpSecurityTab
} from './ExperienceSettingsBasicTabs';
import { ExpAvatarCameraTab, ExpWorldPhysicsTab } from './ExperienceSettingsWorldTabs';

export type ExperienceSettingsTab =
  | 'basic'
  | 'permissions'
  | 'world'
  | 'avatar'
  | 'security'
  | 'monetization';

export interface ExperienceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  slug: string;
  versionNumber?: string;
  description: string;
  settings: ExperienceSettings;
  onUpdateMeta: (patch: { title?: string; slug?: string; versionNumber?: string; description?: string }) => void;
  onChange: (patch: Partial<ExperienceSettings>) => void;
  onReset: () => void;
  onSaveNow?: () => Promise<void>;
  onOpenPublish?: () => void;
  onOpenAnalytics?: () => void;
}

const NAV_ITEMS: { id: ExperienceSettingsTab; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: 'basic', label: 'Basic Info', desc: 'Name, Genre, Devices', icon: <Info className="w-4 h-4" /> },
  { id: 'permissions', label: 'Permissions', desc: 'Access & Server Size', icon: <Globe2 className="w-4 h-4" /> },
  { id: 'world', label: 'World & Physics', desc: 'Gravity, Speed, Jump', icon: <SlidersHorizontal className="w-4 h-4" /> },
  { id: 'avatar', label: 'Avatar & Camera', desc: 'Rig, Scale, Zoom', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'security', label: 'Security & Comms', desc: 'HTTP, API, Chat', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'monetization', label: 'Monetization', desc: 'Passes & Products', icon: <Coins className="w-4 h-4" /> }
];

export const ExperienceSettingsModal: React.FC<ExperienceSettingsModalProps> = ({
  open, onClose, title, slug, versionNumber, description,
  settings, onUpdateMeta, onChange, onReset, onSaveNow, onOpenPublish, onOpenAnalytics
}) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<ExperienceSettingsTab>('basic');
  const [saving, setSaving] = useState(false);

  const navItems = NAV_ITEMS.map((item) =>
    item.id === 'basic'
      ? { ...item, label: studioT.expSettingsTabBasic, desc: studioT.expSettingsTabBasicDesc }
      : item
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined' || 'closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOut = false;
    const onDown = (e: PointerEvent) => { downOut = isOutside(e); };
    const onUp = (e: PointerEvent) => { if (downOut && isOutside(e)) dialog.close(); };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!open) return null;

  const handleSaveAndClose = async () => {
    if (!onSaveNow) { onClose(); return; }
    setSaving(true);
    try {
      await onSaveNow();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      data-testid="experience-settings-modal"
      aria-labelledby={titleId}
      onClose={onClose}
      className="studio-dialog"
    >
      <div className="flex flex-col max-h-[86vh]">
        <header className="flex items-center justify-between gap-3 px-4 py-3 bg-studio-ribbon border-b border-studio-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-studio-accent/18 border border-studio-accent/40 flex items-center justify-center text-studio-accent shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id={titleId} className="text-sm font-bold text-studio-text truncate">
                  {studioT.expSettingsTitle}
                </h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-studio-accent/15 text-studio-accent shrink-0">
                  {settings.genre}
                </span>
              </div>
              <p className="text-[11px] text-studio-muted truncate">
                {title} &middot; {settings.playability} &middot; {settings.maxPlayers} max players &middot; Gravity {settings.gravity}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-studio-muted hover:text-studio-text hover:bg-studio-card transition-studio-transform duration-fast ease-studio-out"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          <nav
            aria-label="Experience settings categories"
            className="sm:w-52 shrink-0 p-2 border-b sm:border-b-0 sm:border-e border-studio-border/70 bg-studio-surface/65 flex sm:flex-col gap-1 overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`exp-settings-tab-${item.id}`}
                  aria-pressed={active}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--studio-radius-control)] border text-start transition-studio-transform duration-fast ease-studio-out shrink-0 ${
                    active
                      ? 'border-studio-accent/55 bg-studio-accent/16 text-studio-text font-semibold shadow-sm'
                      : 'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
                  }`}
                >
                  <span className={active ? 'text-studio-accent' : 'text-studio-muted'}>{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-xs leading-tight truncate">{item.label}</span>
                    <span className="hidden sm:block text-[10px] font-normal text-studio-muted truncate">
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4">
            {tab === 'basic' && (
              <ExpBasicInfoTab
                title={title} slug={slug} versionNumber={versionNumber} description={description}
                settings={settings} onUpdateMeta={onUpdateMeta} onChange={onChange}
                onOpenPublish={onOpenPublish ? () => { onClose(); onOpenPublish(); } : undefined}
              />
            )}
            {tab === 'permissions' && <ExpPermissionsTab settings={settings} onChange={onChange} />}
            {tab === 'world' && <ExpWorldPhysicsTab settings={settings} onChange={onChange} />}
            {tab === 'avatar' && <ExpAvatarCameraTab settings={settings} onChange={onChange} />}
            {tab === 'security' && <ExpSecurityTab settings={settings} onChange={onChange} />}
            {tab === 'monetization' && (
              <ExpMonetizationTab
                settings={settings}
                onChange={onChange}
                onOpenMonetizationManager={onOpenAnalytics ? () => { onClose(); onOpenAnalytics(); } : undefined}
              />
            )}
          </div>
        </div>

        <footer className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-studio-border bg-studio-ribbon/90 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-studio-border bg-studio-card text-xs font-medium text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{studioT.expSettingsResetBtn}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-studio-border bg-studio-card text-xs font-medium text-studio-text hover:bg-studio-card/80 transition-studio-transform duration-fast ease-studio-out"
            >
              {studioT.expSettingsCancelBtn}
            </button>
            <button
              type="button"
              data-testid="exp-settings-save-btn"
              disabled={saving}
              onClick={() => void handleSaveAndClose()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-studio-accent hover:bg-studio-accent/90 text-studio-on-accent text-xs font-semibold shadow-sm transition-studio-transform duration-fast ease-studio-out disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? studioT.expSettingsSavingBtn : studioT.expSettingsSaveBtn}</span>
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
};
