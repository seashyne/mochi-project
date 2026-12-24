// Ribbon group bodies per tab. Uses Mochi Studio's custom duotone & isometric
// 3D icon set so every modeling, sculpting, and scripting tool scans at a glance.

import {
  Anchor as IconAnchor, Trash2 as IconDelete, Copy as IconDuplicate,
  BriefcaseBusiness as IconNavAssets, ListTree as IconNavExplorer, SquareTerminal as IconNavOutput,
  SlidersHorizontal as IconNavProperties, CirclePlay as IconPlaytest, Save as IconSave,
  Magnet as IconSnapGrid, MountainSnow as IconTerrain, Undo2 as IconUndo
} from 'lucide-react';
import React from 'react';
import { useOptionalI18n } from '@/i18n/context';
import { Clapperboard, Grid3x3 } from 'lucide-react';
import { useStudioPreferences } from '@/store/useStudioPreferences';
import {
  IconAlignBottom,
  IconBakeLight,
  IconCenterX,
  IconConstraint,
  IconCornerWedge,
  IconCsgSeparate,
  IconCsgSubtract,
  IconCsgUnion,
  IconGroupParts,
  IconLockPart,
  IconNavScripts,
  IconNavUpload,
  IconParticle,
  IconSvcGui,
  IconSvcMaterial,
  IconTruss,
  IconUngroupParts,
  IconWeld
} from '@/design-system/studio/icons';
import { RibbonButton, RibbonDivider, RibbonGroup } from './ribbonPrimitives';
import { BRUSHES, GIZMO_TOOLS, PART_MENU, PartMenuButton } from './ribbonCatalog';
import type { StudioRibbonActions } from './ribbonTypes';

const sz = 'w-[22px] h-[22px]';

const RibbonGridToggle: React.FC = () => {
  const showGrid = useStudioPreferences((s) => s.showGrid);
  const updatePreferences = useStudioPreferences((s) => s.updatePreferences);
  return (
    <RibbonButton
      icon={<Grid3x3 className={sz} />}
      label="Grid"
      active={showGrid}
      onClick={() => updatePreferences({ showGrid: !showGrid })}
      title="Toggle workspace floor grid"
      testId="studio-ribbon-grid-toggle"
    />
  );
};

function GameSettingsButton({ onClick }: { onClick: () => void }) {
  const label = useOptionalI18n()?.t.pages.gameOpenSettings ?? 'Game Settings';
  return <RibbonButton icon={<IconNavProperties className={sz} />} label={label}
    onClick={onClick} testId="studio-ribbon-game-settings" />;
}

export const HomeGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <>
    <RibbonGroup label="Tools">
      {GIZMO_TOOLS.map((tool) => (
        <RibbonButton
          key={tool.mode}
          icon={tool.icon}
          label={tool.label}
          active={a.gizmoMode === tool.mode}
          onClick={() => a.onGizmoMode(tool.mode)}
        />
      ))}
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Insert">
      <PartMenuButton onAddObject={a.onAddObject} />
      <RibbonButton icon={<IconTerrain className={sz} />} label="Terrain" onClick={() => a.onOpenToolboxTab('terrain')} />
      <RibbonButton
        icon={<IconSnapGrid className={sz} />}
        label="Snap"
        active={a.snapping}
        onClick={a.onToggleSnap}
        title="Snap to grid"
      />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Edit">
      <RibbonButton icon={<IconUndo className={sz} />} label="Undo" disabled={!a.canUndo} onClick={a.onUndo} />
      <RibbonButton icon={<IconDelete className={sz} />} label="Delete" disabled={!a.hasSelection} onClick={a.onDelete} />
      <RibbonButton icon={<IconDuplicate className={sz} />} label="Duplicate" disabled={!a.hasSelection} onClick={a.onDuplicate} />
      <RibbonButton icon={<IconAnchor className={sz} />} label="Anchor" active={a.isAnchored} disabled={!a.hasSelection} onClick={a.onToggleAnchor} />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="View">
      <RibbonButton icon={<IconNavAssets className={sz} />} label="Toolbox" active={a.panels.toolbox} onClick={() => a.onTogglePanel('toolbox')} />
      <RibbonButton icon={<IconNavExplorer className={sz} />} label="Explorer" active={a.panels.explorer} onClick={() => a.onTogglePanel('explorer')} />
      <RibbonButton icon={<IconNavProperties className={sz} />} label="Properties" active={a.panels.properties} onClick={() => a.onTogglePanel('properties')} />
      <RibbonButton icon={<IconNavOutput className={sz} />} label="Output" active={a.panels.output} onClick={() => a.onTogglePanel('output')} />
      <RibbonGridToggle />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Test">
      <RibbonButton icon={<IconPlaytest className={sz} />} label="Playtest" onClick={a.onPlaytest} testId="studio-ribbon-playtest" />
      <RibbonButton icon={<IconSave className={sz} />} label={a.isSaving ? 'Saving' : 'Save'} disabled={a.isSaving} onClick={a.onSave} />
    </RibbonGroup>
    {a.onOpenExperienceSettings && (
      <>
        <RibbonDivider />
        <RibbonGroup label="Experience">
          <GameSettingsButton onClick={a.onOpenExperienceSettings} />
        </RibbonGroup>
      </>
    )}
  </>
);

