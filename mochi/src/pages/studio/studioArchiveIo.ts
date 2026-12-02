// Studio `.mochi` project archive import and export (Native Rust Tauri dialogs + Web Blob/File).

import {
  normalizeEnvironmentState,
  type EnvironmentState
} from '../../engine/environment/environmentTypes';
import { SKYBOX_PRESETS } from '../../engine/environment/skyboxPresets';
import {
  normalizeExperienceSettings,
  type ExperienceSettings
} from '../../engine/studio/experienceSettings';
import type { MochiAnimationClip } from '../../engine/animation/clip';
import type { AnimStateMachineDef } from '../../engine/animation/stateMachine';
import type { StudioObject } from '../../engine/studio/types';
import type { StudioLogLevel } from '../../components/studio/shell/useStudioSystemLog';
import {
  isTauri,
  openStudioFileNative,
  saveStudioFileNative
} from '../../native/tauriBridge';

export type LogFn = (level: StudioLogLevel, source: string, message: string) => void;

export interface StudioArchivePayload {
  format: 'mochi-studio-project-v1';
  title: string;
  slug: string;
  versionNumber: string;
  saveVersion?: number;
  gameVersion?: string;
  publishVersion?: string | null;
  publishedVersionId?: string | null;
  gameId?: string | null;
  description: string;
  objects: StudioObject[];
  scriptCode: string;
  environment: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  serverScripts?: unknown[];
  remoteEvents?: unknown[];
  animations?: MochiAnimationClip[];
  animationStateMachine?: AnimStateMachineDef | null;
  thumbnailUrl?: string;
}

export function slugifyProjectTitle(title: string): string {
  const clean = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || 'mochi-world';
}

export function formatProjectSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function exportStudioProjectFile(
  payload: Omit<StudioArchivePayload, 'format'>,
  log: LogFn
): Promise<boolean> {
  const archive: StudioArchivePayload = {
    format: 'mochi-studio-project-v1',
    ...payload
  };
  const json = JSON.stringify(archive, null, 2);
  const bytes = new TextEncoder().encode(json);
  const fileName = `${payload.slug || 'world'}.mochi`;

  if (isTauri()) {
    const saved = await saveStudioFileNative(fileName, 'mochi', bytes);
    if (saved) {
      log('success', 'File', `Exported project to ${saved}`);
      return true;
    }
    return false;
  }

  if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([bytes], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    log('success', 'File', `Downloaded ${fileName} (${bytes.byteLength} bytes)`);
    return true;
  }
  return false;
}

export function parseStudioArchiveJson(
  rawJson: string
): Omit<StudioArchivePayload, 'format'> | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<StudioArchivePayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.objects)) {
      return null;
    }
    const isValidSkybox = (id: string) => SKYBOX_PRESETS.some((p) => p.id === id);
    const gameVersion =
      typeof parsed.gameVersion === 'string' && parsed.gameVersion.trim()
        ? parsed.gameVersion.trim()
        : typeof parsed.versionNumber === 'string' && parsed.versionNumber.trim()
          ? parsed.versionNumber.trim()
          : '1.0.0';
    const saveVersion =
      typeof parsed.saveVersion === 'number' && Number.isFinite(parsed.saveVersion) && parsed.saveVersion >= 1
        ? Math.floor(parsed.saveVersion)
        : undefined;
    const publishVersion =
      parsed.publishVersion !== undefined
        ? typeof parsed.publishVersion === 'string' && parsed.publishVersion.trim()
          ? parsed.publishVersion.trim()
          : null
        : undefined;
    const publishedVersionId =
      parsed.publishedVersionId !== undefined
        ? typeof parsed.publishedVersionId === 'string' && parsed.publishedVersionId.trim()
          ? parsed.publishedVersionId.trim()
          : null
        : undefined;
    const gameId =
      parsed.gameId !== undefined
        ? typeof parsed.gameId === 'string' && parsed.gameId.trim()
          ? parsed.gameId.trim()
          : null
        : undefined;
    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Imported World',
      slug: typeof parsed.slug === 'string' && parsed.slug.trim() ? parsed.slug.trim() : 'imported-world',
      versionNumber: gameVersion,
      gameVersion,
      ...(saveVersion !== undefined ? { saveVersion } : {}),
      ...(publishVersion !== undefined ? { publishVersion } : {}),
      ...(publishedVersionId !== undefined ? { publishedVersionId } : {}),
      ...(gameId !== undefined ? { gameId } : {}),
      description: typeof parsed.description === 'string' ? parsed.description : '',
      objects: parsed.objects,
      scriptCode: typeof parsed.scriptCode === 'string' ? parsed.scriptCode : '',
      environment: normalizeEnvironmentState(parsed.environment, isValidSkybox),
      experienceSettings: parsed.experienceSettings
        ? normalizeExperienceSettings(parsed.experienceSettings)
        : undefined,
      serverScripts: Array.isArray(parsed.serverScripts) ? parsed.serverScripts : undefined,
      remoteEvents: Array.isArray(parsed.remoteEvents) ? parsed.remoteEvents : undefined,
      animations: Array.isArray(parsed.animations) ? parsed.animations : undefined,
      animationStateMachine: parsed.animationStateMachine ?? undefined,
      thumbnailUrl: typeof parsed.thumbnailUrl === 'string' && parsed.thumbnailUrl.startsWith('data:image/')
        ? parsed.thumbnailUrl
        : undefined
    };
  } catch {
    return null;
  }
}

export async function importStudioProjectFile(
  onApply: (loaded: Omit<StudioArchivePayload, 'format'>) => void,
  log: LogFn
): Promise<boolean> {
  if (isTauri()) {
    const opened = await openStudioFileNative(['mochi', 'json']);
    if (!opened) return false;
    const text = new TextDecoder().decode(opened.bytes);
    const parsed = parseStudioArchiveJson(text);
    if (!parsed) {
      log('error', 'File', `Invalid .mochi project file: ${opened.fileName}`);
      return false;
    }
    onApply(parsed);
    log('success', 'File', `Imported ${opened.fileName} (${parsed.objects.length} objects)`);
    return true;
  }

  if (typeof document === 'undefined') return false;
  return new Promise<boolean>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mochi,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(false);
        return;
      }
      const text = await file.text();
      const parsed = parseStudioArchiveJson(text);
      if (!parsed) {
        log('error', 'File', `Invalid .mochi project file: ${file.name}`);
        resolve(false);
        return;
      }
      onApply(parsed);
      log('success', 'File', `Imported ${file.name} (${parsed.objects.length} objects)`);
      resolve(true);
    };
    input.click();
  });
}
