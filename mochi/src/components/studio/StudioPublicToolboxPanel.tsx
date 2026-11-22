// M32 Public Creator Toolbox Marketplace panel inside Studio left Toolbox dock.

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Search, Upload } from 'lucide-react';
import { defaultApiClient } from '../../api/client';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';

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
  selectedObject?: StudioObject;
  onInsertObject: (type: StudioObjectType, preset?: StudioObject) => void;
  onInsertScript?: (luaSnippet: string) => void;
}

export const StudioPublicToolboxPanel: React.FC<StudioPublicToolboxPanelProps> = ({
  token,
  selectedObject,
  onInsertObject,
  onInsertScript
}) => {
  const [items, setItems] = useState<ToolboxEntry[]>([]);
  const [kindFilter, setKindFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (kindFilter !== 'all') qs.set('kind', kindFilter);
      if (query.trim()) qs.set('q', query.trim());
      const res = await defaultApiClient.get<{ success: boolean; items: ToolboxEntry[] }>(`/api/v1/toolbox?${qs.toString()}`);
      if (Array.isArray(res?.items)) setItems(res.items);
    } catch { /* fallback empty */ }
  }, [kindFilter, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInsert = (entry: ToolboxEntry) => {
    void defaultApiClient.post(`/api/v1/toolbox/${encodeURIComponent(entry.id)}/use`).catch(() => {});
    if (entry.payload?.luaScript && onInsertScript) {
      onInsertScript(String(entry.payload.luaScript));
      setStatusMsg(`Inserted script: ${entry.name}`);
      return;
    }
    const objType = (String(entry.payload?.type || 'block') as StudioObjectType);
    const sc = (entry.payload?.scale ?? entry.payload?.size) as { x?: number; y?: number; z?: number } | undefined;
    const preset: StudioObject = {
      id: `tb_${Date.now().toString(36)}`,
      type: objType,
      name: String(entry.payload?.name || entry.name),
      position: { x: 0, y: 2, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: sc?.x ?? 2, y: sc?.y ?? 2, z: sc?.z ?? 2 },
      color: String(entry.payload?.color || '#00a2ff'),
      anchored: true
    };
    onInsertObject(objType, preset);
    setStatusMsg(`Inserted ${entry.name}`);
  };

  const handlePublishSelected = async () => {
    if (!token || !selectedObject) return;
    setStatusMsg(null);
    try {
      const res = await defaultApiClient.post<{ success: boolean; item: ToolboxEntry }>(
        '/api/v1/toolbox',
        {
          kind: selectedObject.luaScript ? 'script' : 'model',
          name: selectedObject.name,
          description: `Community ${selectedObject.type} asset`,
          payload: { type: selectedObject.type, name: selectedObject.name, scale: selectedObject.scale, color: selectedObject.color, luaScript: selectedObject.luaScript }
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res?.item) {
        setItems((prev) => [res.item, ...prev]);
        setStatusMsg(`Published ${selectedObject.name}`);
      }
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Publish failed');
    }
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
        <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className="px-1.5 py-1 rounded bg-studio-bg border border-studio-border text-[10px]">
          <option value="all">All</option>
          <option value="model">Models</option>
          <option value="ui">UI</option>
          <option value="script">Scripts</option>
        </select>
      </div>

      {token && selectedObject && (
        <button
          type="button"
          onClick={() => void handlePublishSelected()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1 rounded bg-studio-accent/20 border border-studio-accent/40 text-[10px] font-bold text-studio-text hover:bg-studio-accent/30"
        >
          <Upload className="w-3 h-3" /> Share "{selectedObject.name}" to Toolbox
        </button>
      )}

      {statusMsg && <p className="text-[10px] text-studio-accent font-medium">{statusMsg}</p>}

      <div className="space-y-1.5">
        {items.map((item) => (
          <div key={item.id} className="p-2 rounded bg-studio-card border border-studio-border flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-bold truncate">{item.name}</span>
                {item.verified && <CheckCircle2 className="w-3 h-3 text-studio-success shrink-0" />}
              </div>
              <p className="text-[9px] text-studio-muted truncate">by {item.creatorName} · {item.kind} · {item.usesCount}</p>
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
