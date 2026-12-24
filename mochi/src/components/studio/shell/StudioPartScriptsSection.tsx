// Properties dock script section: dedicated Script launcher for Script/LocalScript/ModuleScript,
// and clean Child Scripts list + "+ Add Script" creator for Parts (replacing inline textarea).

import React from 'react';
import { ArrowUpRight, Code2, FileCode2, Plus, Sparkles } from 'lucide-react';
import {
  isBoilerplatePartStub,
  SCRIPT_CLASS_TYPES,
  scriptBadgeForType
} from '@/engine/studio/scriptTargetHelpers';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';

export interface StudioPartScriptsSectionProps {
  object: StudioObject;
  objects: StudioObject[];
  onAddObject?: (type: StudioObjectType, preset?: Partial<StudioObject>) => string | void;
  onUpdateObject: (id: string, updates: Partial<StudioObject>) => void;
  onOpenInScriptEditor?: (objectId: string) => void;
}

function classDotColor(type: StudioObjectType): string {
  if (type === 'script') return 'text-studio-success';
  if (type === 'local_script') return 'text-studio-info';
  if (type === 'module_script') return 'text-studio-violet';
  return 'text-studio-accent';
}

function starterChildCode(partName: string, type: 'script' | 'local_script'): string {
  if (type === 'local_script') {
    return `-- LocalScript inside ${partName}\nlocal part = script.Parent\nprint("Client ready for " .. part.Name)\n`;
  }
  return `-- Script inside ${partName}\nlocal part = script.Parent\n\npart.Touched:Connect(function(player)\n  print(player.Name .. " touched " .. part.Name)\nend)\n`;
}