export const ModelGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <>
    <RibbonGroup label="Parts">
      {PART_MENU.slice(0, 5).map((item) => (
        <RibbonButton key={item.type} icon={item.icon} label={item.label} onClick={() => a.onAddObject(item.type)} />
      ))}
      <RibbonButton icon={<IconCornerWedge className={sz} />} label="Corner" onClick={() => a.onAddObject('corner_wedge')} title="Insert Corner Wedge" />
      <RibbonButton icon={<IconTruss className={sz} />} label="Truss" onClick={() => a.onAddObject('truss')} title="Insert climbable Truss Ladder" />
    </RibbonGroup>
    <RibbonDivider />
    {a.partOps && (
      <>
        <RibbonGroup label="Solid Modeling">
          <RibbonButton icon={<IconCsgUnion className={sz} />} label="Union" disabled={!a.partOps.canMultiPart} onClick={a.partOps.onCsgUnion} title="Merge 2+ selected parts into one CSG solid" />
          <RibbonButton icon={<IconCsgSubtract className={sz} />} label="Subtract" disabled={!a.partOps.canMultiPart} onClick={a.partOps.onCsgSubtract} title="Carve 2nd+ selected parts out of the 1st part" />
          <RibbonButton icon={<IconCsgSeparate className={sz} />} label="Separate" disabled={!a.partOps.canSeparate} onClick={a.partOps.onCsgSeparate} title="Restore original parts from a CSG solid" />
        </RibbonGroup>
        <RibbonDivider />
        <RibbonGroup label="Align & Weld">
          <RibbonButton icon={<IconWeld className={sz} />} label="Weld" disabled={!a.partOps.canMultiPart} onClick={a.partOps.onWeldSelected} title="Rigidly weld selected parts together" />
          <RibbonButton icon={<IconAlignBottom className={sz} />} label="Align Y" disabled={!a.partOps.canMultiPart} onClick={() => a.partOps!.onAlign('y', 'min')} title="Align bottoms of selected parts" />
          <RibbonButton icon={<IconCenterX className={sz} />} label="Center X" disabled={!a.partOps.canMultiPart} onClick={() => a.partOps!.onAlign('x', 'center')} title="Center-align selected parts on X" />
          <RibbonButton icon={<IconLockPart className={sz} />} label="Lock" active={a.partOps.isLocked} disabled={!a.hasSelection} onClick={a.partOps.onToggleLock} title="Lock part against accidental viewport selection" />
        </RibbonGroup>
        <RibbonDivider />
      </>
    )}
    <RibbonGroup label="Gameplay">
      {PART_MENU.slice(5, 10).map((item) => (
        <RibbonButton key={item.type} icon={item.icon} label={item.label} onClick={() => a.onAddObject(item.type)} />
      ))}
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Advanced">
      <RibbonButton icon={<IconTerrain className={sz} />} label="Terrain" onClick={() => a.onAddObject('terrain')} />
      <RibbonButton icon={<IconConstraint className={sz} />} label="Joint" onClick={() => a.onAddObject('constraint')} title="Insert a physics joint constraint" />
      <RibbonButton icon={<IconParticle className={sz} />} label="Emitter" onClick={() => a.onAddObject('particle')} />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Group">
      <RibbonButton icon={<IconGroupParts className={sz} />} label="Group" disabled={!a.hasSelection} onClick={a.onGroup} />
      <RibbonButton icon={<IconUngroupParts className={sz} />} label="Ungroup" disabled={!a.hasSelection} onClick={a.onUngroup} />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Assets">
      <RibbonButton icon={<IconNavUpload className={sz} />} label="Import" onClick={() => a.onOpenToolboxTab('import')} />
      <RibbonButton icon={<IconSvcMaterial className={sz} />} label="Material" onClick={() => a.onOpenToolboxTab('materials')} />
      {a.onBakeLightmap && (
        <RibbonButton icon={<IconBakeLight className={sz} />} label="Bake Light" onClick={a.onBakeLightmap} title="Bake UV2 hemisphere-AO & sun shadows" />
      )}
    </RibbonGroup>
  </>
);

