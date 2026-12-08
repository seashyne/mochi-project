// Hono Router for Mochi Studio Project Drafts Endpoints

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import { inspectManifest } from '../services/manifestValidation';
import { validateServerManifest } from '../services/serverScriptValidation';
import { collectObjectAssetRefs, formatRefFailure } from '../services/objectAssetRefs';
import { isValidAccessId, resolveAccessKey } from '../services/assetAccessKeys';
import { findAccessKey } from '../services/assetAccessKeysDb';
import { listGrantsForFile } from '../services/assetAccessDb';
import { IMMUTABLE_CACHE_CONTROL } from '../services/assetPipeline';
import { sha256Hex } from '../services/sha256';
import {
  hasUnsafeNestedKeys,
  isSafePlainObject,
  normalizeExperienceSettings
} from '../services/experienceSettingsValidation';
import {
  SaveDraftRequest,
  StudioDraftRecord,
  saveStudioDraft,
  findStudioDraftById,
  listStudioDraftsByCreator,
  deleteStudioDraft
} from '../services/draftDb';
import { findFileById } from '../services/fileDb';
import { findCollaborator } from '../services/studioCollabDb';
import { canEditDraftRecord, canEditGroupProject, getGroupMemberRole } from '../services/groupStudioDb';
import {
  cleanOptionalDraftString,
  hydrateDraftManifest,
  validateOptionalDraftStringFields
} from './draftsHelpers';

export const draftsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// Small manifests stay inline in D1; larger ones move to content-addressed R2
// objects so D1 rows stay small while drafts still hold thousands of objects.
const MAX_INLINE_MANIFEST_BYTES = 64 * 1024;
const MAX_DRAFT_MANIFEST_BYTES = 16 * 1024 * 1024;

