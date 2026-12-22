// Properties dock: shows the schema for the selected service or part, with the
// filter box every property grid needs once the schema grows.

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { EnvironmentState } from '@/engine/environment/environmentTypes';
import { ATMOSPHERE_MOOD_PRESETS } from '@/engine/environment/atmospherePresets';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';
import { getStudioService, type StudioServiceId } from '@/engine/studio/services';
import { mixedSharedFieldKeys } from '@/engine/studio/sharedPropertyFields';
import { StudioAdvancedInspector } from '../StudioAdvancedInspector';
import { PropertyGroupsView } from './propertyControls';
import { buildServicePropertyGroups } from './servicePropertySchema';
import {
  NON_SCRIPTABLE_OBJECT_TYPES,
  NON_SPATIAL_OBJECT_TYPES,
  StudioObjectProperties
} from './StudioObjectProperties';
import { StudioPartProInspector } from './StudioPartProInspector';
import { StudioPartQuickBar } from './StudioPartQuickControls';
import { StudioPartScriptsSection } from './StudioPartScriptsSection';
import { objectTypeIcon } from './objectIcons';
import { SERVICE_ICONS } from './StudioExplorerServiceRow';
import { StudioSelectionNotice } from './StudioSelectionNotice';

export interface StudioPropertiesPanelProps {
  selectedObject: StudioObject | null;
  selectedService: StudioServiceId | null;
  selectedCount: number;
  /** Ids of every selected part, so shared fields can be compared. */
  selectedIds?: string[];
  objects: StudioObject[];
  environment: EnvironmentState;
  onEnvironmentChange: (patch: Partial<EnvironmentState>) => void;
  onEnvironmentReset?: () => void;
  onUpdateObject: (id: string, updates: Partial<StudioObject>) => void;
  onAddObject?: (type: StudioObjectType, preset?: Partial<StudioObject>) => string | void;
  onOpenInScriptEditor?: (objectId: string) => void;
  onOpenExperienceSettings?: () => void;
  onOpenToolboxTab?: (tab: string) => void;
  playerCount?: number;
}

