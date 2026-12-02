// Real connected hardware selector card (Headphones/Speakers output & Microphone input + live level bar)

import React, { useId } from 'react';
import { Headphones, Mic, MicOff, RefreshCw, ChevronDown } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { useAudioDevices } from './useAudioDevices';

export interface PlayerAudioDevicesCardProps {
  settings: GameSettingsValues;
  voiceChatEnabled?: boolean;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
}

export const PlayerAudioDevicesCard: React.FC<PlayerAudioDevicesCardProps> = ({
  settings,
  voiceChatEnabled = true,
  onUpdate
}) => {
  const { t } = useI18n();
  const baseId = useId();
  const devices = useAudioDevices(t.pages.audioDeviceDefault);
  const micMuted = !voiceChatEnabled || settings.micMuted;

  return (
    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <Headphones className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
          <span className="text-xs font-extrabold text-white">{t.pages.audioDevicesTitle}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              micMuted
                ? 'bg-rose-500/15 text-rose-200 border-rose-500/30'
                : 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
            }`}
          >
            {micMuted ? t.pages.voiceMicMuted : t.pages.voiceMicOn}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void devices.requestPermissionAndScan()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-100 transition-colors"
        >
          <RefreshCw className="w-3 h-3 mochi-hud-accent-text" aria-hidden="true" />
          <span>{t.pages.audioDeviceScanBtn}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Output Device (Headphones / Speakers) */}
        <div className="space-y-1.5">
          <label htmlFor={`${baseId}-output`} className="block text-[11px] font-bold text-slate-300">
            {t.pages.audioOutputDeviceLabel}
          </label>
          <div className="relative">
            <select
              id={`${baseId}-output`}
              value={settings.audioOutputDeviceId}
              onChange={(e) => onUpdate({ audioOutputDeviceId: e.target.value })}
              className="w-full appearance-none pe-9 px-3 py-2.5 rounded-xl bg-[#080b12]/90 border border-white/15 text-xs font-medium text-white focus:outline-none focus:border-[var(--mochi-hud-accent,#38bdf8)]"
            >
              {devices.outputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 pointer-events-none absolute end-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
          {!devices.supportsSinkSelection && (
            <p className="text-[10px] text-slate-400">{t.pages.audioSinkUnsupported}</p>
          )}
        </div>

        {/* Input Device (Microphone) */}
        <div className="space-y-1.5">
          <label htmlFor={`${baseId}-mic`} className="block text-[11px] font-bold text-slate-300">
            {t.pages.audioMicDeviceLabel}
          </label>
          <div className="relative">
            <select
              id={`${baseId}-mic`}
              disabled={!voiceChatEnabled}
              value={settings.micInputDeviceId}
              onChange={(e) => {
                onUpdate({ micInputDeviceId: e.target.value });
                if (devices.isMicTesting) {
                  void devices.toggleMicTest(e.target.value, settings.micMuted);
                }
              }}
              className="w-full appearance-none pe-9 px-3 py-2.5 rounded-xl bg-[#080b12]/90 border border-white/15 text-xs font-medium text-white focus:outline-none focus:border-[var(--mochi-hud-accent,#38bdf8)]"
            >
              {devices.inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 pointer-events-none absolute end-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Microphone Mute + Live Test Level Meter */}
      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
        <button
          type="button"
          disabled={!voiceChatEnabled}
          onClick={() => {
            const nextMuted = !settings.micMuted;
            onUpdate({ micMuted: nextMuted });
            if (nextMuted && devices.isMicTesting) devices.stopMicTest();
          }}
          aria-pressed={micMuted}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors disabled:opacity-40 ${
            micMuted
              ? 'bg-rose-500/20 text-rose-200 border-rose-500/35'
              : 'bg-white/[0.06] text-slate-200 border-white/10 hover:bg-white/10'
          }`}
        >
          {micMuted ? <MicOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Mic className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />}
          <span>{t.pages.audioMicMute}</span>
        </button>

        <button
          type="button"
          disabled={micMuted}
          onClick={() => void devices.toggleMicTest(settings.micInputDeviceId, micMuted)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors disabled:opacity-40 ${
            devices.isMicTesting
              ? 'mochi-hud-accent-btn border-transparent'
              : 'bg-white/[0.06] text-slate-200 border-white/10 hover:bg-white/10'
          }`}
        >
          <span>{devices.isMicTesting ? t.pages.audioMicTestStop : t.pages.audioMicTest}</span>
        </button>

        <div className="flex-1 min-w-[7rem] h-2 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
          <div
            className="h-full rounded-full mochi-hud-accent-btn transition-[width] duration-75"
            style={{ width: `${devices.isMicTesting ? Math.max(4, devices.micLevel) : 0}%` }}
          />
        </div>
      </div>

      {devices.scanError && (
        <p className="text-[11px] text-rose-300" role="status">{devices.scanError}</p>
      )}
    </div>
  );
};
