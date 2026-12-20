// Shared 3D Avatar Customizer Workbench with live turntable stage, camera/pose/backdrop toolbar,
// Currently Wearing strip, 3D Portrait Capture, and 5 accessible tabs covering all 10 slots + emotes.

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Palette, RotateCcw, Save, Shield, Shirt, Smile, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { BodyPartId } from '../../api/types';
import { resolveAvatarAccessories } from '../../api/avatars';
import type { HumanoidPart } from '../../engine/avatar/avatarBuilder';
import {
  getBackdropSpec,
  type PortraitCaptureOptions,
  type StageBackdropId,
  type StageCameraView,
  type StagePreviewPose
} from '../../engine/avatar/avatarPortraitCapture';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useAuthStore } from '../../store/useAuthStore';
import { AvatarPreviewCanvas, type AvatarPreviewCanvasHandle } from './AvatarPreviewCanvas';
import { AvatarBodyPanel } from './AvatarBodyPanel';
import { AvatarCatalogPicker } from './AvatarCatalogPicker';
import { AvatarStarterPresets } from './AvatarStarterPresets';
import { AvatarSavedOutfits } from './AvatarSavedOutfits';
import { AvatarWearingStrip } from './AvatarWearingStrip';
import { AvatarStageToolbar } from './AvatarStageToolbar';
import { AvatarEmotesPanel } from './AvatarEmotesPanel';
import { AvatarPortraitModal } from './AvatarPortraitModal';
import type { AvatarStarterPreset } from './avatarStarterPresets';
import {
  CLOTHING_KINDS,
  GEAR_KINDS,
  isDraftDirty,
  slotFieldForKind,
  toAvatarDraft,
  toUpdateRequest,
  type AvatarDraft,
  type WearableSlotField
} from './avatarDraft';
type WorkbenchTab = 'looks' | 'body' | 'clothing' | 'gear' | 'emotes';

export interface AvatarWorkbenchProps {
  active?: boolean;
  className?: string;
}