export const StudioPropertiesPanel: React.FC<StudioPropertiesPanelProps> = ({
  selectedObject,
  selectedService,
  selectedCount,
  selectedIds,
  objects,
  environment,
  onEnvironmentChange,
  onEnvironmentReset,
  onUpdateObject,
  onAddObject,
  onOpenInScriptEditor,
  onOpenExperienceSettings,
  onOpenToolboxTab,
  playerCount
}) => {
  const [filter, setFilter] = useState('');
  const selection = useMemo(() => {
    const byId = new Map(objects.map((object) => [object.id, object]));
    return (selectedIds ?? []).map((id) => byId.get(id)).filter((o): o is StudioObject => Boolean(o));
  }, [selectedIds, objects]);
  const mixedKeys = useMemo(() => mixedSharedFieldKeys(selection), [selection]);
  const service = selectedService ? getStudioService(selectedService) : null;
  const isEnvironmentService =
    selectedService === 'lighting' || selectedService === 'sky' || selectedService === 'atmosphere';

  const title = service
    ? service.className
    : selectedObject
      ? selectedObject.name
      : 'No Selection';

  const subtitle = service
    ? service.name
    : selectedObject
      ? selectedObject.type
      : 'Select a service or part';

  return (
    <div className="studio-inspector flex flex-col min-h-0 h-full bg-studio-panel">
      <div className="px-3 py-2 space-y-2 border-b border-studio-border/45 bg-studio-surface/50 shrink-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {service && (
              <span className={`${SERVICE_ICONS[service.icon].className} shrink-0`}>
                {SERVICE_ICONS[service.icon].icon}
              </span>
            )}
            {!service && selectedObject && objectTypeIcon(selectedObject.type, 'w-4 h-4 shrink-0')}
            <div className="text-[var(--studio-text-sm)] font-semibold text-studio-text truncate">{title}</div>
          </div>
          <span className="px-1.5 py-0.5 rounded-md bg-studio-card/80 text-[11px] font-medium text-studio-muted truncate shrink-0">
            {subtitle}
          </span>
        </div>
        <div className="flex items-center gap-2 px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-bg/80 border border-studio-border/45 focus-within:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
          <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter"
            className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
          />
          {filter && (
            <button
              type="button"
              aria-label="Clear property filter"
              onClick={() => setFilter('')}
              className="text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll">
        {isEnvironmentService && (
          <div className="px-2.5 pt-2 space-y-2">
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-studio-muted">
                Atmosphere Presets
              </div>
              <div className="grid grid-cols-2 gap-1">
                {ATMOSPHERE_MOOD_PRESETS.map((mood) => (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => onEnvironmentChange(mood.patch)}
                    className="px-2 py-1 rounded-[var(--studio-radius-control)] bg-studio-card/80 hover:bg-studio-card hover:text-studio-text border border-studio-border/50 hover:border-studio-accent/60 text-[11px] font-medium text-studio-muted truncate transition-studio-transform duration-fast ease-studio-out"
                  >
                    {mood.label}
                  </button>
                ))}
              </div>
            </div>
            {onEnvironmentReset && (
              <button
                type="button"
                onClick={onEnvironmentReset}
                className="w-full px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-card/80 hover:bg-studio-card text-xs font-medium text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
              >
                Reset to starter environment
              </button>
            )}
          </div>
        )}
        {selectedCount > 1 && (
          <StudioSelectionNotice count={selectedCount} primaryName={selectedObject?.name ?? null} />
        )}

        {service && (
          <>
            {(onAddObject || onOpenExperienceSettings || onOpenToolboxTab) && (
              <div className="px-2.5 pt-2 flex flex-wrap gap-1.5">
                {onAddObject && (service.id === 'serverscriptservice' || service.id === 'workspace') && (
                  <button
                    type="button"
                    onClick={() => {
                      const created = onAddObject('script', { parentId: null, serviceId: service.id });
                      if (typeof created === 'string') onOpenInScriptEditor?.(created);
                    }}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-success/15 text-studio-success hover:bg-studio-success/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    + New Script
                  </button>
                )}
                {onAddObject && (service.id === 'replicatedstorage' || service.id === 'replicatedfirst') && (
                  <button
                    type="button"
                    onClick={() => onAddObject('remote_event', { parentId: null, serviceId: service.id })}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-info/15 text-studio-info hover:bg-studio-info/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    + RemoteEvent
                  </button>
                )}
                {onAddObject && service.id === 'starterpack' && (
                  <button
                    type="button"
                    onClick={() => onAddObject('tool', { parentId: null, serviceId: 'starterpack' })}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-accent/15 text-studio-accent hover:bg-studio-accent/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    + Starter Tool
                  </button>
                )}
                {onAddObject && service.id === 'startergui' && (
                  <button
                    type="button"
                    onClick={() => onAddObject('billboard_gui', { parentId: null, serviceId: 'startergui' })}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-violet/15 text-studio-violet hover:bg-studio-violet/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    + BillboardGui
                  </button>
                )}
                {onAddObject && service.id === 'soundservice' && (
                  <button
                    type="button"
                    onClick={() => onAddObject('sound', { parentId: null, serviceId: 'soundservice' })}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-info/15 text-studio-info hover:bg-studio-info/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    + Sound 3D
                  </button>
                )}
                {onOpenToolboxTab && service.id === 'materialservice' && (
                  <button
                    type="button"
                    onClick={() => onOpenToolboxTab('materials')}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-accent/15 text-studio-accent hover:bg-studio-accent/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    Open Materials
                  </button>
                )}
                {onOpenExperienceSettings && (service.id === 'players' || service.id === 'starterplayer' || service.id === 'workspace') && (
                  <button
                    type="button"
                    onClick={onOpenExperienceSettings}
                    className="px-2.5 py-1 rounded-[var(--studio-radius-control)] bg-studio-accent/15 text-studio-accent hover:bg-studio-accent/25 text-[11px] font-semibold transition-studio-transform duration-fast ease-studio-out"
                  >
                    Experience Settings
                  </button>
                )}
              </div>
            )}
            <PropertyGroupsView
              groups={buildServicePropertyGroups(service.id, {
                environment,
                onEnvironmentChange,
                objects,
                playerCount
              })}
              filter={filter}
            />
          </>
        )}

        {!service && selectedObject && (
          <>
            {!NON_SPATIAL_OBJECT_TYPES.has(selectedObject.type) && (
              <StudioPartQuickBar object={selectedObject} onUpdate={onUpdateObject} mixedKeys={mixedKeys} />
            )}
            <StudioObjectProperties
              object={selectedObject}
              onUpdate={onUpdateObject}
              filter={filter}
              onOpenMaterialLibrary={onOpenToolboxTab ? () => onOpenToolboxTab('materials') : undefined}
              mixedKeys={mixedKeys}
            />
            {!NON_SCRIPTABLE_OBJECT_TYPES.has(selectedObject.type) && (
              <StudioPartScriptsSection
                object={selectedObject}
                objects={objects}
                onAddObject={onAddObject}
                onUpdateObject={onUpdateObject}
                onOpenInScriptEditor={onOpenInScriptEditor}
              />
            )}
            <StudioPartProInspector object={selectedObject} onUpdate={onUpdateObject} filter={filter} mixedKeys={mixedKeys} />
            <div className="px-2 pb-2">
              <StudioAdvancedInspector
                selectedObject={selectedObject}
                objects={objects}
                onUpdate={onUpdateObject}
              />
            </div>
          </>
        )}

        {!service && !selectedObject && (
          <div className="p-5 space-y-2 text-center">
            <p className="text-xs text-studio-muted leading-relaxed">
              Nothing is selected. Pick a service in the Explorer or a part in the viewport.
            </p>
            <p className="text-[11px] text-studio-muted/75 leading-relaxed">
              Lighting holds the sun and clock, Sky holds the skybox, Atmosphere holds the fog.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
