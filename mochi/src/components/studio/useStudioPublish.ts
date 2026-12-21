// Studio publish workflow: builds the (possibly chunked) manifest, creates the
// game record, publishes the version, and exposes progress/notice state.

import { useCallback, useState } from 'react';
import { GameDetail, GameSummary } from '../../api/types';
import { gamesApi } from '../../api/games';
import { assetsApi } from '../../api/assets';
import { resolvePlayerExternalUrl } from '../../routes/studioRouting';
import { buildPublishManifest } from '../../engine/package/publishWorld';
import { StudioObject } from '../../engine/studio/types';
import { RemoteEventDef, ServerScript } from '../../engine/scripting/serverManifest';
import type { AnimStateMachineDef } from '../../engine/animation/stateMachine';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import type { ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { MochiAnimationClip } from '../../engine/animation/clip';
import { TranslationDictionary } from '../../i18n/types';

export interface StudioPublishInput {
  title: string;
  slug: string;
  versionNumber: string;
  gameVersion?: string;
  saveVersion?: number;
  gameId?: string | null;
  groupId?: string | null;
  draftId?: string | null;
  changelog?: string;
  description: string;
  thumbnailUrl?: string | null;
  thumbnailDataUrl?: string | null;
  previewVideoUrl?: string | null;
  objects: StudioObject[];
  scriptCode: string;
  serverScripts?: ServerScript[];
  remoteEvents?: RemoteEventDef[];
  animations?: MochiAnimationClip[];
  animationStateMachine?: AnimStateMachineDef | null;
  environment?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  onGameCreated?: (gameId: string) => void;
  token: string;
  userId: string;
}

export interface StudioPublishResult {
  gameId: string;
  publishVersion: string;
  publishedVersionId: string | null;
  game: GameSummary;
}

async function uploadThumbnailDataUrl(
  dataUrl: string | null | undefined,
  slug: string,
  token: string
): Promise<string | undefined> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return undefined;
  try {
    const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);
    if (!match) return undefined;
    const contentType = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
    const uploaded = await assetsApi.uploadBlob(new Blob([bytes], { type: contentType }), {
      filename: `${slug}-cover.${ext}`,
      contentType,
      token
    });
    return uploaded.publicUrl || undefined;
  } catch {
    return undefined;
  }
}