export const AvatarWorkbench: React.FC<AvatarWorkbenchProps> = ({ active = true, className = '' }) => {
  const { t } = useI18n();
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const canvasRef = useRef<AvatarPreviewCanvasHandle | null>(null);

  const avatar = useAvatarStore((state) => state.avatar);
  const signedInUserId = useAuthStore((state) => state.user?.id);
  const catalog = useAvatarStore((state) => state.catalog);
  const isLoading = useAvatarStore((state) => state.isLoading);
  const isSaving = useAvatarStore((state) => state.isSaving);
  const error = useAvatarStore((state) => state.error);
  const load = useAvatarStore((state) => state.load);
  const save = useAvatarStore((state) => state.save);
  const resetToStarter = useAvatarStore((state) => state.resetToStarter);

  const [activeTab, setActiveTab] = useState<WorkbenchTab>('looks');
  const [draft, setDraft] = useState<AvatarDraft>(() => toAvatarDraft(null));
  const [justSaved, setJustSaved] = useState(false);
  const [cameraView, setCameraView] = useState<StageCameraView>('full');
  const [previewPose, setPreviewPose] = useState<StagePreviewPose>('idle');
  const [backdrop, setBackdrop] = useState<StageBackdropId>('studio');
  const [portraitOpen, setPortraitOpen] = useState(false);

  useEffect(() => {
    if (!active) return;
    setJustSaved(false);
    void load();
  }, [active, load]);

  useEffect(() => {
    if (active) setDraft(toAvatarDraft(avatar));
  }, [active, avatar]);

  const accessories = useMemo(() => resolveAvatarAccessories(draft, catalog), [draft, catalog]);
  const isDirty = isDraftDirty(draft, avatar);
  const backdropSpec = getBackdropSpec(backdrop);

  const tabs: Array<{ id: WorkbenchTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'looks', label: t.clothing.tabPresets, Icon: Sparkles },
    { id: 'body', label: t.clothing.tabColors, Icon: Palette },
    { id: 'clothing', label: t.clothing.tabClothing, Icon: Shirt },
    { id: 'gear', label: t.clothing.tabAccessories, Icon: Shield },
    { id: 'emotes', label: t.clothing.tabEmotes, Icon: Smile }
  ];

  const markEdited = () => setJustSaved(false);
  const handlePresetSelect = (preset: AvatarStarterPreset) => { markEdited(); setDraft((prev) => ({ ...prev, ...preset.colors })); };
  const handleApplyOutfit = (saved: AvatarDraft) => { markEdited(); setDraft({ ...saved, partIds: { ...saved.partIds }, emoteIds: [...saved.emoteIds] }); };
  const handleSkinTone = (hex: string) => { markEdited(); setDraft((prev) => ({ ...prev, headColor: hex, leftArmColor: hex, rightArmColor: hex })); };
  const handleColorChange = (part: HumanoidPart, hexColor: string) => { markEdited(); setDraft((prev) => ({ ...prev, [`${part}Color`]: hexColor })); };
  const handleAccessorySelect = (field: WearableSlotField, id: string) => { markEdited(); setDraft((prev) => ({ ...prev, [field]: id })); };
  const handlePartSelect = (part: BodyPartId, id: string) => { markEdited(); setDraft((prev) => ({ ...prev, partIds: { ...prev.partIds, [part]: id || undefined } })); };
  const handleToggleEmote = (emoteId: string) => {
    markEdited();
    setDraft((prev) => {
      if (prev.emoteIds.includes(emoteId)) return { ...prev, emoteIds: prev.emoteIds.filter((id) => id !== emoteId) };
      if (prev.emoteIds.length >= 4) return prev;
      return { ...prev, emoteIds: [...prev.emoteIds, emoteId] };
    });
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = idx;
    if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    setActiveTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  };

  const handleSave = async () => {
    const succeeded = await save(toUpdateRequest(draft));
    if (succeeded) setJustSaved(true);
  };

  const handleCapture = useCallback(
    (options: PortraitCaptureOptions) => canvasRef.current?.capturePortrait(options) ?? '',
    []
  );

  return (
    <div className={`flex-1 min-h-0 flex flex-col ${className}`}>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        <div className="lg:w-[390px] shrink-0 p-4 sm:p-5 border-b lg:border-b-0 lg:border-e border-[color:var(--mochi-border)] flex flex-col gap-3 bg-[var(--mochi-bg)] lg:overflow-y-auto">
          <div
            className="relative flex-1 min-h-[300px] rounded-2xl border border-[color:var(--mochi-border)] overflow-hidden"
            style={{ background: backdropSpec.stageCss }}
          >
            {isDirty && (
              <span className="absolute top-3 start-3 z-10 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-400">
                {t.clothing.unsavedHint}
              </span>
            )}
            <AvatarPreviewCanvas
              ref={canvasRef}
              colors={draft}
              accessories={accessories}
              userId={signedInUserId}
              cameraView={cameraView}
              previewPose={previewPose}
              className="w-full h-full min-h-[300px]"
            />
            {isLoading && !avatar && (
              <div className="absolute inset-0 flex items-center justify-center bg-[var(--mochi-bg)]/70 text-xs text-[color:var(--mochi-text-sub)] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{t.avatarEditor.loading}</span>
              </div>
            )}
          </div>

          <p className="text-[11px] text-center text-[color:var(--mochi-text-muted)]">{t.avatarEditor.previewHint}</p>

          <AvatarStageToolbar
            cameraView={cameraView}
            onCameraViewChange={setCameraView}
            previewPose={previewPose}
            onPreviewPoseChange={setPreviewPose}
            backdrop={backdrop}
            onBackdropChange={setBackdrop}
            onOpenPortrait={() => setPortraitOpen(true)}
          />

          <AvatarWearingStrip draft={draft} catalog={catalog} onUnequip={(field) => handleAccessorySelect(field, '')} />
        </div>

        <div className="flex-1 min-w-0 flex flex-col lg:overflow-hidden">
          <div
            role="tablist"
            aria-label={t.avatarEditor.title}
            className="flex items-center gap-1 overflow-x-auto px-5 pt-3 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0 scrollbar-none"
          >
            {tabs.map(({ id, label, Icon }, idx) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  ref={(el) => { tabRefs.current[idx] = el; }}
                  id={`${baseId}-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`relative shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition-mochi-ui ${
                    selected
                      ? 'border-[color:var(--mochi-blue)] text-[color:var(--mochi-text)]'
                      : 'border-transparent text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${selected ? 'text-[color:var(--mochi-blue-hover,var(--mochi-blue))]' : ''}`} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 lg:overflow-y-auto p-5 sm:p-6">
            <div role="tabpanel" aria-labelledby={`${baseId}-tab-looks`} hidden={activeTab !== 'looks'} className="space-y-5">
              <AvatarStarterPresets colors={draft} onSelect={handlePresetSelect} />
              <AvatarSavedOutfits userId={signedInUserId} currentDraft={draft} onApply={handleApplyOutfit} />
            </div>

            <div role="tabpanel" aria-labelledby={`${baseId}-tab-body`} hidden={activeTab !== 'body'}>
              <AvatarBodyPanel
                draft={draft}
                catalog={catalog}
                onSkinTone={handleSkinTone}
                onColorChange={handleColorChange}
                onPartSelect={handlePartSelect}
              />
            </div>

            <div role="tabpanel" aria-labelledby={`${baseId}-tab-clothing`} hidden={activeTab !== 'clothing'} className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[color:var(--mochi-text)]">{t.avatarEditor.accessories}</h3>
              {CLOTHING_KINDS.map((kind) => {
                const field = slotFieldForKind(kind);
                return <AvatarCatalogPicker key={kind} kind={kind} items={catalog} selectedId={draft[field]} onSelect={(id) => handleAccessorySelect(field, id)} />;
              })}
            </div>

            <div role="tabpanel" aria-labelledby={`${baseId}-tab-gear`} hidden={activeTab !== 'gear'} className="space-y-4">
              {GEAR_KINDS.map((kind) => {
                const field = slotFieldForKind(kind);
                return <AvatarCatalogPicker key={kind} kind={kind} items={catalog} selectedId={draft[field]} onSelect={(id) => handleAccessorySelect(field, id)} />;
              })}
            </div>

            <div role="tabpanel" aria-labelledby={`${baseId}-tab-emotes`} hidden={activeTab !== 'emotes'}>
              <AvatarEmotesPanel catalog={catalog} selectedIds={draft.emoteIds} onToggle={handleToggleEmote} onPreview={setPreviewPose} />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-6 mb-3 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 dark:text-rose-300">
          <span>{t.avatarEditor[error]}</span>
          <button type="button" onClick={() => void load()} className="font-bold underline shrink-0 hover:text-rose-400">{t.avatarEditor.retry}</button>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] shrink-0">
        <button type="button" onClick={() => void resetToStarter()} disabled={isSaving} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-50">
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.avatarEditor.reset}</span>
        </button>
        <div className="flex items-center gap-3">
          {justSaved && !isDirty && <span className="text-xs font-bold text-emerald-500 dark:text-emerald-400">{t.avatarEditor.saved}</span>}
          <button type="button" onClick={() => void handleSave()} disabled={isSaving || !isDirty} className="mochi-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold disabled:opacity-50">
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Save className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{isSaving ? t.avatarEditor.saving : t.avatarEditor.save}</span>
          </button>
        </div>
      </div>

      <AvatarPortraitModal isOpen={portraitOpen} initialBackdrop={backdrop} onCapture={handleCapture} onClose={() => setPortraitOpen(false)} />
    </div>
  );
};
