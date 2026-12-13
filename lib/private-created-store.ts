import { accountHash, cloud, digest, owner, ownerScope } from './cloud-store';
import { privateCreatedId } from './private-created-gifts';
import { APIError } from './server-ai';

export type PrivateCreatedRow = {
  owner: string;
  client_id: string;
  metadata: string;
  image: string | null;
  audio: string | null;
  original_image: string | null;
  fingerprint: string;
  revision: number;
  created: number;
  updated: number;
  deleted: number;
};
export const privateCreatedColumns =
  'owner,client_id,metadata,image,audio,original_image,fingerprint,revision,created,updated,deleted';

/** Private media backup is available only to an explicitly connected native account. */
export async function privateBackupOwner(request: Request) {
  const hash = await accountHash(request);
  if (!hash) throw new APIError('Sign in to sync your gifts.', 401, 'signIn');
  const own = await owner(request);
  const connected = await cloud()
    .DB.prepare(
      'SELECT 1 FROM account_collections WHERE account_hash=? AND canonical_owner=?',
    )
    .bind(hash, own)
    .first();
  if (!connected)
    throw new APIError(
      'Connect this account before syncing.',
      409,
      'accountNotConnected',
    );
  return own;
}

/** Separate from gift generation and public sharing quotas; one import can hold 200 works. */
export async function privateBackupUploadLimit(request: Request, own: string) {
  const { DB } = cloud();
  const hour = Math.floor(Date.now() / 3600000);
  for (const [source, limit] of [
    ['owner:' + own, 400],
    ['ip:' + (request.headers.get('cf-connecting-ip') || 'local'), 1000],
  ] as const) {
    const id = await digest('private-created:' + source + ':' + hour);
    const result = await DB.prepare(
      'INSERT INTO upload_limits(id,count,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count',
    )
      .bind(id, (hour + 2) * 3600000)
      .first<{ count: number }>();
    if (!result || result.count > limit)
      throw new APIError('Please try syncing again later.', 429, 'uploadLimit');
  }
  await DB.prepare('DELETE FROM upload_limits WHERE expires < ?')
    .bind(Date.now())
    .run();
}

export async function findPrivateCreated(own: string, id: string) {
  return cloud()
    .DB.prepare(
      `SELECT ${privateCreatedColumns} FROM private_created_gifts WHERE client_id=? AND owner IN (SELECT value FROM json_each(?)) ORDER BY deleted DESC,updated DESC,revision DESC,owner=? DESC LIMIT 1`,
    )
    .bind(privateCreatedId(id), await ownerScope(own), own)
    .first<PrivateCreatedRow>();
}

export function privateCreatedProjection(row: PrivateCreatedRow) {
  return {
    ...(row.deleted ? {} : JSON.parse(row.metadata)),
    id: row.client_id,
    created: row.created,
    image: !row.deleted && !!row.image,
    audio: !row.deleted && !!row.audio,
    darumaOriginalImage: !row.deleted && !!row.original_image,
    revision: row.revision,
    fingerprint: row.fingerprint,
    updated: row.updated,
    deleted: !!row.deleted,
  };
}

/** Stable content fingerprints detect retries before allocating new R2 objects. */
export async function privateMediaKey(
  own: string,
  id: string,
  medium: string,
  file: Awaited<ReturnType<typeof import('./cloud-store').mediaFile>>,
) {
  if (!file) return null;
  const bytes = new Uint8Array(await file.file.arrayBuffer());
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (item) => item.toString(16).padStart(2, '0'),
  ).join('');
  return `private-created/${own}/${id}/${medium}/${hash}`;
}

export async function removePrivateCreated(
  own: string,
  target: { localId?: string; sharedId?: string },
) {
  if (!target.localId && !target.sharedId)
    throw new APIError('Invalid saved gift.');
  if (target.localId) privateCreatedId(target.localId);
  if (
    target.sharedId &&
    (typeof target.sharedId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(target.sharedId))
  )
    throw new APIError('Invalid saved gift.');
  const { DB, GIFTS } = cloud();
  const scope = await ownerScope(own);
  const { results } = await DB.prepare(
    `SELECT ${privateCreatedColumns} FROM private_created_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND (client_id=? OR json_extract(metadata,'$.sharedId')=?)`,
  )
    .bind(scope, target.localId || '', target.sharedId || '')
    .all<PrivateCreatedRow>();
  if (!results.length && target.localId) {
    // The gift may never have completed its first upload. Remember its deletion.
    await DB.prepare(
      "INSERT INTO private_created_gifts(owner,client_id,metadata,fingerprint,revision,created,updated,deleted) VALUES(?,?,'{}','',1,?,?,1) ON CONFLICT(owner,client_id) DO UPDATE SET deleted=1,updated=excluded.updated,revision=private_created_gifts.revision+1",
    )
      .bind(own, target.localId, Date.now(), Date.now())
      .run();
    return;
  }
  for (const row of results) {
    await DB.prepare(
      'UPDATE private_created_gifts SET deleted=1,updated=?,revision=revision+1 WHERE owner=? AND client_id=?',
    )
      .bind(Date.now(), row.owner, row.client_id)
      .run();
    const keys = [row.image, row.audio, row.original_image].filter(
      (key): key is string => !!key,
    );
    if (keys.length) await GIFTS.delete(keys);
    await DB.prepare(
      "UPDATE private_created_gifts SET metadata='{}',fingerprint='',image=NULL,audio=NULL,original_image=NULL WHERE owner=? AND client_id=? AND deleted=1",
    )
      .bind(row.owner, row.client_id)
      .run();
  }
}
