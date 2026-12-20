// Outfit Studio (/avatar/outfits): creators paint a shirt or pants on the Mochi
// clothing template, try it on a live 3D avatar and publish it as a wearable
// that is versioned, access-controlled and equippable like every other item.

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Shirt } from 'lucide-react';
import { PageHeader } from '../components/pages/PageHeader';
import { OutfitDraftPanel, STARTER_KEY } from '../components/avatar/OutfitDraftPanel';
import { AvatarPreviewCanvas } from '../components/avatar/AvatarPreviewCanvas';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useAvatarStore } from '../store/useAvatarStore';
import { publishClothing } from '../api/clothing';
import { publishBodyPart } from '../api/bodyParts';
import type { BodyPartId } from '../api/types';
import type { ClothingTranslations } from '../i18n/clothingTypes';
import {
  canvasToPngBlob,
  downloadBlankTemplate,
  loadClothingFile,
  toTemplateCanvas
} from '../engine/avatar/clothingGuide';
import type { ClothingSource } from '../engine/avatar/clothingRenderer';
import { CLOTHING_SLOTS, type ClothingSlot } from '../engine/avatar/clothingTemplate';
import type { StudioSlot } from '../engine/avatar/clothingStarters';
import type { AccessoryField } from '../lib/avatarEquip';
import { BODY_PART_NAMES } from '../engine/avatar/rigContract';
import { describeOutfitError } from './outfitStudioErrors';
import {
  DEFAULT_STARTER_PALETTE,
  paintClothingStarter,
  type ClothingStarterId,
  type StarterPalette
} from '../engine/avatar/clothingStarters';

const PART_LABEL: Record<BodyPartId, keyof ClothingTranslations> = {
  head: 'partHead', torso: 'partTorso', leftArm: 'partLeftArm',
  rightArm: 'partRightArm', leftLeg: 'partLeftLeg', rightLeg: 'partRightLeg'
};

const SLOT_FIELD: Record<StudioSlot, AccessoryField> = { shirt: 'shirtId', pants: 'pantsId', skin: 'skinId', headDecal: 'headDecalId' };
const SLOT_LABEL: Record<StudioSlot, 'garmentShirt' | 'garmentPants' | 'skinSlot' | 'headDecalSlot'> = {
  shirt: 'garmentShirt', pants: 'garmentPants', skin: 'skinSlot', headDecal: 'headDecalSlot'
};

export interface OutfitStudioPageProps {
  onBack: () => void;
}

