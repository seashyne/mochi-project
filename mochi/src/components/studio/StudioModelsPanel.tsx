// Searchable, drag-and-drop 3D Models browser opened from the left activity rail.
// Unifies modular 3D Map Kits, verified starter prefabs, saved local/cloud models,
// and quick .GLB/.GLTF import so creators can search and drag models directly into the 3D scene.

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Stamp, UploadCloud } from 'lucide-react';
import { FavoriteButton, LibraryEmpty, LibraryFilters, useLibrary } from './StudioLibraryControls';
import { StudioModelPreview } from './icons/StudioModelPreview';
import { useStudioCopy } from './useStudioCopy';
import { defaultApiClient } from '@/api/client';
import { MAP_KIT_CATALOG, type MapKitItem } from '@/engine/studio/mapKitCatalog';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import type { ToolboxEntry } from './StudioPublicToolboxPanel';
import {
  COMMUNITY_STARTER_PREFABS,
  loadLocalToolboxEntries
} from './toolboxCommunityPrefabs';
import {
  clearStudioDropPayload,
  instantiateDroppedPayload,
  setStudioDropPayload,
  type StudioDropPayload
} from './studioDragDrop';

export type ModelBrowserCategory = 'all' | 'structure' | 'nature' | 'gameplay' | 'community';

export interface StudioModelsPanelProps {
  token: string | null;
  onAddObject: (type: StudioObjectType, preset?: StudioObject) => void;
  onPlace?: (payload: StudioDropPayload) => void;
  stampId?: string;
  onOpenImport?: () => void;
  onActivateStamp?: (kitId: string) => void;
}

interface UnifiedModelCard {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<ModelBrowserCategory, 'all'>;
  partCount: number;
  verified: boolean;
  payload: StudioDropPayload;
}

function kitToCard(item: MapKitItem): UnifiedModelCard {
  return {
    id: `kit:${item.id}`,
    name: item.name,
    subtitle: `${item.parts.length} ${item.parts.length === 1 ? 'part' : 'parts'} - ${item.footprint.x}x${item.footprint.z}`,
    category: item.category,
    partCount: item.parts.length,
    verified: true,
    payload: { kind: 'kit', kitId: item.id, label: item.name }
  };
}

function prefabToCard(entry: ToolboxEntry): UnifiedModelCard {
  const children = Array.isArray(entry.payload?.children) ? entry.payload.children.length : 0;
  return {
    id: `prefab:${entry.id}`,
    name: entry.name,
    subtitle: entry.description,
    category: 'community',
    partCount: children + 1,
    verified: entry.verified,
    payload: { kind: 'prefab', entry, label: entry.name }
  };
}

export const StudioModelsPanel: React.FC<StudioModelsPanelProps> = ({
  token,
  onAddObject,
  onOpenImport, onPlace, onActivateStamp, stampId
}) => {
  const library = useLibrary('models');
  const t = useStudioCopy();
  const [cloudEntries, setCloudEntries] = useState<ToolboxEntry[]>([]);
  const [localEntries] = useState<ToolboxEntry[]>(() => loadLocalToolboxEntries());
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadModels = async () => {
      try {
        const res = await defaultApiClient.get<{ success: boolean; items: ToolboxEntry[] }>(
          '/api/v1/toolbox?kind=model'
        );
        if (active && Array.isArray(res?.items)) setCloudEntries(res.items);
      } catch {
        /* offline fallback: local + built-in starter models stay available */
      }
    };
    void loadModels();
    return () => {
      active = false;
    };
  }, [token]);

  const allModels = useMemo<UnifiedModelCard[]>(() => {
    const featured = ['timber_house', 'pine_tree', 'guard_tower', 'bridge_wood', 'jump_pad_pro', 'oak_tree'];
    const rank = (id: string) => featured.includes(id) ? featured.indexOf(id) : featured.length;
    const kitCards = [...MAP_KIT_CATALOG].sort((a, b) => rank(a.id) - rank(b.id)).map(kitToCard);
    const seen = new Set<string>();
    const prefabCards: UnifiedModelCard[] = [];
    for (const entry of [...localEntries, ...cloudEntries, ...COMMUNITY_STARTER_PREFABS]) {
      if (entry.kind !== 'model' || seen.has(entry.id)) continue;
      seen.add(entry.id);
      prefabCards.push(prefabToCard(entry));
    }
    return [...kitCards, ...prefabCards];
  }, [cloudEntries, localEntries]);

  const groups = {
    all: t.libraryAll, structure: t.libraryBuildings, nature: t.libraryNature,
    gameplay: t.libraryGameplay, community: t.libraryPrefabs
  };
  const filtered = allModels.filter(card => library.matches(card.id, card.category,
    `${groups[card.category]} ${card.name} ${card.subtitle}`));

  const handleQuickPlace = (card: UnifiedModelCard) => {
    if (onPlace) onPlace(card.payload);
    else instantiateDroppedPayload(card.payload, { x: 0, y: 0, z: 0 }, onAddObject);
    setFeedback(t.libraryAdded.replace('{name}', card.name));
  };

  return (
    <div data-testid="studio-models-panel" className="studio-library">
      <div className="studio-library-header">
        <LibraryFilters library={library} groups={groups} count={filtered.length}>
          {onOpenImport && (
            <button type="button" data-testid="studio-models-import-btn" onClick={onOpenImport}
              title={t.importModel} className="studio-library-action px-2">
              <UploadCloud size={14} /> GLB
            </button>
          )}
        </LibraryFilters>
        <p role="status" className="text-studio-muted">
          {stampId ? t.libraryStampHelp : feedback || t.libraryModelHelp}
        </p>
      </div>
      {!filtered.length && <LibraryEmpty reset={library.reset} />}
      <div className="studio-library-results" data-list={library.list}>
        {filtered.map(card => {
          const kitId = card.payload.kind === 'kit' ? card.payload.kitId : null;
          const active = stampId === kitId;
          const addLabel = t.libraryAdd + ' ' + card.name;
          return (
            <div key={card.id} data-testid={`studio-model-card-${card.id}`}
              className="studio-library-item" data-active={active} draggable
              onDragStart={e => setStudioDropPayload(e.dataTransfer, card.payload)}
              onDragEnd={clearStudioDropPayload} title={card.name + ' · ' + card.subtitle}>
              <div className="studio-model-thumb">
                <StudioModelPreview payload={card.payload} />
              </div>
              <FavoriteButton library={library} id={card.id} name={card.name} />
              <div className="studio-library-name">
                <strong>{card.name}</strong>
                {library.list && <span className="text-studio-muted">{card.subtitle}</span>}
              </div>
              <div className="studio-model-actions">
                <span className="flex items-center gap-1 me-auto tabular-nums text-studio-muted">
                  {card.verified && <CheckCircle2 className="text-studio-success" size={12} />}
                  {card.partCount}
                </span>
                {kitId && onActivateStamp && (
                  <button type="button" className="studio-library-action" aria-pressed={active}
                    data-testid={`studio-model-stamp-${kitId}`} onClick={() => onActivateStamp(kitId)}
                    title={t.libraryStamp} aria-label={t.libraryStamp + ' ' + card.name}>
                    <Stamp size={15} />
                  </button>
                )}
                <button type="button" data-testid={`studio-model-add-${card.id}`}
                  className="studio-library-action studio-model-add" title={addLabel} aria-label={addLabel}
                  onClick={() => handleQuickPlace(card)}>
                  <Plus size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
