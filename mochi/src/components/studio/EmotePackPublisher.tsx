// Creator-facing pack publisher: groups the creator's own emote assets behind
// one shop item, so one purchase unlocks every emote in the pack.

import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { emotePacksApi, type PublishableEmote } from '../../api/emotePacks';

const MAX_PACK_EMOTES = 8;

export interface EmotePackPublisherProps {
  onPublished?: (packId: string) => void;
}

export const EmotePackPublisher: React.FC<EmotePackPublisherProps> = ({ onPublished }) => {
  const { t } = useI18n();
  const token = useAuthStore((state) => state.token);
  const [emotes, setEmotes] = useState<PublishableEmote[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!token) {
      setEmotes([]);
      return;
    }
    let active = true;
    void emotePacksApi.myEmotes()
      .then((list) => { if (active) setEmotes(list); })
      .catch(() => { if (active) setEmotes([]); });
    return () => { active = false; };
  }, [token]);

  const toggle = (id: string) => {
    setSelected((prev) => prev.includes(id)
      ? prev.filter((entry) => entry !== id)
      : prev.length < MAX_PACK_EMOTES ? [...prev, id] : prev);
  };

  const publish = async () => {
    if (!name.trim() || selected.length === 0) return;
    setBusy(true);
    setNote('');
    try {
      const pack = await emotePacksApi.publish({
        name: name.trim(),
        description: description.trim(),
        emoteIds: selected,
        price: Math.max(0, Math.floor(price))
      });
      setNote(t.animation.packPublished);
      setName('');
      setDescription('');
      setSelected([]);
      setPrice(0);
      onPublished?.(pack.id);
    } catch {
      setNote(t.animation.packFailed);
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return <p className="text-[10px] text-studio-muted" data-testid="pack-signin">{t.animation.packSignIn}</p>;
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-studio-border bg-studio-panel p-2" data-testid="emote-pack-publisher">
      <h3 className="text-xs font-semibold text-studio-text">{t.animation.packTitle}</h3>
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <input
          className="min-w-0 bg-studio-card border border-studio-border rounded-lg px-2 py-1.5 text-xs text-studio-text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t.animation.packName}
          aria-label={t.animation.packName}
          data-testid="pack-name"
        />
        <input
          type="number"
          min={0}
          className="bg-studio-card border border-studio-border rounded-lg px-2 py-1.5 text-xs text-studio-text"
          value={price}
          onChange={(event) => setPrice(Number(event.target.value) || 0)}
          aria-label={t.animation.packPrice}
          data-testid="pack-price"
        />
      </div>
      <input
        className="min-w-0 bg-studio-card border border-studio-border rounded-lg px-2 py-1.5 text-xs text-studio-text"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t.animation.packDescription}
        aria-label={t.animation.packDescription}
        data-testid="pack-description"
      />
      <fieldset className="flex flex-col gap-1" data-testid="pack-emotes">
        <legend className="text-[10px] text-studio-muted">{t.animation.packEmotes}</legend>
        {emotes.length === 0 ? (
          <p className="text-[10px] text-studio-muted" data-testid="pack-empty">{t.animation.packEmpty}</p>
        ) : emotes.map((emote) => (
          <label key={emote.id} className="flex items-center gap-1.5 text-[11px] text-studio-text">
            <input
              type="checkbox"
              checked={selected.includes(emote.id)}
              onChange={() => toggle(emote.id)}
              data-testid={`pack-emote-${emote.id}`}
            />
            {emote.name}
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void publish()}
          disabled={busy || !name.trim() || selected.length === 0}
          className="px-2 py-1.5 rounded-lg bg-studio-accent/15 border border-studio-accent/50 text-studio-accent text-xs disabled:opacity-50"
          data-testid="pack-publish"
        >
          {t.animation.packPublish}
        </button>
        {note && <span className="text-[10px] text-studio-muted" data-testid="pack-note">{note}</span>}
      </div>
    </section>
  );
};