export const OutfitStudioPage: React.FC<OutfitStudioPageProps> = ({ onBack }) => {
  const { t } = useI18n();
  const copy = t.clothing;
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const bodyColors = useAvatarStore((state) => state.avatar);
  const save = useAvatarStore((state) => state.save);
  const reloadCatalog = useAvatarStore((state) => state.load);

  const [slot, setSlot] = useState<StudioSlot>('shirt');
  const [artwork, setArtwork] = useState<HTMLCanvasElement | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState<{ assetId: string; slot: StudioSlot; held?: boolean } | null>(null);
  const [wearing, setWearing] = useState(false);
  const [partSlot, setPartSlot] = useState<BodyPartId>('head');
  const [partName, setPartName] = useState('');
  const [partFile, setPartFile] = useState<File | null>(null);
  const [partBusy, setPartBusy] = useState(false);
  const [partNote, setPartNote] = useState('');
  const [palette, setPalette] = useState<StarterPalette>(DEFAULT_STARTER_PALETTE);

  const previewClothing = useMemo(() => {
    const preview: Partial<Record<ClothingSlot, ClothingSource | null>> & { skin?: ClothingSource | null; headDecal?: ClothingSource | null } = {};
    if (artwork) preview[slot] = artwork;
    return preview;
  }, [artwork, slot]);

  const describeError = (err: unknown): string => describeOutfitError(err, copy);

  const handleStarter = (starter: ClothingStarterId) => {
    setError(null);
    setArtwork(paintClothingStarter(slot, starter, palette));
    if (!name.trim()) setName(`${copy[STARTER_KEY[starter]]} ${slot}`);
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const image = await loadClothingFile(file);
      setArtwork(toTemplateCanvas(image));
      if (!name.trim()) setName(file.name.replace(/\.png$/i, '').slice(0, 64));
    } catch (err) {
      setArtwork(null);
      setError(describeError(err));
    }
  };

  const handlePublish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!artwork || !name.trim() || !token) return;
    setBusy(true);
    setError(null);
    setWearing(false);
    try {
      const png = await canvasToPngBlob(artwork);
      const result = await publishClothing({ slot, name: name.trim(), price: Number(price) || 0, png, token });
      setPublished({ assetId: result.assetId, slot, held: result.scan?.verdict === 'flagged' });
      void reloadCatalog();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePublishPart = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!partFile || !partName.trim() || !token) return;
    setPartBusy(true);
    setPartNote('');
    try {
      const result = await publishBodyPart({ part: partSlot, name: partName.trim(), price: 0, glb: partFile, token });
      setPartNote(`${copy.published}: ${result.assetId}`);
      void reloadCatalog();
    } catch (err) {
      setPartNote(describeError(err));
    } finally {
      setPartBusy(false);
    }
  };

  const handleWear = async () => {
    if (!published) return;
    if (await save({ [SLOT_FIELD[published.slot]]: published.assetId })) setWearing(true);
  };

  const switchSlot = (next: StudioSlot) => {
    setSlot(next);
    setPublished(null);
    setWearing(false);
  };

  return (
    <div data-testid="outfit-studio-page" className="mochi-page">
      <PageHeader eyebrow="OUTFIT STUDIO" icon={Shirt} title={copy.title} subtitle={copy.subtitle} />

      <button
        type="button"
        onClick={onBack}
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-tone-accent hover:underline"
      >
        {copy.backToAvatar}
      </button>

      <section className="mochi-panel rounded-2xl border border-[color:var(--mochi-border)] p-5 grid gap-6 lg:grid-cols-2">
        <OutfitDraftPanel
          slot={slot}
          artwork={artwork}
          error={error}
          copy={copy}
          onFile={(file) => void handleFile(file)}
          onDownloadTemplate={downloadBlankTemplate}
          palette={palette}
          onPaletteChange={setPalette}
          onStarter={handleStarter}
        />

        <form onSubmit={(event) => void handlePublish(event)} className="flex flex-col gap-3">
          <div className="relative h-[320px] rounded-2xl border border-[color:var(--mochi-border)] overflow-hidden bg-[var(--mochi-surface)]">
            <AvatarPreviewCanvas
              colors={bodyColors ?? {}}
              accessories={{}}
              previewClothing={previewClothing}
              className="w-full h-full"
            />
            <span className="absolute top-2 start-2 text-[11px] font-bold uppercase tracking-wide text-tone-text-sub bg-[var(--mochi-card)]/80 px-2 py-0.5 rounded-lg">
              {copy.tryOnTitle}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2" role="tablist">
            {([...CLOTHING_SLOTS, 'skin', 'headDecal'] as StudioSlot[]).map((entry) => (
              <button
                key={entry}
                type="button"
                role="tab"
                aria-selected={slot === entry}
                onClick={() => switchSlot(entry)}
                className={`mochi-input py-2 text-xs font-bold ${slot === entry ? 'text-tone-accent' : 'text-tone-text-sub'}`}
              >
                {copy[SLOT_LABEL[entry]]}
              </button>
            ))}
          </div>
          <p className="text-xs text-tone-text-sub">
            {slot === 'skin' ? copy.coversSkin : slot === 'headDecal' ? copy.coversHeadDecal : slot === 'shirt' ? copy.coversShirt : copy.coversPants}
          </p>

          <label className="flex flex-col gap-1 text-xs font-bold text-[color:var(--mochi-text)]">
            {copy.nameLabel}
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={64}
              placeholder={copy.namePlaceholder}
              className="mochi-input font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[color:var(--mochi-text)]">
            {copy.priceLabel}
            <input
              type="number"
              min={0}
              max={1000000}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              className="mochi-input font-normal"
            />
          </label>
          <p className="text-xs text-tone-text-sub">{copy.priceHint}</p>

          {!user && <p className="text-xs text-rose-400">{copy.signIn}</p>}

          <button
            type="submit"
            disabled={!artwork || !name.trim() || busy || !token}
            className="mochi-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy ? copy.publishing : copy.publish}
          </button>

          {published && (
            <div className="rounded-xl border border-[color:var(--mochi-border)] bg-[var(--mochi-surface)] p-3 flex flex-col gap-2" data-testid="outfit-published">
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> {copy.published}
              </p>
              {published.held && (
                <p className="text-xs text-amber-500 dark:text-amber-300" data-testid="outfit-held">{copy.scanHeld}</p>
              )}
              <button
                type="button"
                onClick={() => void handleWear()}
                disabled={wearing}
                className="mochi-btn-secondary self-start px-3 py-1.5 rounded-xl text-xs font-bold disabled:opacity-60"
              >
                {wearing ? copy.wearing : copy.wearNow}
              </button>
            </div>
          )}
        </form>
      </section>

      <section className="mochi-panel rounded-2xl border border-[color:var(--mochi-border)] p-5 mt-4" data-testid="body-part-upload">
        <h3 className="text-sm font-bold text-[color:var(--mochi-text)] mb-3">{copy.bodyParts}</h3>
        <form onSubmit={(event) => void handlePublishPart(event)} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-bold text-[color:var(--mochi-text)]">
            {copy.bodyParts}
            <select value={partSlot} onChange={(event) => setPartSlot(event.target.value as BodyPartId)} className="mochi-input text-xs">
              {BODY_PART_NAMES.map((part) => <option key={part} value={part}>{copy[PART_LABEL[part]]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[color:var(--mochi-text)]">
            {copy.nameLabel}
            <input value={partName} onChange={(event) => setPartName(event.target.value)} maxLength={64} className="mochi-input text-xs" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[color:var(--mochi-text)]">
            {copy.chooseGlb}
            <input type="file" accept=".glb,model/gltf-binary" onChange={(event) => setPartFile(event.target.files?.[0] ?? null)} className="text-xs text-tone-text-sub" />
          </label>
          <button type="submit" disabled={!partFile || !partName.trim() || !token || partBusy} className="mochi-btn-primary px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50">
            {partBusy ? copy.publishing : copy.publish}
          </button>
        </form>
        <p className="text-xs text-tone-text-sub mt-2">{copy.glbHint}</p>
        {partNote && <p className="text-xs text-emerald-400 mt-1">{partNote}</p>}
      </section>
    </div>
  );
};

export default OutfitStudioPage;
