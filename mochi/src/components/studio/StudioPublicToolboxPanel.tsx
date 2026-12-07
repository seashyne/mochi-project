// M32 Public Creator Toolbox Marketplace panel inside Studio left Toolbox dock.
// Supports sharing single objects or hierarchical multi-part models to both the
// cloud marketplace and local offline persistence, plus curated verified prefabs.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Search, Upload } from 'lucide-react';
import { defaultApiClient } from '../../api/client';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';
import {
  COMMUNITY_STARTER_PREFABS,
  buildToolboxPayload,
  instantiateToolboxEntry,
  loadLocalToolboxEntries,
  saveLocalToolboxEntry
} from './toolboxCommunityPrefabs';
import { clearStudioDropPayload, setStudioDropPayload } from './studioDragDrop';

export interface ToolboxEntry {
  id: string;
  creatorName: string;
  kind: 'model' | 'script' | 'material' | 'ui';
  name: string;
  description: string;
  payload: Record<string, unknown>;
  usesCount: number;
  verified: boolean;
}

export interface StudioPublicToolboxPanelProps {
  token: string | null;
  selectedObject?: StudioObject | null;
  objects?: StudioObject[];
  onInsertObject: (type: StudioObjectType, preset?: StudioObject) => void;
  onInsertScript?: (luaSnippet: string, name?: string) => void;
}

export const StudioPublicToolboxPanel: React.FC<StudioPublicToolboxPanelProps> = ({
  token,
  selectedObject,
  objects = [],
  onInsertObject,
  onInsertScript
}) => {
  const [cloudItems, setCloudItems] = useState<ToolboxEntry[]>([]);
  const [localItems, setLocalItems] = useState<ToolboxEntry[]>(() => loadLocalToolboxEntries());
  const [kindFilter, setKindFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (kindFilter !== 'all') qs.set('kind', kindFilter);
      if (query.trim()) qs.set('q', query.trim());
      const res = await defaultApiClient.get<{ success: boolean; items: ToolboxEntry[] }>(
        `/api/v1/toolbox?${qs.toString()}`
      );
      if (Array.isArray(res?.items)) setCloudItems(res.items);
    } catch {
      /* offline or local dev: localItems + COMMUNITY_STARTER_PREFABS remain active */
    }
  }, [kindFilter, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const merged: ToolboxEntry[] = [];
    for (const entry of [...localItems, ...cloudItems, ...COMMUNITY_STARTER_PREFABS]) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      if (kindFilter !== 'all' && entry.kind !== kindFilter) continue;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${entry.name} ${entry.description} ${entry.creatorName}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      merged.push(entry);
    }
    return merged;
  }, [cloudItems, localItems, kindFilter, query]);

  const handleInsert = (entry: ToolboxEntry) => {
    void defaultApiClient.post(`/api/v1/toolbox/${encodeURIComponent(entry.id)}/use`).catch(() => {});
    if (entry.kind === 'script' && entry.payload?.luaScript && onInsertScript) {
      onInsertScript(String(entry.payload.luaScript), entry.name);
      setStatusMsg(`Inserted script: ${entry.name}`);
      return;
    }
    const count = instantiateToolboxEntry(entry, onInsertObject);
    setStatusMsg(count > 1 ? `Inserted ${entry.name} (${count} parts)` : `Inserted ${entry.name}`);
  };

  const handlePublishSelected = async () => {
    if (!selectedObject) return;
    setStatusMsg(null);
    const payload = buildToolboxPayload(selectedObject, objects);
    const childCount = Array.isArray(payload.children) ? payload.children.length : 0;
    const kind: ToolboxEntry['kind'] =
      selectedObject.type === 'module_script' ? 'script' : 'model';
    const description =
      childCount > 0
        ? `Community ${selectedObject.type} prefab (${childCount + 1} parts)`
        : `Community ${selectedObject.type} asset`;

    const localEntry: ToolboxEntry = {
      id: `local_tb_${Date.now().toString(36)}`,
      creatorName: 'You',
      kind,
      name: selectedObject.name,
      description,
      payload,
      usesCount: 1,
      verified: true
    };

    if (token) {
      try {
        const res = await defaultApiClient.post<{ success: boolean; item: ToolboxEntry }>(
          '/api/v1/toolbox',
          { kind, name: selectedObject.name, description, payload },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res?.item) {
          saveLocalToolboxEntry(res.item);
          setLocalItems(loadLocalToolboxEntries());
          setCloudItems((prev) => [res.item, ...prev]);
          setStatusMsg(`Published ${selectedObject.name} to Community Toolbox`);
          return;
        }
      } catch {
        /* fall back to local toolbox persistence */
      }
    }

    saveLocalToolboxEntry(localEntry);
    setLocalItems(loadLocalToolboxEntries());
    setStatusMsg(`Published ${selectedObject.name} to Toolbox`);
  };

  return (
    <div className="space-y-2 text-studio-text">
      <div className="flex items-center gap-1">
        <div className="relative flex-1">
          <Search className="w-3 h-3 text-studio-muted absolute start-2 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Toolbox..."
            className="w-full ps-6 pe-2 py-1 rounded bg-studio-bg border border-studio-border text-[11px]"
          />
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="px-1.5 py-1 rounded bg-studio-bg border border-studio-border text-[10px]"
        >
          <option value="all">All</option>
          <option value="model">Models</option>
          <option value="ui">UI</option>
          <option value="script">Scripts</option>
        </select>
      </div>

      {selectedObject && (
        <button
          type="button"
          onClick={() => void handlePublishSelected()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1 rounded bg-studio-accent/20 border border-studio-accent/40 text-[10px] font-bold text-studio-text hover:bg-studio-accent/30"
        >
          <Upload className="w-3 h-3" /> Share &quot;{selectedObject.name}&quot; to Toolbox
        </button>
      )}

      {statusMsg && <p className="text-[10px] text-studio-accent font-medium">{statusMsg}</p>}

      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.id}
            draggable={item.kind !== 'script'}
            onDragStart={(event) => {
              if (item.kind === 'script') return;
              setStudioDropPayload(event.dataTransfer, { kind: 'prefab', entry: item, label: item.name });
            }}
            onDragEnd={() => clearStudioDropPayload()}
            className={`p-2 rounded bg-studio-card border border-studio-border flex items-center justify-between gap-2 ${
              item.kind !== 'script' ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-bold truncate">{item.name}</span>
                {item.verified && <CheckCircle2 className="w-3 h-3 text-studio-success shrink-0" />}
              </div>
              <p className="text-[9px] text-studio-muted truncate" title={item.description}>
                by {item.creatorName} · {item.kind} · {item.usesCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleInsert(item)}
              className="px-2 py-1 rounded bg-studio-accent text-studio-bg text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