export function useStudioPublish(
  t: TranslationDictionary,
  onGamePublished: (game: GameSummary) => void
) {
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<string | null>(null);

  const publish = useCallback(
    async (input: StudioPublishInput): Promise<StudioPublishResult | null> => {
      setPublishError(null);
      setPublishNotice(null);
      setPublishProgress(null);
      setIsPublishing(true);
      const version = (input.gameVersion ?? input.versionNumber).trim() || '1.0.0';
      const cleanSlug =
        input.slug.trim() ||
        input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') ||
        'mochi-world';
      try {
        const manifestJson = await buildPublishManifest({
          title: input.title.trim(),
          version,
          saveVersion: input.saveVersion,
          gameVersion: version,
          objects: input.objects,
          scriptCode: input.scriptCode,
          serverScripts: input.serverScripts,
          remoteEvents: input.remoteEvents,
          animations: input.animations,
          animationStateMachine: input.animationStateMachine ?? undefined,
          environment: input.environment,
          experienceSettings: input.experienceSettings,
          token: input.token,
          onProgress: (stage, completed, total) => {
            setPublishProgress(
              stage === 'uploading-index'
                ? `${t.studio.uploadProgress} (index)`
                : `${t.studio.uploadProgress} ${completed}/${total}`
            );
          }
        });
        const playability = input.experienceSettings?.playability;
        const maxPlayers = input.experienceSettings?.maxPlayers;
        const genre = input.experienceSettings?.genre;
        const allowPrivateServers = input.experienceSettings?.allowPrivateServers;
        const existingGameId = input.gameId?.trim() || null;
        const resolvedThumbnailUrl =
          input.thumbnailUrl?.trim() ||
          (await uploadThumbnailDataUrl(input.thumbnailDataUrl, cleanSlug, input.token));
        const previewVideoUrl = input.previewVideoUrl !== undefined
          ? (input.previewVideoUrl?.trim() || null)
          : undefined;

        let targetGameId = existingGameId;
        let createdGame: GameDetail | null = null;
        if (!targetGameId) {
          const created = await gamesApi.create(
            {
              title: input.title.trim(),
              slug: cleanSlug,
              description: input.description.trim() || undefined,
              ...(resolvedThumbnailUrl ? { thumbnailUrl: resolvedThumbnailUrl } : {}),
              ...(previewVideoUrl ? { previewVideoUrl } : {}),
              ...(input.groupId ? { groupId: input.groupId } : {}),
              playability,
              maxPlayers,
              genre,
              allowPrivateServers
            },
            input.token
          );
          createdGame = created.game;
          targetGameId = created.game.id;
          input.onGameCreated?.(created.game.id);
        }
        const gameSlug = createdGame?.slug || cleanSlug;
        const externalPlayUrl = resolvePlayerExternalUrl(targetGameId);
        const bundleUrl = externalPlayUrl.startsWith('http')
          ? externalPlayUrl
          : `https://tonnam.online/play/${targetGameId}`;
        const pubVer = await gamesApi.publish(
          targetGameId,
          {
            versionNumber: version,
            changelog: input.changelog?.trim() || `Release v${version}`,
            bundleUrl,
            manifestJson,
            title: input.title.trim(),
            description: input.description.trim() || undefined,
            ...(resolvedThumbnailUrl ? { thumbnailUrl: resolvedThumbnailUrl } : {}),
            ...(previewVideoUrl !== undefined ? { previewVideoUrl } : {}),
            playability,
            maxPlayers,
            genre,
            allowPrivateServers,
            ...(input.draftId?.trim() ? { draftId: input.draftId.trim() } : {})
          },
          input.token
        );
        const resolvedGame = pubVer.game ?? createdGame;
        const publishedGame: GameSummary = {
          id: resolvedGame?.id ?? targetGameId,
          numericId: resolvedGame?.numericId ?? (/^\d+$/.test(targetGameId) ? Number(targetGameId) : undefined),
          slug: resolvedGame?.slug ?? gameSlug,
          title: resolvedGame?.title ?? input.title.trim(),
          description: resolvedGame?.description ?? (input.description.trim() || null),
          creatorId: resolvedGame?.creatorId ?? input.userId,
          thumbnailUrl: resolvedGame?.thumbnailUrl ?? resolvedThumbnailUrl ?? null,
          previewVideoUrl: resolvedGame?.previewVideoUrl ?? (previewVideoUrl ?? null),
          status: 'published',
          playCount: resolvedGame?.playCount ?? 0,
          playability: resolvedGame?.playability ?? playability,
          maxPlayers: resolvedGame?.maxPlayers ?? maxPlayers,
          genre: resolvedGame?.genre ?? genre,
          allowPrivateServers: resolvedGame?.allowPrivateServers ?? allowPrivateServers,
          createdAt: resolvedGame?.createdAt ?? pubVer.version.createdAt ?? new Date().toISOString(),
          updatedAt: pubVer.version.createdAt || new Date().toISOString(),
          currentVersion: `v${version}`
        };
        onGamePublished(publishedGame);
        setPublishNotice(
          `${t.studio.publishedNotice}: "${publishedGame.title}" (${publishedGame.currentVersion})`
        );
        return {
          gameId: publishedGame.id,
          publishVersion: version,
          publishedVersionId: pubVer.version?.id ?? null,
          game: publishedGame
        };
      } catch (err) {
        setPublishError(err instanceof Error ? err.message : 'Publishing failed');
        return null;
      } finally {
        setIsPublishing(false);
        setPublishProgress(null);
      }
    },
    [t, onGamePublished]
  );

  return {
    publishNotice,
    publishError,
    setPublishError,
    isPublishing,
    publishProgress,
    publish
  };
}
