// Left Toolbox dock: asset library, part insertion, terrain sculpting, material
// presets, server scripts and model import behind one tab strip.

import React from 'react';
import { StudioMarketplacePanel } from '../assets/StudioMarketplacePanel';
import { resolveAssetUrl } from '@/engine/assets/assetResolver';
import { createModelObjectFromLibrary } from '@/engine/studio/modelObject';
import {
  IconNavAssets,
  IconNavElements,
  IconNavMap,
  IconNavScripts,
  IconNavUpload,
  IconSvcWorkspace,
} from '@/design-system/studio/icons';
import { IconModels, IconLandscape, IconSwatches } from '@/design-system/studio/icons/StudioLibraryIcons';
import { StudioAssetLibraryPanel } from '../assets/StudioAssetLibraryPanel';
import { StudioObjectPalette } from '../StudioObjectPalette';
import { StudioPublicToolboxPanel } from '../StudioPublicToolboxPanel';
import { StudioTerrainTools } from '../StudioTerrainTools';
import { StudioMaterialLibraryPanel, type MaterialSelection } from '../StudioMaterialLibraryPanel';
import { StudioServerScriptsPanel } from '../StudioServerScriptsPanel';
import { StudioModelImport } from '../StudioModelImport';
import { StudioMapDesignerPanel } from '../StudioMapDesignerPanel';
import { isEditableTerrain } from '@/engine/studio/terrain/target';
import { getMapKitItem } from '@/engine/studio/mapKitCatalog';
import { useStudioCopy } from '../useStudioCopy';
import { StudioModelsPanel } from '../StudioModelsPanel';
import type { StudioMapDesignerController } from '@/pages/studio/useStudioMapDesigner';
import { useUploadedTextures } from '../assets/useUploadedTextures';
import type { ServerManifestController } from '../useServerManifest';
import type {
  ConstraintKind,
  TerrainData, TerrainBiomeId,
  TerrainBrush,
  TerrainMaterialId
} from '@/engine/studio/advancedTypes';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';

export type StudioToolboxTab =
  | 'map' | 'models' | 'assets' | 'market' | 'community' | 'insert'
  | 'terrain' | 'materials' | 'scripts' | 'import';

export interface StudioToolboxPanelProps {
  tab: StudioToolboxTab;
  onTab: (tab: StudioToolboxTab) => void;
  token: string | null;
  onAddObject: (type: StudioObjectType, preset?: StudioObject) => void;
  selectedObject?: StudioObject | null;
  objects?: StudioObject[];
  brush: TerrainBrush;
  onBrushChange: (patch: Partial<TerrainBrush>) => void;
  isSculpting: boolean;
  onToggleSculpting: () => void;
  onCreateConstraint: (kind: ConstraintKind) => void;
  selectionCount: number;
  serverManifest: ServerManifestController;
  activeTexture?: string | null;
  activeAccessId?: string | null;
  onApplyMaterial: (selection: MaterialSelection) => void;
  waterLevel?: number;
  onWaterLevelChange?: (level: number) => void;
  onApplyTerrain?: (data: TerrainData) => void;
  onGenerateBiome?: (biome: TerrainBiomeId) => void;
  onFillMaterial?: (material: TerrainMaterialId) => void;
  selectedIds?: string[];
  onSelectTerrain?: (id: string) => void;
  mapDesigner?: StudioMapDesignerController;
  onInsertScript?: (luaSnippet: string, name?: string) => void;
  onOpenInScriptEditor?: (objectId: string) => void;
  hideTabStrip?: boolean;
}

