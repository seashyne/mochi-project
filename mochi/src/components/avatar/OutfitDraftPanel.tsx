// 2D artwork panel of the Outfit Studio: numbered template guide over the
// creator's draft, drag-and-drop or file pick, blank template download.

import React, { useEffect, useRef } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import { drawClothingDraft } from '../../engine/avatar/clothingGuide';
import { CLOTHING_TEMPLATE_SIZE, buildClothingLayout, type RegionSide } from '../../engine/avatar/clothingTemplate';
import { buildSkinLayout, drawSkinDraft } from '../../engine/avatar/skinTemplate';
import { buildHeadDecalLayout, drawHeadDecalDraft } from '../../engine/avatar/headDecalTemplate';
import type { StudioSlot } from '../../engine/avatar/clothingStarters';
import type { HumanoidPart } from '../../engine/avatar/avatarBuilder';
import type { ClothingTranslations } from '../../i18n/clothingTypes';
import { CLOTHING_STARTERS, type ClothingStarterId, type StarterPalette } from '../../engine/avatar/clothingStarters';

export const STARTER_KEY: Record<ClothingStarterId, keyof ClothingTranslations> = {
  solid: 'starterSolid',
  stripes: 'starterStripes',
  checker: 'starterChecker',
  gradient: 'starterGradient',
  colorBlock: 'starterColorBlock'
};

const PART_KEY: Record<HumanoidPart, keyof ClothingTranslations> = {
  head: 'partTorso',
  torso: 'partTorso',
  leftArm: 'partLeftArm',
  rightArm: 'partRightArm',
  leftLeg: 'partLeftLeg',
  rightLeg: 'partRightLeg'
};

const SIDE_KEY: Record<RegionSide, keyof ClothingTranslations> = {
  front: 'sideFront',
  back: 'sideBack',
  left: 'sideLeft',
  right: 'sideRight',
  top: 'sideTop',
  bottom: 'sideBottom',
  inner: 'sideInner',
  outer: 'sideOuter'
};

export interface OutfitDraftPanelProps {
  slot: StudioSlot;
  artwork: HTMLCanvasElement | null;
  error: string | null;
  copy: ClothingTranslations;
  onFile: (file: File) => void;
  onDownloadTemplate: () => void;
  palette?: StarterPalette;
  onPaletteChange?: (palette: StarterPalette) => void;
  onStarter?: (starter: ClothingStarterId) => void;
}

const CHECKER: React.CSSProperties = {
  backgroundImage:
    'conic-gradient(rgba(128, 128, 128, 0.28) 25%, transparent 0 50%, rgba(128, 128, 128, 0.28) 0 75%, transparent 0)',
  backgroundSize: '24px 24px'
};

export const OutfitDraftPanel: React.FC<OutfitDraftPanelProps> = ({
  slot, artwork, error, copy, onFile, onDownloadTemplate, palette, onPaletteChange, onStarter
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      if (slot === 'skin') drawSkinDraft(ctx, artwork, CLOTHING_TEMPLATE_SIZE);
      else if (slot === 'headDecal') drawHeadDecalDraft(ctx, artwork, CLOTHING_TEMPLATE_SIZE);
      else drawClothingDraft(ctx, slot, artwork, CLOTHING_TEMPLATE_SIZE);
    }
  }, [slot, artwork]);

  const acceptDropped = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  const regions = slot === 'skin' ? buildSkinLayout()
    : slot === 'headDecal' ? buildHeadDecalLayout()
      : buildClothingLayout(slot);

  return (
    <div className="flex flex-col gap-3" data-testid="outfit-draft-panel">
      <div
        className="relative aspect-square w-full rounded-2xl border border-[color:var(--mochi-border)] overflow-hidden cursor-pointer"
        style={CHECKER}
        onClick={() => fileRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); acceptDropped(event.dataTransfer.files); }}
      >
        <canvas ref={canvasRef} width={CLOTHING_TEMPLATE_SIZE} height={CLOTHING_TEMPLATE_SIZE} className="block w-full h-full" />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,.png"
          className="hidden"
          data-testid="outfit-file-input"
          onChange={(event) => { acceptDropped(event.target.files); event.target.value = ''; }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onDownloadTemplate} className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold">
          <Download className="w-3.5 h-3.5" /> {copy.downloadTemplate}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="mochi-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold">
          <ImagePlus className="w-3.5 h-3.5" /> {artwork ? copy.replaceFile : copy.chooseFile}
        </button>
      </div>
      <p className="text-xs text-tone-text-sub">
        {`${CLOTHING_TEMPLATE_SIZE} x ${CLOTHING_TEMPLATE_SIZE} PNG. ${copy.templateHint}`}
      </p>
      <p className="text-xs text-tone-text-sub">{copy.dropHint}</p>
      {error && <p className="text-xs text-rose-400" role="alert">{error}</p>}

      {onStarter && palette && (
        <div className="rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3 space-y-2" data-testid="outfit-starters">
          <p className="text-xs font-bold text-[color:var(--mochi-text)]">{copy.startersTitle}</p>
          <p className="text-xs text-tone-text-sub">{copy.startersHint}</p>
          <div className="flex flex-wrap gap-1.5">
            {CLOTHING_STARTERS.map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => onStarter(starter)}
                data-testid={`outfit-starter-${starter}`}
                className="mochi-btn-secondary px-2.5 py-1 rounded-lg text-xs font-semibold"
              >
                {copy[STARTER_KEY[starter]]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-tone-text-sub">
              {copy.baseColor}
              <input
                type="color"
                value={palette.base}
                aria-label={copy.baseColor}
                onChange={(event) => onPaletteChange?.({ ...palette, base: event.target.value })}
                className="w-7 h-7 rounded border border-[color:var(--mochi-border)] bg-transparent"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-tone-text-sub">
              {copy.accentColor}
              <input
                type="color"
                value={palette.accent}
                aria-label={copy.accentColor}
                onChange={(event) => onPaletteChange?.({ ...palette, accent: event.target.value })}
                className="w-7 h-7 rounded border border-[color:var(--mochi-border)] bg-transparent"
              />
            </label>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3">
        <p className="text-xs font-bold text-[color:var(--mochi-text)] mb-2">{copy.legendTitle}</p>
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1" data-testid="outfit-legend">
          {regions.map((region, index) => (
            <li key={`${region.part}-${region.face}`} className="flex items-center gap-1.5 text-xs text-tone-text-sub">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--mochi-surface)] text-[10px] font-bold text-[color:var(--mochi-text)] shrink-0">
                {index + 1}
              </span>
              {copy[PART_KEY[region.part]]} {copy[SIDE_KEY[region.side]]}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default OutfitDraftPanel;