export const StudioPartScriptsSection: React.FC<StudioPartScriptsSectionProps> = ({
  object,
  objects,
  onAddObject,
  onUpdateObject,
  onOpenInScriptEditor
}) => {
  const isScriptObject = SCRIPT_CLASS_TYPES.has(object.type);

  if (isScriptObject) {
    if (!onOpenInScriptEditor) return null;
    const badge = scriptBadgeForType(object.type);
    const disabled = object.type !== 'module_script' && object.visible === false;
    return (
      <div className="px-2.5 pt-2 space-y-1.5">
        <button
          type="button"
          onClick={() => onOpenInScriptEditor(object.id)}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-accent/18 hover:bg-studio-accent/28 border border-studio-accent/40 text-xs font-semibold text-studio-text transition-studio-transform duration-fast ease-studio-out"
        >
          <Code2 className="w-3.5 h-3.5 text-studio-accent" />
          <span>Open in Luau Script Editor</span>
        </button>
        <div className="flex items-center justify-between px-1 text-[10px] text-studio-muted">
          <span>
            Context: <span className={`font-semibold ${classDotColor(object.type)}`}>{badge}</span>
          </span>
          {object.type !== 'module_script' && (
            <span className={disabled ? 'text-studio-warning' : 'text-studio-success'}>
              {disabled ? 'Disabled' : 'Enabled'}
            </span>
          )}
        </div>
      </div>
    );
  }

  const childScripts = objects.filter(
    (item) => item.parentId === object.id && SCRIPT_CLASS_TYPES.has(item.type)
  );
  const hasLegacyInline = Boolean(object.luaScript?.trim()) && !isBoilerplatePartStub(object);

  const handleAttachChild = (scriptType: 'script' | 'local_script') => {
    if (!onAddObject) {
      onOpenInScriptEditor?.(object.id);
      return;
    }
    const baseName = scriptType === 'local_script' ? 'LocalScript' : 'Script';
    const nextIdx = childScripts.length + 1;
    const name = nextIdx === 1 ? baseName : `${baseName}_${nextIdx}`;
    const created = onAddObject(scriptType, {
      name,
      parentId: object.id,
      serviceId: object.serviceId ?? 'workspace',
      luaScript: starterChildCode(object.name, scriptType)
    });
    if (typeof created === 'string') onOpenInScriptEditor?.(created);
  };

  const handleConvertLegacy = () => {
    if (!onAddObject || !object.luaScript?.trim()) return;
    const created = onAddObject('script', {
      name: `${object.name}Script`,
      parentId: object.id,
      serviceId: object.serviceId ?? 'workspace',
      luaScript: object.luaScript
    });
    onUpdateObject(object.id, { luaScript: '' });
    if (typeof created === 'string') onOpenInScriptEditor?.(created);
  };

  return (
    <div className="mx-2.5 mt-2 rounded-[var(--studio-radius-control)] border border-studio-border/55 bg-studio-surface/55 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 border-b border-studio-border/45 bg-studio-card/40">
        <div className="flex items-center gap-1.5 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-studio-accent shrink-0" />
          <span className="text-[11px] font-semibold text-studio-text">Scripts</span>
          <span className="px-1.5 py-0.2 rounded bg-studio-bg text-[10px] font-mono text-studio-muted">
            {childScripts.length}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleAttachChild('script')}
            title={`Add child Script under ${object.name}`}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-studio-success/15 hover:bg-studio-success/25 text-studio-success text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3 h-3" />
            <span>Script</span>
          </button>
          <button
            type="button"
            onClick={() => handleAttachChild('local_script')}
            title={`Add child LocalScript under ${object.name}`}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-studio-info/15 hover:bg-studio-info/25 text-studio-info text-[10px] font-semibold transition-studio-transform duration-fast ease-studio-out"
          >
            <Plus className="w-3 h-3" />
            <span>Local</span>
          </button>
        </div>
      </div>

      <div className="studio-children p-1.5 space-y-1">
        {childScripts.map((scr) => {
          const disabled = scr.type !== 'module_script' && scr.visible === false;
          return (
            <button
              key={scr.id}
              type="button"
              onClick={() => onOpenInScriptEditor?.(scr.id)}
              className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded bg-studio-panel/70 hover:bg-studio-accent/15 border border-studio-border/40 hover:border-studio-accent/40 text-start transition-studio-transform duration-fast ease-studio-out group"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${classDotColor(scr.type)}`} />
                <span className={`text-[11px] font-mono truncate ${disabled ? 'text-studio-muted line-through' : 'text-studio-text'}`}>
                  {scr.name}
                </span>
                <span className="px-1 py-0.2 rounded bg-studio-bg text-[9px] text-studio-muted shrink-0">
                  {scriptBadgeForType(scr.type)}
                </span>
              </div>
              <ArrowUpRight className="w-3 h-3 text-studio-muted group-hover:text-studio-accent shrink-0" />
            </button>
          );
        })}

        {childScripts.length === 0 && !hasLegacyInline && (
          <div className="studio-empty-scripts px-2 py-1.5 text-[10px] text-studio-muted/85 leading-relaxed">
            No child scripts attached. Click <span className="text-studio-text font-medium">+ Script</span> to add a Script object in Explorer.
          </div>
        )}

        {hasLegacyInline && (
          <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-studio-warning/10 border border-studio-warning/30 text-[10px]">
            <div className="flex items-center gap-1 text-studio-warning min-w-0">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">Legacy inline script</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onOpenInScriptEditor && (
                <button
                  type="button"
                  onClick={() => onOpenInScriptEditor(object.id)}
                  className="px-1.5 py-0.5 rounded bg-studio-card hover:bg-studio-accent/20 text-studio-text font-medium transition-studio-transform duration-fast ease-studio-out"
                >
                  Open
                </button>
              )}
              {onAddObject && (
                <button
                  type="button"
                  onClick={handleConvertLegacy}
                  title="Move inline code into a dedicated child Script object"
                  className="px-1.5 py-0.5 rounded bg-studio-warning/20 hover:bg-studio-warning/30 text-studio-warning font-semibold transition-studio-transform duration-fast ease-studio-out"
                >
                  Convert
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
