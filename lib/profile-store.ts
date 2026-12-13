import { cloud, owner, ownerScope, canonicalOwner } from './cloud-store';
import { randomToken, idPattern } from './keepsakes';
import {
  normalizeOwnProfile,
  safeOwnProfile,
  type OwnProfile,
} from './own-profile';
import { APIError } from './server-ai';
import { recipientProfileSeed } from './recipient-profile-seed';

function parsed(raw: string | null | undefined) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export async function readOwnProfile(own: string): Promise<OwnProfile | null> {
  const canonical = await canonicalOwner(own);
  const row = await cloud()
    .DB.prepare(
      'SELECT metadata FROM profiles WHERE owner IN (SELECT value FROM json_each(?)) ORDER BY CASE WHEN owner=? THEN 0 ELSE 1 END,updated DESC LIMIT 1',
    )
    .bind(await ownerScope(canonical), canonical)
    .first<{ metadata: string }>();
  return row
    ? safeOwnProfile(parsed(row.metadata)) || { name: '', socials: [] }
    : null;
}
export async function profileForRequest(request: Request) {
  return readOwnProfile(await owner(request));
}
export async function writeOwnProfile(own: string, raw: unknown) {
  const profile = normalizeOwnProfile(raw);
  await cloud()
    .DB.prepare(
      'INSERT INTO profiles (owner,metadata,updated) VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET metadata=excluded.metadata,updated=excluded.updated',
    )
    .bind(own, JSON.stringify(profile), Date.now())
    .run();
  return profile;
}
export async function seedOwnProfile(own: string, raw: unknown) {
  own = await canonicalOwner(own);
  const existing = await readOwnProfile(own);
  if (existing) return { profile: existing, profileSeeded: false };
  const profile = safeOwnProfile(raw) || { name: '', socials: [] };
  const inserted = await cloud()
    .DB.prepare(
      'INSERT INTO profiles (owner,metadata,updated) VALUES (?,?,?) ON CONFLICT(owner) DO NOTHING RETURNING owner',
    )
    .bind(own, JSON.stringify(profile), Date.now())
    .first();
  return { profile: (await readOwnProfile(own))!, profileSeeded: !!inserted };
}
type GiftBinding = {
  id?: string;
  owner: string;
  metadata: string;
  recipient_seed?: string | null;
  meeting_place?: string | null;
  encounter?: string | null;
};

async function connectEncounter(
  own: string,
  connection: string,
  peer: OwnProfile,
  preferred?: string | null,
) {
  const { DB } = cloud();
  const scope = await ownerScope(own);
  const existing = await DB.prepare(
    'SELECT id FROM encounters WHERE owner IN (SELECT value FROM json_each(?)) AND connection_id=? ORDER BY created,id LIMIT 1',
  )
    .bind(scope, connection)
    .first();
  if (existing) return;
  if (preferred) {
    const linked = await DB.prepare(
      'UPDATE encounters SET connection_id=? WHERE id=? AND owner IN (SELECT value FROM json_each(?)) AND connection_id IS NULL AND NOT EXISTS (SELECT 1 FROM encounters WHERE owner IN (SELECT value FROM json_each(?)) AND connection_id=?) RETURNING id',
    )
      .bind(connection, preferred, scope, scope, connection)
      .first();
    if (linked) return;
  }
  const inserted = await DB.prepare(
    'INSERT INTO encounters (id,owner,name,country,place,likes,notes,wish,photo,connection_id,created) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM encounters WHERE owner IN (SELECT value FROM json_each(?))) < 500 ON CONFLICT(owner,connection_id) DO NOTHING RETURNING id',
  )
    .bind(
      randomToken(16),
      own,
      peer.name,
      peer.homeCountry || '',
      '',
      peer.likes || '',
      '',
      peer.wish || '',
      null,
      connection,
      Date.now(),
      scope,
    )
    .first();
  if (
    !inserted &&
    !(await DB.prepare(
      'SELECT id FROM encounters WHERE owner IN (SELECT value FROM json_each(?)) AND connection_id=?',
    )
      .bind(scope, connection)
      .first())
  )
    throw new APIError('Collection is full.', 429);
}
/** Gift possession is the capability; both identities come exclusively from server records/auth. */
export async function bindGiftProfiles(own: string, gift: GiftBinding) {
  const senderOwner = await canonicalOwner(gift.owner);
  if (senderOwner === own)
    return { profile: await readOwnProfile(own), profileSeeded: false };
  const metadata = parsed(gift.metadata) || {};
  const recipient = await seedOwnProfile(
    own,
    recipientProfileSeed(parsed(gift.recipient_seed), metadata.name),
  );
  const sender = await seedOwnProfile(senderOwner, {
    name: metadata.giver,
    ...metadata.giverProfile,
    socials: metadata.giverSocials,
  });
  const owners = [own, senderOwner].sort();
  const { DB } = cloud();
  const senderScope = await ownerScope(senderOwner);
  const old = gift.encounter
    ? await DB.prepare(
        'SELECT place,connection_id FROM encounters WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
      )
        .bind(gift.encounter, senderScope)
        .first<{ place: string; connection_id: string | null }>()
    : null;
  let connection = await findProfileConnection(
    own,
    senderOwner,
    old?.connection_id,
  );
  if (!connection)
    await DB.prepare(
      'INSERT INTO profile_connections (id,owner_a,owner_b,place,created,updated) VALUES (?,?,?,?,?,?) ON CONFLICT(owner_a,owner_b) DO NOTHING',
    )
      .bind(
        randomToken(16),
        owners[0],
        owners[1],
        gift.meeting_place ?? old?.place ?? '',
        Date.now(),
        Date.now(),
      )
      .run();
  connection ||= await findProfileConnection(own, senderOwner);
  if (!connection) throw new Error('Connection unavailable');
  await connectEncounter(
    senderOwner,
    connection.id,
    recipient.profile,
    gift.encounter,
  );
  await connectEncounter(own, connection.id, sender.profile);
  if (gift.id && idPattern.test(gift.id)) {
    const person = await DB.prepare(
      'SELECT id FROM encounters WHERE owner IN (SELECT value FROM json_each(?)) AND connection_id=? ORDER BY created,id LIMIT 1',
    )
      .bind(senderScope, connection.id)
      .first<{ id: string }>();
    // The verified receipt establishes a durable association independent of a
    // recipient's private saved copy. Never replace a chosen encounter.
    if (person)
      await DB.prepare(
        'UPDATE shared_gifts SET encounter=? WHERE id=? AND owner IN (SELECT value FROM json_each(?)) AND encounter IS NULL',
      )
        .bind(person.id, gift.id, senderScope)
        .run();
  }
  return recipient;
}
/** Existing pairs stay intact; choose one proven pair deterministically for future gifts. */
export async function findProfileConnection(
  own: string,
  peer: string,
  preferred?: string | null,
) {
  const a = await ownerScope(await canonicalOwner(own));
  const b = await ownerScope(await canonicalOwner(peer));
  return cloud()
    .DB.prepare(
      'SELECT id FROM profile_connections WHERE (owner_a IN (SELECT value FROM json_each(?)) AND owner_b IN (SELECT value FROM json_each(?))) OR (owner_b IN (SELECT value FROM json_each(?)) AND owner_a IN (SELECT value FROM json_each(?))) ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END,created,id LIMIT 1',
    )
    .bind(a, b, a, b, preferred || '')
    .first<{ id: string }>();
}
export const canonicalOwnerSQL = (column: string) =>
  `COALESCE((SELECT canonical_owner FROM account_members WHERE browser_owner=${column}),${column})`;