const TABS: { id: StudioToolboxTab; label: string; title: string; icon: React.ReactNode }[] = [
  { id: 'map', label: 'Map', title: 'Templates & Map Kit', icon: <IconNavMap className="w-4 h-4" /> },
  { id: 'insert', label: 'Insert', title: 'Elements & Parts', icon: <IconNavElements className="w-4 h-4" /> },
  { id: 'models', label: 'Models', title: '3D Models Library', icon: <IconModels className="w-4 h-4" /> },
  { id: 'terrain', label: 'Terrain', title: 'Terrain Sculpt', icon: <IconLandscape className="w-4 h-4" /> },
  { id: 'materials', label: 'Material', title: 'Materials', icon: <IconSwatches className="w-4 h-4" /> },
  { id: 'assets', label: 'Assets', title: 'My Assets', icon: <IconNavAssets className="w-4 h-4" /> },
  { id: 'market', label: 'Market', title: 'Creator Marketplace', icon: <IconNavAssets className="w-4 h-4" /> },
  { id: 'community', label: 'Toolbox', title: 'Community Toolbox', icon: <IconSvcWorkspace className="w-4 h-4" /> },
  { id: 'scripts', label: 'Scripts', title: 'Server Scripts', icon: <IconNavScripts className="w-4 h-4" /> },
  { id: 'import', label: 'Import', title: 'Uploads & Import GLB', icon: <IconNavUpload className="w-4 h-4" /> }
];