// POST / - Save or update draft project
draftsRouter.post('/', authMiddleware, async (c) => {
  try {
    const user = c.get('user');
    if (!user) return c.json({ error: 'Unauthorized' }, 401);

    const body = (await c.req.json().catch(() => null)) as SaveDraftRequest | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }
    if (typeof body.title !== 'string' || !body.title.trim()) {
      return c.json({ error: 'Draft title is required' }, 400);
    }
    if (!body.manifestJson || typeof body.manifestJson !== 'string') {
      return c.json({ error: 'manifestJson must be a valid JSON string' }, 400);
    }
    const fieldError = validateOptionalDraftStringFields(body as unknown as Record<string, unknown>);
    if (fieldError) {
      return c.json({ error: fieldError }, 400);
    }

    if (new TextEncoder().encode(body.manifestJson).length > MAX_DRAFT_MANIFEST_BYTES) {
      return c.json({ error: 'Draft manifest exceeds 16MB ceiling' }, 400);
    }

    const inspection = inspectManifest(body.manifestJson, MAX_DRAFT_MANIFEST_BYTES);
    if (!inspection.valid) {
      return c.json(
        {
          error: 'Invalid draft manifest',
          details: inspection.errors,
          manifestVersion: inspection.manifestVersion
        },
        400
      );
    }

    let parsedManifest: unknown = null;
    try {
      parsedManifest = JSON.parse(body.manifestJson);
    } catch {
      parsedManifest = null;
    }
    const serverCheck = validateServerManifest(parsedManifest);
    if (serverCheck.errors.length > 0) {
      return c.json(
        { error: 'Invalid server script manifest', details: serverCheck.errors },
        400
      );
    }

    if (body.experienceSettings !== undefined) {
      if (!isSafePlainObject(body.experienceSettings) || hasUnsafeNestedKeys(body.experienceSettings)) {
        return c.json({ error: 'Invalid experienceSettings payload' }, 400);
      }
    }

    let effectiveManifestJson = body.manifestJson;
    if (
      isSafePlainObject(parsedManifest) &&
      (body.experienceSettings !== undefined || 'experienceSettings' in parsedManifest)
    ) {
      const existingExp = isSafePlainObject(parsedManifest.experienceSettings)
        ? parsedManifest.experienceSettings
        : undefined;
      parsedManifest.experienceSettings = normalizeExperienceSettings(
        body.experienceSettings ?? parsedManifest.experienceSettings,
        existingExp
      );
      effectiveManifestJson = JSON.stringify(parsedManifest);
    }

    // Upload-before-use gate: every referenced access id must resolve to a
    // ready, readable upload owned by (or shared with) this creator.
    const assetRefs = collectObjectAssetRefs(parsedManifest);
    if (assetRefs.length > 0) {
      const failures: string[] = [];
      const nowIso = new Date().toISOString();
      for (const ref of assetRefs) {
        const key = isValidAccessId(ref.accessId)
          ? await findAccessKey(c.env.DB, ref.accessId)
          : null;
        const file = key ? await findFileById(c.env.DB, key.fileId) : null;
        const grants = file ? await listGrantsForFile(c.env.DB, file.id) : [];
        const result = resolveAccessKey(
          key,
          file ? { ownerId: file.ownerId, visibility: file.visibility } : null,
          { userId: user.id, role: user.role },
          grants,
          nowIso
        );
        if (!result.ok) failures.push(formatRefFailure(ref, result.reason));
      }
      if (failures.length > 0) {
        return c.json(
          { error: 'Assets must be uploaded before they can be used', details: failures },
          400
        );
      }
    }

    const draftId = cleanOptionalDraftString(body.id) || crypto.randomUUID();
    const existing = await findStudioDraftById(c.env.DB, draftId);
    const reqGroupId = cleanOptionalDraftString(body.groupId);
    if (!existing && reqGroupId && !(await canEditGroupProject(c.env.DB, reqGroupId, user.id))) {
      return c.json({ error: 'Forbidden: Only group owners or developers can create group drafts' }, 403);
    }
    if (existing && !(await canEditDraftRecord(c.env.DB, existing, user, await findCollaborator(c.env.DB, draftId, user.id)))) {
      return c.json({ error: 'Forbidden: You cannot write this draft' }, 403);
    }

    const manifestBytes = new TextEncoder().encode(effectiveManifestJson);
    let storedManifest = effectiveManifestJson;
    let manifestKey: string | null = null;
    let manifestHash: string | null = null;
    let manifestSize: number | null = null;

    if (manifestBytes.length > MAX_INLINE_MANIFEST_BYTES) {
      const bucket = c.env.ASSETS as R2Bucket | undefined;
      if (!bucket || typeof bucket.put !== 'function') {
        return c.json(
          { error: 'R2 storage is not configured for large draft manifests' },
          503
        );
      }
      manifestHash = sha256Hex(manifestBytes);
      manifestKey = `drafts/sha256/${manifestHash}`;
      manifestSize = manifestBytes.length;
      await bucket.put(manifestKey, effectiveManifestJson, {
        httpMetadata: {
          contentType: 'application/json',
          cacheControl: IMMUTABLE_CACHE_CONTROL
        }
      });
      storedManifest = '';
    }

    const requestedSave =
      typeof body.saveVersion === 'number' && Number.isInteger(body.saveVersion) && body.saveVersion > 0
        ? body.saveVersion
        : 0;
    const saveVersion = existing
      ? Math.max(existing.saveVersion + 1, requestedSave)
      : Math.max(1, requestedSave);
    const reqGameVersion = cleanOptionalDraftString(body.gameVersion);
    const reqVersionNumber = cleanOptionalDraftString(body.versionNumber);
    const gameVersion =
      reqGameVersion ||
      reqVersionNumber ||
      existing?.gameVersion ||
      existing?.versionNumber ||
      '0.1.0';
    const versionNumber = reqVersionNumber || gameVersion;
    const publishVersion =
      cleanOptionalDraftString(body.publishVersion) || existing?.publishVersion || null;
    const publishedVersionId =
      cleanOptionalDraftString(body.publishedVersionId) || existing?.publishedVersionId || null;

    const now = new Date().toISOString();
    const record: StudioDraftRecord = {
      id: draftId,
      creatorId: existing?.creatorId || user.id,
      groupId: reqGroupId || existing?.groupId || null,
      gameId: cleanOptionalDraftString(body.gameId) || existing?.gameId || null,
      title: body.title.trim(),
      description: cleanOptionalDraftString(body.description),
      slug: cleanOptionalDraftString(body.slug),
      manifestJson: storedManifest,
      manifestKey,
      manifestHash,
      manifestSize,
      versionNumber,
      saveVersion,
      gameVersion,
      publishVersion,
      publishedVersionId,
      isAutosave: Boolean(body.isAutosave),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };

    const saved = await saveStudioDraft(c.env.DB, record);
    return c.json(
      { draft: { ...saved, manifestJson: effectiveManifestJson } },
      existing ? 200 : 201
    );
  } catch (err) {
    return c.json({ error: `Failed to save draft: ${(err as Error).message}` }, 500);
  }
});

// GET /mine - List all drafts belonging to current creator
draftsRouter.get('/mine', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const drafts = await listStudioDraftsByCreator(c.env.DB, user.id);
  return c.json({ drafts, total: drafts.length }, 200);
});

// GET /:id - Fetch draft details by ID
draftsRouter.get('/:id', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const id = c.req.param('id');
  if (!id) return c.json({ error: 'Draft ID is required' }, 400);

  const draft = await findStudioDraftById(c.env.DB, id);
  if (!draft) return c.json({ error: 'Draft not found' }, 404);

  if (draft.creatorId !== user.id && user.role !== 'admin') {
    const granted = await findCollaborator(c.env.DB, id, user.id);
    const groupRole = draft.groupId ? await getGroupMemberRole(c.env.DB, draft.groupId, user.id) : null;
    if (!granted && groupRole !== 'owner' && groupRole !== 'developer') {
      return c.json({ error: 'Forbidden: You do not have access to this draft' }, 403);
    }
  }

  return c.json({ draft: await hydrateDraftManifest(c.env, draft) }, 200);
});

// DELETE /:id - Delete draft project
draftsRouter.delete('/:id', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const id = c.req.param('id');
  if (!id) return c.json({ error: 'Draft ID is required' }, 400);

  const draft = await findStudioDraftById(c.env.DB, id);
  if (!draft) return c.json({ error: 'Draft not found' }, 404);

  if (draft.creatorId !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Forbidden: You do not own this draft' }, 403);
  }

  const success = await deleteStudioDraft(c.env.DB, id, user.id);
  return c.json({ success, deletedId: id }, 200);
});
