import {
  boundedForm,
  cloud,
  digest,
  field,
  mediaFile,
  ownerScope,
} from '@/lib/cloud-store';
import { APIError, body, failure, json } from '@/lib/server-ai';
import { privateCreatedMetadata } from '@/lib/private-created-gifts';
import {
  findPrivateCreated,
  privateCreatedColumns,
  privateCreatedProjection,
  privateMediaKey,
  privateBackupOwner,
  privateBackupUploadLimit,
  removePrivateCreated,
  type PrivateCreatedRow,
} from '@/lib/private-created-store';
import { hasGiftMedia } from '@/lib/gift-media';
import { resolveGiftType } from '@/lib/gift-types';
import { DARUMA_MAX_IMAGE_BYTES } from '@/lib/daruma';
import { randomToken } from '@/lib/keepsakes';
import { recordAppEvent } from '@/lib/app-event-log';

export async function GET(request: Request) {
  try {
    const own = await privateBackupOwner(request);
    const { results } = await cloud()
      .DB.prepare(
        `SELECT ${privateCreatedColumns} FROM private_created_gifts WHERE owner IN (SELECT value FROM json_each(?)) ORDER BY deleted DESC,updated DESC,revision DESC,owner=? DESC LIMIT 2000`,
      )
      .bind(await ownerScope(own), own)
      .all<PrivateCreatedRow>();
    const seen = new Set<string>();
    return json({
      gifts: results
        .filter((row) => {
          if (seen.has(row.client_id)) return false;
          seen.add(row.client_id);
          return true;
        })
        .map(privateCreatedProjection),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const uploaded: string[] = [];
  let own: string | undefined;
  const started = Date.now();
  try {
    own = await privateBackupOwner(request);
    const form = await boundedForm(request, 34 * 1024 * 1024);
    let metadata;
    try {
      metadata = privateCreatedMetadata(
        JSON.parse(field(form, 'gift', 160000, true)),
      );
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw new APIError('Invalid saved gift.');
    }
    const previous = await findPrivateCreated(own, metadata.id);
    if (previous?.deleted)
      throw new APIError('This gift was removed.', 410, 'removedGift');
    const image = await mediaFile(form, 'image', 'image');
    const audio = await mediaFile(form, 'audio', 'audio');
    const original = await mediaFile(form, 'darumaOriginalImage', 'image');
    if (
      original &&
      (resolveGiftType(metadata.input.country, metadata.input.giftType) !==
        'daruma' ||
        original.file.size > DARUMA_MAX_IMAGE_BYTES)
    )
      throw new APIError('Invalid original daruma image.');
    if (metadata.daruma && !original)
      throw new APIError('The original daruma image is required.');
    if (
      !hasGiftMedia({
        ...metadata.input,
        design: metadata.design,
        image: !!image,
        audio: !!audio,
      })
    )
      throw new APIError('Finish the gift before saving.');
    const imageContent = await privateMediaKey(
      own,
      metadata.id,
      'image',
      image,
    );
    const audioContent = await privateMediaKey(
      own,
      metadata.id,
      'audio',
      audio,
    );
    const originalContent = await privateMediaKey(
      own,
      metadata.id,
      'original',
      original,
    );
    const serialized = JSON.stringify(metadata);
    const fingerprint = await digest(
      JSON.stringify([serialized, imageContent, audioContent, originalContent]),
    );
    if (previous?.owner === own && previous.fingerprint === fingerprint)
      return json({ gift: privateCreatedProjection(previous) });
    await privateBackupUploadLimit(request, own);
    const { DB, GIFTS } = cloud();
    if (!previous) {
      const count = await DB.prepare(
        'SELECT count(DISTINCT client_id) AS n FROM private_created_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND deleted=0',
      )
        .bind(await ownerScope(own))
        .first<{ n: number }>();
      if ((count?.n || 0) >= 200)
        throw new APIError('Gift collection is full.', 429, 'uploadLimit');
    }
    // A request owns its immutable object keys. Concurrent retries can safely
    // remove their uncommitted objects without deleting a winner's artwork.
    const suffix = randomToken(16);
    const imageKey = imageContent ? imageContent + '/' + suffix : null;
    const audioKey = audioContent ? audioContent + '/' + suffix : null;
    const originalKey = originalContent ? originalContent + '/' + suffix : null;
    for (const [file, key] of [
      [image, imageKey],
      [audio, audioKey],
      [original, originalKey],
    ] as const)
      if (file && key) {
        uploaded.push(key);
        await GIFTS.put(key, file.file, {
          httpMetadata: { contentType: file.type },
        });
      }
    const canonical =
      previous?.owner === own
        ? previous
        : await DB.prepare(
            `SELECT ${privateCreatedColumns} FROM private_created_gifts WHERE owner=? AND client_id=?`,
          )
            .bind(own, metadata.id)
            .first<PrivateCreatedRow>();
    if (canonical?.fingerprint === fingerprint && !canonical.deleted) {
      await GIFTS.delete(uploaded);
      uploaded.length = 0;
      return json({ gift: privateCreatedProjection(canonical) });
    }
    const revision =
      Math.max(previous?.revision || 0, canonical?.revision || 0) + 1;
    const saved = await DB.prepare(
      `INSERT INTO private_created_gifts(owner,client_id,metadata,image,audio,original_image,fingerprint,revision,created,updated,deleted) SELECT ?,?,?,?,?,?,?,?,?,?,0 WHERE NOT EXISTS(SELECT 1 FROM private_created_gifts WHERE client_id=? AND owner IN (SELECT value FROM json_each(?)) AND deleted=1) AND (EXISTS(SELECT 1 FROM private_created_gifts WHERE client_id=? AND owner IN (SELECT value FROM json_each(?)) AND deleted=0) OR (SELECT count(DISTINCT client_id) FROM private_created_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND deleted=0)<200) ON CONFLICT(owner,client_id) DO UPDATE SET metadata=excluded.metadata,image=excluded.image,audio=excluded.audio,original_image=excluded.original_image,fingerprint=excluded.fingerprint,revision=excluded.revision,updated=excluded.updated WHERE private_created_gifts.deleted=0 AND private_created_gifts.revision=? RETURNING ${privateCreatedColumns}`,
    )
      .bind(
        own,
        metadata.id,
        serialized,
        imageKey,
        audioKey,
        originalKey,
        fingerprint,
        revision,
        metadata.created,
        Math.max(Date.now(), (previous?.updated || 0) + 1),
        metadata.id,
        await ownerScope(own),
        metadata.id,
        await ownerScope(own),
        await ownerScope(own),
        canonical?.revision || 0,
      )
      .first<PrivateCreatedRow>();
    if (!saved) {
      const winner = await findPrivateCreated(own, metadata.id);
      if (winner?.deleted)
        throw new APIError('This gift was removed.', 410, 'removedGift');
      if (winner?.fingerprint === fingerprint) {
        await GIFTS.delete(uploaded);
        uploaded.length = 0;
        return json({ gift: privateCreatedProjection(winner) });
      }
      if (!winner)
        throw new APIError('Gift collection is full.', 429, 'uploadLimit');
      throw new APIError(
        'The saved gift changed. Please sync again.',
        409,
        'backupConflict',
      );
    }
    // Remove superseded objects only after committing their replacement.
    if (canonical) {
      const oldKeys = [
        canonical.image,
        canonical.audio,
        canonical.original_image,
      ].filter(
        (key): key is string =>
          !!key && ![imageKey, audioKey, originalKey].includes(key),
      );
      if (oldKeys.length) await GIFTS.delete(oldKeys).catch(() => {});
    }
    await recordAppEvent(request, 'created_backup_saved', {
      status: previous ? 200 : 201,
      owner: own,
      durationMs: Date.now() - started,
    });
    return json(
      { gift: privateCreatedProjection(saved) },
      previous ? 200 : 201,
    );
  } catch (error) {
    // Never remove a key committed by a concurrent identical retry.
    if (uploaded.length) {
      const { DB, GIFTS } = cloud();
      for (const key of uploaded) {
        const referenced = await DB.prepare(
          'SELECT 1 FROM private_created_gifts WHERE image=? OR audio=? OR original_image=? LIMIT 1',
        )
          .bind(key, key, key)
          .first()
          .catch(() => true);
        if (!referenced) await GIFTS.delete(key).catch(() => {});
      }
    }
    await recordAppEvent(request, 'created_backup_failed', {
      status: error instanceof APIError ? error.status : 500,
      code: error instanceof APIError ? error.code : 'storage',
      owner: own,
      durationMs: Date.now() - started,
    });
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  let own: string | undefined;
  try {
    own = await privateBackupOwner(request);
    const target = await body(request, 1024);
    if (!target || typeof target !== 'object' || Array.isArray(target))
      throw new APIError('Invalid saved gift.');
    await removePrivateCreated(own, {
      localId: target.localId,
      sharedId: target.sharedId,
    });
    await recordAppEvent(request, 'created_backup_deleted', {
      status: 200,
      owner: own,
    });
    return json({ ok: true });
  } catch (error) {
    await recordAppEvent(request, 'created_backup_failed', {
      status: error instanceof APIError ? error.status : 500,
      code: error instanceof APIError ? error.code : 'storage',
      owner: own,
    });
    return failure(error);
  }
}
