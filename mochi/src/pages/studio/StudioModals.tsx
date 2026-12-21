// Modal host for StudioPage: Team Create controls, Project File Manager, and
// per-Experience Settings dialog kept out of StudioPage to stay within SRP limits.

import React from 'react';
import { StudioTeamControls } from '../../components/studio/team/StudioTeamControls';
import type { TeamCreateApi } from '../../components/studio/team/useTeamCreate';
import { StudioProjectManagerModal } from '../../components/studio/StudioProjectManagerModal';
import { ExperienceSettingsModal } from '../../components/studio/shell/ExperienceSettingsModal';
import type { ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { StudioArchivePayload } from './studioArchiveIo';

export interface StudioModalsProps {
  team: TeamCreateApi;
  projectId: string | null;
  title: string;
  slug: string;
  versionNumber: string;
  saveVersion?: number;
  publishVersion?: string | null;
  gameId?: string | null;
  description: string;
  objectCount: number;
  isProjectManagerOpen: boolean;
  onCloseProjectManager: () => void;
  isExperienceSettingsOpen: boolean;
  onCloseExperienceSettings: () => void;
  experienceSettings: ExperienceSettings;
  onUpdateExperienceSettings: (patch: Partial<ExperienceSettings>) => void;
  onResetExperienceSettings: () => void;
  onUpdateMeta: (patch: { title?: string; slug?: string; versionNumber?: string; description?: string }) => void;
  onSaveNow: () => Promise<void>;
  onSaveSnapshot: (label?: string) => Promise<void>;
  onSaveAsCopy: () => Promise<string | null>;
  onRestoreArchive: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onImportFile: () => void;
  onExportFile: () => void;
  onOpenProject?: (projectId: string) => void;
  onOpenPublish?: () => void;
  onOpenAnalytics?: () => void;
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  team, projectId, title, slug, versionNumber, saveVersion, publishVersion, gameId, description, objectCount,
  isProjectManagerOpen, onCloseProjectManager,
  isExperienceSettingsOpen, onCloseExperienceSettings,
  experienceSettings, onUpdateExperienceSettings, onResetExperienceSettings,
  onUpdateMeta, onSaveNow, onSaveSnapshot, onSaveAsCopy, onRestoreArchive,
  onImportFile, onExportFile, onOpenProject, onOpenPublish, onOpenAnalytics
}) => (
  <>
    <StudioTeamControls team={team} />
    <StudioProjectManagerModal
      isOpen={isProjectManagerOpen}
      onClose={onCloseProjectManager}
      projectId={projectId}
      title={title}
      slug={slug}
      versionNumber={versionNumber}
      saveVersion={saveVersion}
      publishVersion={publishVersion}
      gameId={gameId}
      description={description}
      objectCount={objectCount}
      onUpdateMeta={onUpdateMeta}
      onSaveNow={onSaveNow}
      onSaveSnapshot={onSaveSnapshot}
      onSaveAsCopy={onSaveAsCopy}
      onRestoreArchive={onRestoreArchive}
      onImportFile={onImportFile}
      onExportFile={onExportFile}
      onOpenProject={onOpenProject}
    />
    <ExperienceSettingsModal
      open={isExperienceSettingsOpen}
      onClose={onCloseExperienceSettings}
      title={title}
      slug={slug}
      versionNumber={versionNumber}
      description={description}
      settings={experienceSettings}
      onUpdateMeta={onUpdateMeta}
      onChange={onUpdateExperienceSettings}
      onReset={onResetExperienceSettings}
      onSaveNow={onSaveNow}
      onOpenPublish={onOpenPublish}
      onOpenAnalytics={onOpenAnalytics}
    />
  </>
);
