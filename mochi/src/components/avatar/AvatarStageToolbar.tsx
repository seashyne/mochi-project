// Compact 3D turntable toolbar: camera framing (Full/Head), pose preview pills,
// studio backdrop swatches, and the 3D Profile Photo capture trigger.

import React from 'react';
import { Camera, Maximize2, User } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  STAGE_BACKDROPS,
  type StageBackdropId,
  type StageCameraView,
  type StagePreviewPose
} from '../../engine/avatar/avatarPortraitCapture';
import type { ClothingTranslations } from '../../i18n/clothingTypes';

export interface AvatarStageToolbarProps {
  cameraView: StageCameraView;
  onCameraViewChange: (view: StageCameraView) => void;
  previewPose: StagePreviewPose;
  onPreviewPoseChange: (pose: StagePreviewPose) => void;
  backdrop: StageBackdropId;
  onBackdropChange: (backdrop: StageBackdropId) => void;
  onOpenPortrait: () => void;
}

const POSES: Array<{ id: StagePreviewPose; labelKey: keyof ClothingTranslations }> = [
  { id: 'idle', labelKey: 'poseIdle' },
  { id: 'walk', labelKey: 'poseWalk' },
  { id: 'wave', labelKey: 'poseWave' },
  { id: 'dance', labelKey: 'poseDance' },
  { id: 'cheer', labelKey: 'poseCheer' },
  { id: 'spin', labelKey: 'poseSpin' }
];

export const AvatarStageToolbar: React.FC<AvatarStageToolbarProps> = ({
  cameraView,
  onCameraViewChange,
  previewPose,
  onPreviewPoseChange,
  backdrop,
  onBackdropChange,
  onOpenPortrait
}) => {
  const { t } = useI18n();

  return (
    <div className="space-y-2.5" data-testid="avatar-stage-toolbar">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)]">
          <button
            type="button"
            aria-pressed={cameraView === 'full'}
            onClick={() => onCameraViewChange('full')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-mochi-ui ${
              cameraView === 'full'
                ? 'bg-[var(--mochi-blue)] text-[color:var(--mochi-on-accent)]'
                : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
            }`}
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
            <span>{t.clothing.cameraFull}</span>
          </button>
          <button
            type="button"
            aria-pressed={cameraView === 'head'}
            onClick={() => onCameraViewChange('head')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-mochi-ui ${
              cameraView === 'head'
                ? 'bg-[var(--mochi-blue)] text-[color:var(--mochi-on-accent)]'
                : 'text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
            }`}
          >
            <User className="w-3 h-3" aria-hidden="true" />
            <span>{t.clothing.cameraHead}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPortrait}
          data-testid="open-portrait-modal"
          className="mochi-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold"
        >
          <Camera className="w-3.5 h-3.5 text-[color:var(--mochi-blue-hover,var(--mochi-blue))]" aria-hidden="true" />
          <span>{t.clothing.capturePortraitBtn}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t.clothing.portraitPose}>
        {POSES.map((pose) => {
          const active = previewPose === pose.id;
          return (
            <button
              key={pose.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPreviewPoseChange(pose.id)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-mochi-ui ${
                active
                  ? 'border-[color:var(--mochi-blue)] bg-[color-mix(in_oklab,var(--mochi-blue)_16%,var(--mochi-card))] text-[color:var(--mochi-text)]'
                  : 'border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] text-[color:var(--mochi-text-sub)] hover:text-[color:var(--mochi-text)]'
              }`}
            >
              {t.clothing[pose.labelKey]}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)]">
          {t.clothing.portraitBackdrop}
        </span>
        <div className="flex items-center gap-1.5">
          {STAGE_BACKDROPS.map((spec) => {
            const active = backdrop === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                aria-pressed={active}
                aria-label={spec.id}
                onClick={() => onBackdropChange(spec.id)}
                style={{ background: spec.swatch }}
                className={`w-5 h-5 rounded-full border transition-studio-transform duration-fast hover:scale-110 ${
                  active
                    ? 'border-[color:var(--mochi-blue)] ring-2 ring-[var(--mochi-glow-cyan)]'
                    : 'border-[color:var(--mochi-border-light)]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
