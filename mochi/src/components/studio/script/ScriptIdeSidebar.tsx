// Collapsible Script IDE left sidebar: groups World, Server, Local, Module, and Part child scripts.

import React, { useMemo, useState } from 'react';
import { Code2, FileCode2, Plus, Search, X } from 'lucide-react';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import { SCRIPT_CLASS_TYPES, scriptBadgeForType } from '@/engine/studio/scriptTargetHelpers';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';

export interface ScriptIdeSidebarProps {
  objects: StudioObject[];
  scriptableObjects: StudioObject[];
  activeTargetId: string | null;
  onSelectTarget: (id: string | null) => void;
  onCreateScript?: (
    type: Extract<StudioObjectType, 'script' | 'local_script' | 'module_script'>,
    serviceId: StudioServiceId
  ) => void;
}

interface ScriptGroup {
  id: string;
  label: string;
  items: StudioObject[];
}

function iconColorFor(type: StudioObjectType): string {
  if (type === 'script') return 'text-studio-success';
  if (type === 'local_script') return 'text-studio-info';
  if (type === 'module_script') return 'text-studio-violet';
  return 'text-studio-warning';
}

export const ScriptIdeSidebar: React.FC<ScriptIdeSidebarProps> = ({
  objects,
  scriptableObjects,
  activeTargetId,
  onSelectTarget,
  onCreateScript
}) => {
  const [query, setQuery] = useState('');
  const byId = useMemo(() => new Map(objects.map((o) => [o.id, o])), [objects]);

  const groups = useMemo<ScriptGroup[]>(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? scriptableObjects.filter((obj) => {
          const parentName = obj.parentId ? byId.get(obj.parentId)?.name ?? '' : '';
          const svcName = getStudioService(obj.serviceId ?? 'workspace')?.name ?? '';
          return (
            obj.name.toLowerCase().includes(q) ||
            parentName.toLowerCase().includes(q) ||
            svcName.toLowerCase().includes(q)
          );
        })
      : scriptableObjects;

    const partScripts: StudioObject[] = [];
    const serverScripts: StudioObject[] = [];
    const localScripts: StudioObject[] = [];
    const moduleScripts: StudioObject[] = [];

    for (const obj of filtered) {
      if (obj.parentId || !SCRIPT_CLASS_TYPES.has(obj.type)) {
        partScripts.push(obj);
      } else if (obj.type === 'local_script') {
        localScripts.push(obj);
      } else if (obj.type === 'module_script') {
        moduleScripts.push(obj);
      } else {
        serverScripts.push(obj);
      }
    }

    return [
      { id: 'server', label: 'Server Scripts', items: serverScripts },
      { id: 'local', label: 'Local Scripts', items: localScripts },
      { id: 'modules', label: 'Module Scripts', items: moduleScripts },
      { id: 'parts', label: 'Part & Object Scripts', items: partScripts }
    ].filter((g) => g.items.length > 0);
  }, [scriptableObjects, query, byId]);

  const showWorld = !query.trim() || 'main.luau world'.includes(query.trim().toLowerCase());

  return (
    <aside
      aria-label="Script Explorer"
      className="w-56 shrink-0 flex flex-col min-h-0 bg-studio-surface/75 border-e border-studio-border/60"
    >
      <div className="p-2 border-b border-studio-border/50 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-studio-bg/85 border border-studio-border/60 focus-within:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
          <Search className="w-3 h-3 text-studio-muted shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter scripts..."
            className="w-full bg-transparent text-[11px] text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear script filter"
              onClick={() => setQuery('')}
              className="text-studio-muted hover:text-studio-text"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-1.5 space-y-2.5">
        {showWorld && (
          <div className="space-y-0.5">
            <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-studio-muted/80">
              World Entry
            </div>
            <button
              type="button"
              onClick={() => onSelectTarget(null)}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-start text-[11px] font-mono transition-studio-transform duration-fast ease-studio-out ${
                activeTargetId === null
                  ? 'bg-studio-accent/18 text-studio-text font-semibold'
                  : 'text-studio-muted hover:bg-studio-card/70 hover:text-studio-text'
              }`}
            >
              <Code2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
              <span className="truncate">main.luau</span>
            </button>
          </div>
        )}

        {groups.map((group) => (
          <div key={group.id} className="space-y-0.5">
            <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-studio-muted/80 flex items-center justify-between">
              <span>{group.label}</span>
              <span className="font-mono text-[9px] text-studio-muted/60">{group.items.length}</span>
            </div>
            {group.items.map((obj) => {
              const active = activeTargetId === obj.id;
              const parentObj = obj.parentId ? byId.get(obj.parentId) : null;
              const disabled = (obj.type === 'script' || obj.type === 'local_script') && obj.visible === false;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => onSelectTarget(obj.id)}
                  className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-start transition-studio-transform duration-fast ease-studio-out ${
                    active
                      ? 'bg-studio-accent/18 text-studio-text'
                      : 'text-studio-muted hover:bg-studio-card/70 hover:text-studio-text'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${iconColorFor(obj.type)}`} />
                    <div className="min-w-0">
                      <div className={`text-[11px] font-mono truncate ${disabled ? 'line-through opacity-60' : active ? 'font-semibold text-studio-text' : ''}`}>
                        {obj.name}
                      </div>
                      {parentObj && (
                        <div className="text-[9px] text-studio-muted/75 truncate">
                          in {parentObj.name}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="px-1 py-0.2 rounded bg-studio-bg/90 text-[9px] font-mono text-studio-muted shrink-0">
                    {scriptBadgeForType(obj.type)}
                  </span>
                </button>
              );
            })}
          </div>
        ))}

        {groups.length === 0 && !showWorld && (
          <div className="px-2 py-4 text-center text-[11px] text-studio-muted">
            No scripts match "{query}"
          </div>
        )}
      </div>

      {onCreateScript && (
        <div className="p-2 border-t border-studio-border/50 bg-studio-panel/60 grid grid-cols-3 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onCreateScript('script', 'serverscriptservice')}
            title="Create new Server Script in ServerScriptService"
            className="flex items-center justify-center gap-0.5 py-1 rounded bg-studio-success/14 hover:bg-studio-success/24 text-studio-success text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3 h-3" />
            <span>Script</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateScript('local_script', 'starterplayer')}
            title="Create new LocalScript in StarterPlayer"
            className="flex items-center justify-center gap-0.5 py-1 rounded bg-studio-info/14 hover:bg-studio-info/24 text-studio-info text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3 h-3" />
            <span>Local</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateScript('module_script', 'replicatedstorage')}
            title="Create new ModuleScript in ReplicatedStorage"
            className="flex items-center justify-center gap-0.5 py-1 rounded bg-studio-violet/14 hover:bg-studio-violet/24 text-studio-violet text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3 h-3" />
            <span>Module</span>
          </button>
        </div>
      )}
    </aside>
  );
};
