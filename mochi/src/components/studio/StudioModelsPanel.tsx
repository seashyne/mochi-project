// Searchable, drag-and-drop 3D Models browser opened from the left activity rail.
// Unifies modular 3D Map Kits, verified starter prefabs, saved local/cloud models,
// and quick .GLB/.GLTF import so creators can search and drag models directly into the 3D scene.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  CheckCircle2,
  GripVertical,
  Plus,
  Search,
  Trees,
  UploadCloud,
  X,
  Building2,
  Sparkles
} from 'lucide-react';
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
  onOpenImport?: () => void;
  onActivateStamp?: (kitId: string) => void;
}

interface UnifiedModelCard {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<ModelBrowserCategory, 'all'>;
  partCount: number;
  previewColor: string;
  verified: boolean;
  payload: StudioDropPayload;
}

const CATEGORIES: { id: ModelBrowserCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'structure', label: 'Buildings' },
  { id: 'nature', label: 'Nature' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'community', label: 'Prefabs' }
];

function kitToCard(item: MapKitItem): UnifiedModelCard {
  return {
    id: `kit:${item.id}`,
    name: item.name,
    subtitle: `${item.parts.length} ${item.parts.length === 1 ? 'part' : 'parts'} - ${item.footprint.x}x${item.footprint.z}`,
    category: item.category,
    partCount: item.parts.length,
    previewColor: item.previewColor,
    verified: true,
    payload: { kind: 'kit', kitId: item.id, label: item.name }
  };
}

function prefabToCard(entry: ToolboxEntry): UnifiedModelCard {
  const children = Array.isArray(entry.payload?.children) ? entry.payload.children.length : 0;
  const color = typeof entry.payload?.color === 'string' ? entry.payload.color : '#38bdf8';
  return {
    id: `prefab:${entry.id}`,
    name: entry.name,
    subtitle: entry.description,
    category: 'community',
    partCount: children + 1,
    previewColor: color,
    verified: entry.verified,
    payload: { kind: 'prefab', entry, label: entry.name }
  };
}

function categoryIcon(cat: UnifiedModelCard['category']): React.ReactNode {
  switch (cat) {
    case 'structure':
      return <Building2 className="w-4 h-4" />;
    case 'nature':
      return <Trees className="w-4 h-4" />;
    case 'gameplay':
      return <Sparkles className="w-4 h-4" />;
    case 'community':
    default:
      return <Box className="w-4 h-4" />;
  }
}

export const StudioModelsPanel: React.FC<StudioModelsPanelProps> = ({
  token,
  onAddObject,
  onOpenImport
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModelBrowserCategory>('all');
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
    const kitCards = MAP_KIT_CATALOG.map(kitToCard);
    const seen = new Set<string>();
    const prefabCards: UnifiedModelCard[] = [];
    for (const entry of [...localEntries, ...cloudEntries, ...COMMUNITY_STARTER_PREFABS]) {
      if (entry.kind !== 'model' || seen.has(entry.id)) continue;
      seen.add(entry.id);
      prefabCards.push(prefabToCard(entry));
    }
    return [...prefabCards, ...kitCards];
  }, [cloudEntries, localEntries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allModels.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return `${item.name} ${item.subtitle} ${item.category}`.toLowerCase().includes(q);
    });
  }, [allModels, query, category]);

  const handleQuickPlace = (card: UnifiedModelCard) => {
    const res = instantiateDroppedPayload(card.payload, { x: 0, y: 0, z: 0 }, onAddObject);
    setFeedback(`Placed ${res.label} (${res.count} ${res.count === 1 ? 'part' : 'parts'})`);
  };

  return (
    <div data-testid="studio-models-panel" className="space-y-2.5 text-studio-text">
      <div className="flex items-center gap-1.5">
        <div className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg/85">
          <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <input
            data-testid="studio-models-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search 3D models..."
            className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear model search"
              onClick={() => setQuery('')}
              className="text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {onOpenImport && (
          <button
            type="button"
            data-testid="studio-models-import-btn"
            onClick={onOpenImport}
            title="Import custom .GLB or .GLTF 3D model"
            className="px-2 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-card/80 hover:bg-studio-card text-xs font-medium text-studio-accent flex items-center gap-1 shrink-0 transition-studio-transform duration-fast ease-studio-out"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>GLB</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            data-testid={`studio-models-cat-${cat.id}`}
            onClick={() => setCategory(cat.id)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
              category === cat.id
                ? 'bg-studio-accent/18 text-studio-accent font-semibold'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-[11px] text-studio-muted">
        <span>Drag onto 3D viewport or click +</span>
        <span className="tabular-nums">{filtered.length} models</span>
      </div>

      {feedback && (
        <div className="px-2.5 py-1.5 rounded-lg bg-studio-accent/12 text-xs text-studio-accent font-medium">
          {feedback}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-8 text-center text-xs text-studio-muted">
          No models match &quot;{query}&quot;
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((card) => (
            <div
              key={card.id}
              draggable
              data-testid={`studio-model-card-${card.id}`}
              onDragStart={(event) => {
                setStudioDropPayload(event.dataTransfer, card.payload);
              }}
              onDragEnd={() => {
                clearStudioDropPayload();
              }}
              className="group p-2 rounded-xl bg-studio-card/75 hover:bg-studio-card flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-studio-transform duration-fast ease-studio-out"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-studio-text bg-studio-bg/75"
                  style={{ boxShadow: `inset 0 -3px 0 ${card.previewColor}` }}
                >
                  {categoryIcon(card.category)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold text-studio-text group-hover:text-studio-accent truncate transition-studio-transform duration-fast ease-studio-out">
                      {card.name}
                    </span>
                    {card.verified && (
                      <CheckCircle2 className="w-3 h-3 text-studio-success shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-studio-muted truncate" title={card.subtitle}>
                    {card.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <GripVertical className="w-3.5 h-3.5 text-studio-muted/50 group-hover:text-studio-muted transition-studio-transform duration-fast ease-studio-out" />
                <button
                  type="button"
                  data-testid={`studio-model-add-${card.id}`}
                  onClick={() => handleQuickPlace(card)}
                  title={`Place ${card.name} in scene`}
                  className="px-2 py-1 rounded-lg bg-studio-accent/18 hover:bg-studio-accent text-studio-accent hover:text-studio-on-accent text-xs font-semibold inline-flex items-center gap-0.5 transition-studio-transform duration-fast ease-studio-out"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
