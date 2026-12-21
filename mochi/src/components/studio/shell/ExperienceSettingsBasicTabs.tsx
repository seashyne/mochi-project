// Basic Info, Permissions, Security & Comms, and Monetization sections for ExperienceSettingsModal.

import React from 'react';
import { Globe2, Lock, Rocket, Users } from 'lucide-react';
import {
  EXPERIENCE_GENRES,
  type ExperienceGenre,
  type ExperiencePlayability,
  type ExperienceSettings,
  type ExperienceTextChatMode
} from '@/engine/studio/experienceSettings';
import { useOptionalI18n } from '@/i18n/context';
import { enStudio } from '@/i18n/locales/enStudio';
import { slugifyProjectTitle } from '@/pages/studio/studioArchiveIo';

const sliderVars = (value: number, min: number, max: number): React.CSSProperties =>
  ({ '--control-value': value, '--attr-min': min, '--attr-max': max }) as React.CSSProperties;

const fieldClass =
  'w-full px-3 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border/80 text-xs text-studio-text focus:outline-none focus:border-studio-accent transition-studio-transform duration-fast ease-studio-out';

const SwitchItem: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <div className="min-w-0">
      <div className="text-xs font-medium text-studio-text">{label}</div>
      <div className="text-[11px] text-studio-muted">{hint}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full border transition-studio-transform duration-fast ease-studio-out relative shrink-0 ${
        checked ? 'bg-studio-accent/80 border-studio-accent' : 'bg-studio-bg border-studio-border'
      }`}
    >
      <span
        className={`absolute top-[2px] w-3.5 h-3.5 rounded-full bg-studio-text shadow-sm transition-studio-transform duration-fast ease-studio-out ${
          checked ? 'start-[18px]' : 'start-[2px]'
        }`}
      />
    </button>
  </div>
);

export interface ExpBasicInfoProps {
  title: string;
  slug: string;
  versionNumber?: string;
  description: string;
  settings: ExperienceSettings;
  onUpdateMeta: (patch: { title?: string; slug?: string; versionNumber?: string; description?: string }) => void;
  onChange: (patch: Partial<ExperienceSettings>) => void;
  onOpenPublish?: () => void;
}

export const ExpBasicInfoTab: React.FC<ExpBasicInfoProps> = ({
  title, slug, description, settings, onUpdateMeta, onChange, onOpenPublish
}) => {
  const studioT = useOptionalI18n()?.t.studio ?? enStudio;
  const devices: { key: keyof ExperienceSettings['playableDevices']; label: string }[] = [
    { key: 'desktop', label: studioT.expSettingsDeviceDesktop },
    { key: 'mobile', label: studioT.expSettingsDeviceMobile },
    { key: 'tablet', label: studioT.expSettingsDeviceTablet },
    { key: 'gamepad', label: studioT.expSettingsDeviceGamepad }
  ];

  return (
    <div className="space-y-4">
      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <div className="text-xs font-semibold text-studio-text">{studioT.expSettingsIdentityHeading}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-[11px] font-medium text-studio-muted">{studioT.expSettingsNameLabel}</span>
            <input value={title} onChange={(e) => onUpdateMeta({ title: e.target.value, slug: slugifyProjectTitle(e.target.value) })} className={fieldClass} />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] font-medium text-studio-muted">{studioT.expSettingsSlugLabel}</span>
            <input value={slug} onChange={(e) => onUpdateMeta({ slug: slugifyProjectTitle(e.target.value) })} className={`${fieldClass} font-mono`} />
          </label>
        </div>
        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-studio-muted">{studioT.expSettingsGenreLabel}</span>
          <select
            value={settings.genre}
            onChange={(e) => onChange({ genre: e.target.value as ExperienceGenre })}
            className={fieldClass}
          >
            {EXPERIENCE_GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] font-medium text-studio-muted">{studioT.expSettingsDescLabel}</span>
          <textarea rows={3} value={description} onChange={(e) => onUpdateMeta({ description: e.target.value })} className={fieldClass} />
        </label>
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs font-semibold text-studio-text">{studioT.expSettingsVersioningHintTitle}</div>
          <div className="text-[11px] text-studio-muted">{studioT.expSettingsVersioningHint}</div>
        </div>
        {onOpenPublish && (
          <button type="button" data-testid="exp-settings-open-publish-btn" onClick={onOpenPublish} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-studio-accent/15 hover:bg-studio-accent/25 border border-studio-accent/40 text-xs font-semibold text-studio-accent shrink-0 transition-studio-transform duration-fast ease-studio-out">
            <Rocket className="w-3.5 h-3.5" />
            <span>{studioT.expSettingsOpenPublishBtn}</span>
          </button>
        )}
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-2.5">
        <div className="text-xs font-semibold text-studio-text">{studioT.expSettingsDevicesHeading}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {devices.map((d) => {
            const active = settings.playableDevices[d.key];
            return (
              <button
                key={d.key}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ playableDevices: { ...settings.playableDevices, [d.key]: !active } })}
                className={`py-2 px-3 rounded-lg border text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
                  active
                    ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-semibold'
                    : 'border-studio-border/70 bg-studio-bg text-studio-muted hover:text-studio-text'
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const ExpPermissionsTab: React.FC<{
  settings: ExperienceSettings;
  onChange: (patch: Partial<ExperienceSettings>) => void;
}> = ({ settings, onChange }) => {
  const playabilityOpts: { id: ExperiencePlayability; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'public', label: 'Public', desc: 'Everyone on Mochi can join', icon: <Globe2 className="w-4 h-4 text-studio-success" /> },
    { id: 'friends', label: 'Friends Only', desc: 'Only your friends & team', icon: <Users className="w-4 h-4 text-studio-info" /> },
    { id: 'private', label: 'Private', desc: 'Only you & collaborators', icon: <Lock className="w-4 h-4 text-studio-warning" /> }
  ];
  const playerPresets = [1, 8, 16, 30, 50];

  return (
    <div className="space-y-4">
      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-2.5">
        <div className="text-xs font-semibold text-studio-text">Playability &amp; Access</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {playabilityOpts.map((opt) => {
            const active = settings.playability === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ playability: opt.id })}
                className={`p-3 rounded-xl border text-start space-y-1 transition-studio-transform duration-fast ease-studio-out ${
                  active
                    ? 'border-studio-accent bg-studio-accent/16 text-studio-text shadow-sm'
                    : 'border-studio-border/70 bg-studio-bg/80 text-studio-muted hover:text-studio-text'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-xs text-studio-text">
                  {opt.icon}
                  <span>{opt.label}</span>
                </div>
                <div className="text-[11px] text-studio-muted">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-xs font-semibold text-studio-text">
            <span>Maximum Players per Server</span>
            <span className="px-2 py-0.5 rounded bg-studio-bg text-studio-accent tabular-nums">{settings.maxPlayers} players</span>
          </span>
          <input
            type="range" min="1" max="60" step="1" value={settings.maxPlayers}
            style={sliderVars(settings.maxPlayers, 1, 60)}
            onChange={(e) => onChange({ maxPlayers: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>
        <div className="flex items-center gap-1.5">
          {playerPresets.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange({ maxPlayers: n })}
              className={`flex-1 py-1 rounded-lg border text-xs font-medium tabular-nums transition-studio-transform duration-fast ease-studio-out ${
                settings.maxPlayers === n
                  ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-semibold'
                  : 'border-studio-border/70 bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="divide-y divide-studio-border/40 pt-1">
          <SwitchItem label="Allow Private Servers" hint="Let players create invite-only rooms for friends" checked={settings.allowPrivateServers} onChange={(allowPrivateServers) => onChange({ allowPrivateServers })} />
          <SwitchItem label="Allow Copying (Uncopylocked)" hint="Allow creators to clone this place as a learning template" checked={settings.allowCopying} onChange={(allowCopying) => onChange({ allowCopying })} />
        </div>
      </section>
    </div>
  );
};

export const ExpSecurityTab: React.FC<{
  settings: ExperienceSettings;
  onChange: (patch: Partial<ExperienceSettings>) => void;
}> = ({ settings, onChange }) => {
  const chatModes: { id: ExperienceTextChatMode; label: string }[] = [
    { id: 'both', label: 'Classic + Bubble' },
    { id: 'classic', label: 'Classic Only' },
    { id: 'bubble', label: 'Bubble Only' },
    { id: 'disabled', label: 'Disabled' }
  ];

  return (
    <div className="space-y-4">
      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 divide-y divide-studio-border/40">
        <SwitchItem label="Allow HTTP Requests" hint="Permit server Luau scripts to call external web endpoints" checked={settings.allowHttpRequests} onChange={(allowHttpRequests) => onChange({ allowHttpRequests })} />
        <SwitchItem label="Enable Studio Access to API Services" hint="Allow DataStore and Cloud API testing inside Mochi Studio" checked={settings.allowStudioApiAccess} onChange={(allowStudioApiAccess) => onChange({ allowStudioApiAccess })} />
        <SwitchItem label="Allow Third-Party Sales" hint="Permit marketplace item prompts from other creators" checked={settings.allowThirdPartySales} onChange={(allowThirdPartySales) => onChange({ allowThirdPartySales })} />
        <SwitchItem label="Spatial Voice Chat" hint="Enable proximity microphone voice inside live servers" checked={settings.voiceChatEnabled} onChange={(voiceChatEnabled) => onChange({ voiceChatEnabled })} />
      </section>

      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-2">
        <div className="text-xs font-semibold text-studio-text">In-Experience Text Chat</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {chatModes.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={settings.textChatMode === m.id}
              onClick={() => onChange({ textChatMode: m.id })}
              className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-studio-transform duration-fast ease-studio-out ${
                settings.textChatMode === m.id
                  ? 'border-studio-accent bg-studio-accent/18 text-studio-text font-semibold'
                  : 'border-studio-border/70 bg-studio-bg text-studio-muted hover:text-studio-text'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export const ExpMonetizationTab: React.FC<{
  settings: ExperienceSettings;
  onChange: (patch: Partial<ExperienceSettings>) => void;
  onOpenMonetizationManager?: () => void;
}> = ({ settings, onChange, onOpenMonetizationManager }) => (
  <div className="space-y-4">
    <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 space-y-3">
      <SwitchItem label="Paid Access" hint="Require a one-time Mochi Coin unlock before entering" checked={settings.paidAccessEnabled} onChange={(paidAccessEnabled) => onChange({ paidAccessEnabled })} />
      {settings.paidAccessEnabled && (
        <label className="block space-y-1 pt-2 border-t border-studio-border/40">
          <span className="text-[11px] font-medium text-studio-muted">Access Price (Mochi Coins)</span>
          <input type="number" min="0" max="100000" step="5" value={settings.paidAccessPrice} onChange={(e) => onChange({ paidAccessPrice: Number(e.target.value) })} className={`${fieldClass} max-w-[180px] tabular-nums`} />
        </label>
      )}
    </section>
    <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-border/60 divide-y divide-studio-border/40">
      <SwitchItem label="Enable Game Passes" hint="Allow permanent VIP perks, tools, and unlocks in this experience" checked={settings.allowGamePasses} onChange={(allowGamePasses) => onChange({ allowGamePasses })} />
      <SwitchItem label="Enable Developer Products" hint="Allow consumable currency packs, revives, and boosts" checked={settings.allowDeveloperProducts} onChange={(allowDeveloperProducts) => onChange({ allowDeveloperProducts })} />
    </section>
    {onOpenMonetizationManager && (
      <section className="p-3.5 rounded-xl bg-studio-surface/70 border border-studio-accent/35 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-studio-text">GamePasses, Products &amp; Revenue (85% Share)</div>
          <div className="text-[11px] text-studio-muted">Create passes, edit pricing, copy Luau scripts, and track live payouts</div>
        </div>
        <button type="button" data-testid="exp-settings-open-monetization-btn" onClick={onOpenMonetizationManager} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-studio-accent/15 hover:bg-studio-accent/25 border border-studio-accent/40 text-xs font-semibold text-studio-accent shrink-0">
          <Rocket className="w-3.5 h-3.5" />
          <span>Manage Items &amp; Analytics</span>
        </button>
      </section>
    )}
  </div>
);