export const StudioToolboxPanel: React.FC<StudioToolboxPanelProps> = ({
  tab,
  onTab,
  token,
  onAddObject,
  selectedObject,
  objects,
  brush,
  onBrushChange,
  isSculpting,
  onToggleSculpting,
  onCreateConstraint,
  selectionCount,
  serverManifest,
  activeTexture,
  activeAccessId,
  onApplyMaterial,
  waterLevel,
  onWaterLevelChange,
  onApplyTerrain, onGenerateBiome,
  onFillMaterial,
  selectedIds = [], onSelectTerrain,
  mapDesigner,
  onInsertScript,
  onOpenInScriptEditor,
  hideTabStrip = false
}) => {
  const { uploads, hiddenPrivateCount, refresh } = useUploadedTextures(token);
  const t = useStudioCopy();
  const activeMeta = TABS.find((item) => item.id === tab) ?? TABS[0];

  return (
    <div className="flex flex-col min-h-0 h-full bg-studio-panel">
      {hideTabStrip ? (
        <div
          data-testid="studio-toolbox-section-header"
          className="flex items-center gap-2 px-[var(--studio-pad-md)] pt-[var(--studio-pad-sm)] pb-1 shrink-0"
        >
          <span className="text-studio-accent">{activeMeta.icon}</span>
          <span className="text-[var(--studio-text-sm)] font-semibold text-studio-text tracking-tight truncate">
            {tab === 'models' ? t.libraryModels : tab === 'materials' ? t.libraryMaterials : tab === 'terrain' ? t.libraryTerrain : activeMeta.title}
          </span>
        </div>
      ) : (
        <div className="studio-toolbox-grid border-b border-studio-border bg-studio-surface/70 shrink-0">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              aria-pressed={tab === item.id}
              title={item.label}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-[var(--studio-radius-control)] text-[var(--studio-text-xs)] font-medium transition-studio-transform duration-fast ease-studio-out ${
                tab === item.id
                  ? 'bg-studio-card text-studio-text border border-studio-accent/50 shadow-sm font-semibold'
                  : 'text-studio-muted border border-transparent hover:text-studio-text hover:bg-studio-card/60'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full leading-none">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      <div key={tab} className="flex-1 min-h-0 overflow-y-auto studio-scroll p-[var(--studio-pad-sm)]">
        {tab === 'map' && mapDesigner && (
          <StudioMapDesignerPanel
            objects={objects ?? []}
            selectedIds={selectedIds}
            placement={mapDesigner.placement}
            onPlacementChange={mapDesigner.setPlacement}
            onGenerateBlueprint={mapDesigner.handleGenerateBlueprint}
            onDropSelectedToGround={mapDesigner.handleDropSelectedToGround}
            onRotateSelected90={mapDesigner.handleRotateSelected90}
            onSnapSelectedToGrid={mapDesigner.handleSnapSelectedToGrid}
            onFocusWorldPoint={mapDesigner.handleFocusWorldPoint}
          />
        )}
        {tab === 'models' && (
          <StudioModelsPanel
            token={token}
            onAddObject={onAddObject}
            onOpenImport={() => onTab('import')}
            onPlace={mapDesigner ? payload => mapDesigner.handleDropAsset(payload, { x: 0, y: 0, z: 0 }) : undefined}
            stampId={mapDesigner?.placement?.kitId}
            onActivateStamp={mapDesigner ? kitId => {
              const gridSnap = getMapKitItem(kitId)?.gridSize ?? 1;
              mapDesigner.setPlacement(mapDesigner.placement?.kitId === kitId ? null : { kitId, rotationDeg: 0, gridSnap });
            } : undefined}
          />
        )}
        {tab === 'assets' && (
          <StudioAssetLibraryPanel
            token={token}
            onInsertModel={(file, accessId) => {
              void resolveAssetUrl(accessId).then((url) => {
                if (!url) return;
                onAddObject('model', createModelObjectFromLibrary({
                  fileId: file.id,
                  name: file.name,
                  accessId,
                  resolvedUrl: url,
                  objectKey: file.objectKey,
                  hash: file.hash,
                  sizeBytes: file.sizeBytes,
                  contentType: file.contentType
                }));
              });
            }}
          />
        )}
        {tab === 'market' && (
          <StudioMarketplacePanel token={token} onAddObject={onAddObject} />
        )}
        {tab === 'community' && (
          <StudioPublicToolboxPanel
            token={token}
            selectedObject={selectedObject}
            objects={objects}
            onInsertObject={onAddObject}
            onInsertScript={onInsertScript}
          />
        )}
        {tab === 'insert' && <StudioObjectPalette onAddObject={onAddObject} />}
        {tab === 'terrain' && (
          <StudioTerrainTools
            layers={objects?.filter(isEditableTerrain)}
            selectedId={selectedObject?.id}
            onSelectTerrain={onSelectTerrain}
            brush={brush}
            onBrushChange={onBrushChange}
            isSculpting={isSculpting}
            onToggleSculpting={onToggleSculpting}
            onAddTerrain={() => onAddObject('terrain')}
            onAddParticle={() => onAddObject('particle')}
            onCreateConstraint={onCreateConstraint}
            selectionCount={selectionCount}
            waterLevel={waterLevel}
            onWaterLevelChange={onWaterLevelChange}
            onGenerateBiome={onGenerateBiome} onApplyTerrain={onApplyTerrain}
            onFillMaterial={onFillMaterial}
          />
        )}
        {tab === 'materials' && (
          <StudioMaterialLibraryPanel
            token={token}
            targetName={selectionCount > 1 ? selectionCount + ' ' + t.propsSelectionParts : selectedObject?.name}
            activeTexture={activeTexture}
            activeAccessId={activeAccessId}
            activePbr={selectedObject ? {
              accessId: selectedObject.textureAccessId,
              url: selectedObject.textureUrl,
              normalAccessId: selectedObject.normalTextureAccessId,
              normalUrl: selectedObject.normalTextureUrl,
              roughnessAccessId: selectedObject.roughnessTextureAccessId,
              roughnessUrl: selectedObject.roughnessTextureUrl,
              metalnessAccessId: selectedObject.metalnessTextureAccessId,
              metalnessUrl: selectedObject.metalnessTextureUrl,
              aoAccessId: selectedObject.aoTextureAccessId,
              aoUrl: selectedObject.aoTextureUrl
            } : undefined}
            uploads={uploads}
            hiddenPrivateCount={hiddenPrivateCount}
            disabled={selectionCount === 0}
            onApply={onApplyMaterial}
            onRefreshUploads={refresh}
          />
        )}
        {tab === 'scripts' && (
          <StudioServerScriptsPanel
            serverScripts={serverManifest.serverScripts}
            remoteEvents={serverManifest.remoteEvents}
            errors={serverManifest.errors}
            onAddScript={serverManifest.addScript}
            onUpdateScript={serverManifest.updateScript}
            onRemoveScript={serverManifest.removeScript}
            onAddEvent={serverManifest.addEvent}
            onUpdateEvent={serverManifest.updateEvent}
            onRemoveEvent={serverManifest.removeEvent}
            onValidate={serverManifest.validate}
            onOpenInEditor={onOpenInScriptEditor}
          />
        )}
        {tab === 'import' && (
          <StudioModelImport token={token} onImported={(model) => onAddObject('model', model)} />
        )}
      </div>
    </div>
  );
};