export const encounterPeerOwnerSQL = `CASE WHEN ${canonicalOwnerSQL('c.owner_a')}=${canonicalOwnerSQL('e.owner')} THEN c.owner_b ELSE c.owner_a END`;
const preferredProfileOwnerSQL = (column: string) =>
  `(SELECT candidate.owner FROM profiles candidate LEFT JOIN account_members candidate_member ON candidate_member.browser_owner=candidate.owner WHERE candidate.owner=${canonicalOwnerSQL(column)} OR candidate_member.canonical_owner=${canonicalOwnerSQL(column)} ORDER BY CASE WHEN candidate.owner=candidate_member.canonical_owner THEN 0 ELSE 1 END,candidate.updated DESC,candidate.owner LIMIT 1)`;
export const encounterPeerJoinsSQL = `FROM encounters e LEFT JOIN profile_connections c ON c.id=e.connection_id AND (${canonicalOwnerSQL('c.owner_a')}=${canonicalOwnerSQL('e.owner')} OR ${canonicalOwnerSQL('c.owner_b')}=${canonicalOwnerSQL('e.owner')}) LEFT JOIN profiles p ON p.owner=${preferredProfileOwnerSQL(encounterPeerOwnerSQL)} LEFT JOIN profiles legacy_p ON legacy_p.owner=${encounterPeerOwnerSQL}`;
export const encounterProjectionSQL = `SELECT e.id,e.name,e.country,e.place,e.likes,e.notes,e.wish,e.photo,e.created,e.connection_id,c.place AS shared_place,COALESCE(p.metadata,legacy_p.metadata) AS peer_profile ${encounterPeerJoinsSQL} WHERE e.owner IN (SELECT value FROM json_each(?)) ORDER BY e.created DESC LIMIT 2000`;
export function projectEncounter(row: Record<string, unknown>) {
  const peer = row.connection_id
    ? safeOwnProfile(parsed(row.peer_profile as string | null))
    : null;
  return {
    id: row.id,
    created: row.created,
    notes: row.notes || '',
    linked: !!peer,
    name: peer ? peer.name : row.name,
    country: peer ? peer.homeCountry || '' : row.country,
    place: peer ? row.shared_place || '' : row.place,
    likes: peer ? peer.likes || '' : row.likes,
    wish: peer ? peer.wish || '' : row.wish || '',
    socials: peer?.socials || [],
    photo: peer ? !!peer.avatar : !!row.photo,
    ...(peer?.bio ? { bio: peer.bio } : {}),
    ...(peer?.avatar ? { avatar: peer.avatar } : {}),
  };
}
