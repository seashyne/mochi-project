// Center region of the Studio workspace: the 3D builder canvas (with optional split-screen
// Script Editor or Animation dock), UI editor, analytics, and dedicated Publish & Version Manager modal.

import React, { useState } from 'react';
import { StudioScriptTab } from '../../components/studio/StudioScriptTab';
import { StudioAnimationEditor } from '../../components/studio/StudioAnimationEditor';
import { StudioAnimationGraphPanel } from '../../components/studio/StudioAnimationGraphPanel';
import { StudioPublishPage } from '../../components/studio/StudioPublishPage';
import type { StudioAnimationsApi } from '../../components/studio/useStudioAnimations';
import type { StudioRibbonTab } from '../../components/studio/shell/ribbonTypes';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import type { ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { StudioServiceId } from '../../engine/studio/services';
import type { StudioObject, StudioObjectType } from '../../engine/studio/types';
import { StudioPlaytestStage, type PlaytestLogLevel } from '../../components/studio/StudioPlaytestStage';
import { StudioUiEditor } from '../../components/studio/StudioUiEditor';
import { StudioAnalyticsPanel } from '../../components/studio/StudioAnalyticsPanel';
import type { StudioArchivePayload } from './studioArchiveIo';
import type { StudioScriptRunnerApi } from './useStudioScriptRunner';

export type EditorView = 'builder' | 'script' | 'animation' | 'ui' | 'analytics' | 'publish';

export const VIEW_BY_TAB: Record<StudioRibbonTab, EditorView> = {
  home: 'builder',
  model: 'builder',
  terrain: 'builder',
  script: 'script',
  animation: 'animation',
  ui: 'ui',
  analytics: 'analytics',
  publish: 'publish'
};

export interface StudioScriptView extends StudioScriptRunnerApi {
  code: string;
  onCodeChange: (code: string) => void;
  activeScriptTargetId?: string | null;
  onSelectScriptTarget?: (id: string | null) => void;
  onObjectScriptChange?: (id: string, code: string) => void;
  onToggleScriptEnabled?: (id: string, enabled: boolean) => void;
  onBackToViewport?: () => void;
  onCreateScript?: (
    type: Extract<StudioObjectType, 'script' | 'local_script' | 'module_script'>,
    serviceId: StudioServiceId
  ) => void;
}

export interface StudioPublishView {
  projectId?: string | null;
  title: string;
  slug: string;
  token?: string | null;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  changelog?: string;
  isDirty?: boolean;
  description: string;
  notice: string | null;
  error: string | null;
  isPublishing: boolean;
  progress: string | null;
  onTitleChange: (value: string) => void;
  onSlugChange: (value: string) => void;
  onVersionChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onChangelogChange?: (value: string) => void;
  onSubmit: (event: React.FormEvent, media?: { thumbnailUrl?: string | null; previewVideoUrl?: string | null }) => void;
  onCaptureThumbnail?: () => string | null;
  onSaveDraftNow?: () => Promise<void>;
  onSaveSnapshot?: (label?: string) => Promise<void>;
  onRestoreArchive?: (archive: Omit<StudioArchivePayload, 'format'>) => void;
  onExportMochi?: () => void;
  onImportMochi?: () => void;
  onOpenPublish?: () => void;
  onClosePublish?: () => void;
}

export interface StudioPlayView {
  objects: StudioObject[];
  title: string;
  environment?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  scriptCode?: string;
  onStop: () => void;
  onLog: (level: PlaytestLogLevel, message: string) => void;
}

export interface StudioViewportProps {
  view: EditorView;
  canvas: React.ReactNode;
  objects: StudioObject[];
  animation: StudioAnimationsApi;
  script: StudioScriptView;
  publish: StudioPublishView;
  /** Set while a play session owns the viewport; takes over every tab. */
  play?: StudioPlayView;
}

export const StudioViewport: React.FC<StudioViewportProps> = ({
  view,
  canvas,
  objects,
  animation,
  script,
  publish,
  play
}) => {
  const [splitScript, setSplitScript] = useState(false);

  const showBuilderCanvas =
    !play &&
    (view === 'builder' ||
      view === 'animation' ||
      (view === 'script' && splitScript));

  const scriptEditorPane = (
    <StudioScriptTab
      code={script.code}
      onCodeChange={script.onCodeChange}
      objects={objects}
      activeScriptTargetId={script.activeScriptTargetId}
      onSelectScriptTarget={script.onSelectScriptTarget}
      onObjectScriptChange={script.onObjectScriptChange}
      onToggleScriptEnabled={script.onToggleScriptEnabled}
      onRunTest={(codeOverride) => void script.runTest(codeOverride ?? script.code)}
      isTesting={script.isTesting}
      logs={script.logs}
      executionTimeMs={script.executionTimeMs}
      hasError={script.hasError}
      errorMessage={script.errorMessage}
      onClear={script.clearLogs}
      onBackToViewport={script.onBackToViewport}
      onCreateScript={script.onCreateScript}
      splitMode={splitScript}
      onToggleSplit={() => setSplitScript((prev) => !prev)}
    />
  );

  let overlay: React.ReactNode = null;
  if (play) {
    overlay = <StudioPlaytestStage {...play} />;
  } else if (view === 'script' && !splitScript) {
    overlay = scriptEditorPane;
  } else if (view === 'ui') {
    overlay = (
      <StudioUiEditor
        onApplyLuaUi={(code) => {
          const pattern = /-- \[BEGIN StudioStarterGui\][\s\S]*?-- \[END StudioStarterGui\]/;
          const next = pattern.test(script.code)
            ? script.code.replace(pattern, code)
            : `${script.code}\n\n${code}`;
          script.onCodeChange(next);
        }}
      />
    );
  } else if (view === 'analytics') {
    overlay = (
      <StudioAnalyticsPanel
        gameId={publish.gameId}
        gameSlug={publish.slug}
        gameTitle={publish.title}
        token={publish.token ?? null}
        onOpenPublish={publish.onOpenPublish}
      />
    );
  }

  const isPublishView = !play && view === 'publish';

  return (
    <div className="relative flex-1 flex flex-col min-h-0 min-w-0 w-full h-full">
      <div
        className={
          showBuilderCanvas
            ? 'flex-1 flex min-h-0 min-w-0 w-full h-full'
            : isPublishView
              ? 'absolute inset-0 invisible pointer-events-none flex min-h-0 min-w-0 w-full h-full'
              : 'hidden'
        }
      >
        {view === 'script' && splitScript && !play ? (
          <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full h-full">{canvas}</div>
        ) : (
          canvas
        )}
        {view === 'script' && splitScript && !play && (
          <div className="w-[48%] min-w-[340px] border-s border-studio-border flex flex-col min-h-0 h-full">
            {scriptEditorPane}
          </div>
        )}
        {view === 'animation' && !play && (
          <div className="w-[380px] shrink-0 border-s border-studio-border bg-studio-panel min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-hidden">
              <StudioAnimationEditor api={animation} objects={objects} />
            </div>
            <div className="shrink-0 max-h-[45%] overflow-y-auto">
              <StudioAnimationGraphPanel graph={animation.graph} clips={animation.clips} onChange={animation.setGraph} />
            </div>
          </div>
        )}
      </div>

      {overlay}

      {!play && view === 'publish' && (
        <StudioPublishPage
          projectId={publish.projectId}
          token={publish.token}
          title={publish.title}
          slug={publish.slug}
          versionNumber={publish.versionNumber}
          saveVersion={publish.saveVersion}
          gameVersion={publish.gameVersion}
          publishVersion={publish.publishVersion}
          publishedVersionId={publish.publishedVersionId}
          gameId={publish.gameId}
          changelog={publish.changelog}
          isDirty={publish.isDirty}
          description={publish.description}
          objects={objects}
          notice={publish.notice}
          error={publish.error}
          isPublishing={publish.isPublishing}
          progress={publish.progress}
          onTitleChange={publish.onTitleChange}
          onSlugChange={publish.onSlugChange}
          onVersionChange={publish.onVersionChange}
          onDescriptionChange={publish.onDescriptionChange}
          onChangelogChange={publish.onChangelogChange}
          onSubmit={publish.onSubmit}
          onCaptureThumbnail={publish.onCaptureThumbnail}
          onSaveDraftNow={publish.onSaveDraftNow}
          onSaveSnapshot={publish.onSaveSnapshot}
          onRestoreArchive={publish.onRestoreArchive}
          onExportMochi={publish.onExportMochi}
          onImportMochi={publish.onImportMochi}
          onClose={publish.onClosePublish}
        />
      )}
    </div>
  );
};