export const TerrainGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <>
    <RibbonGroup label="Sculpt">
      <RibbonButton
        icon={<IconTerrain className={sz} />}
        label={a.isSculpting ? 'Stop' : 'Sculpt'}
        active={a.isSculpting}
        onClick={a.onToggleSculpting}
      />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Brushes">
      {BRUSHES.map((brush) => (
        <RibbonButton
          key={brush.tool}
          icon={brush.icon}
          label={brush.label}
          active={a.isSculpting && !a.brush.mode && a.brush.tool === brush.tool}
          onClick={() => {
            a.onOpenToolboxTab('terrain');
            a.onBrushChange({ tool: brush.tool, mode: undefined, draw: false });
            if (!a.isSculpting) a.onToggleSculpting();
          }}
        />
      ))}
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Add">
      <RibbonButton icon={<IconTerrain className={sz} />} label="Terrain" onClick={() => a.onAddObject('terrain')} />
      <RibbonButton icon={<IconParticle className={sz} />} label="Emitter" onClick={() => a.onAddObject('particle')} />
    </RibbonGroup>
  </>
);

export const ScriptGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <>
    <RibbonGroup label="Editor">
      <RibbonButton
        icon={<IconNavScripts className={sz} />}
        label="Open Lua"
        onClick={a.onOpenScriptEditor ?? (() => a.onOpenToolboxTab('scripts'))}
      />
      <RibbonButton icon={<IconPlaytest className={sz} />} label="Run" onClick={a.onRunScript} />
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Server">
      <RibbonButton icon={<IconNavOutput className={sz} />} label="Scripts" onClick={() => a.onOpenToolboxTab('scripts')} />
    </RibbonGroup>
  </>
);

export const AnimationGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <RibbonGroup label="Clips">
    <RibbonButton icon={<Clapperboard className="w-5 h-5 text-studio-violet" />} label="Timeline" onClick={() => a.onOpenToolboxTab('insert')} />
  </RibbonGroup>
);

export const PublishGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <>
    <RibbonGroup label="Release">
      <RibbonButton icon={<IconNavUpload className={sz} />} label="Publish" onClick={a.onPublish} />
      <RibbonButton icon={<IconSave className={sz} />} label="Save" disabled={a.isSaving} onClick={a.onSave} />
      {a.onOpenExperienceSettings && (
        <GameSettingsButton onClick={a.onOpenExperienceSettings} />
      )}
    </RibbonGroup>
    <RibbonDivider />
    <RibbonGroup label="Test">
      <RibbonButton icon={<IconPlaytest className={sz} />} label="Playtest" onClick={a.onPlaytest} />
    </RibbonGroup>
  </>
);

export const UiGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <RibbonGroup label="Interface">
    <RibbonButton icon={<IconSvcGui className={sz} />} label="Toolbox" onClick={() => a.onOpenToolboxTab('community')} />
  </RibbonGroup>
);

export const AnalyticsGroups: React.FC<{ a: StudioRibbonActions }> = ({ a }) => (
  <RibbonGroup label="Live Telemetry">
    <RibbonButton icon={<IconPlaytest className={sz} />} label="Playtest" onClick={a.onPlaytest} />
  </RibbonGroup>
);
