import { cloud, canonicalOwner } from './cloud-store';
import { APIError } from './server-ai';

const canonical = (column: string) =>
  `COALESCE((SELECT canonical_owner FROM account_members WHERE browser_owner=${column}),${column})`;
const legacyRecipientFrom = `FROM received_gifts r WHERE r.source=? AND NOT EXISTS(SELECT 1 FROM shared_gifts g WHERE g.id=r.source AND ${canonical('g.owner')}=${canonical('r.owner')}) ORDER BY r.created,r.id LIMIT 1`;

export function giftAlreadyReceived() {
  return new APIError(
    'This gift has already been received.',
    409,
    'giftAlreadyReceived',
  );
}

/** Old private copies survive; the earliest proven receipt governs new claims. */
export async function giftClaimOwner(source: string) {
  const { DB } = cloud();
  const claim = await DB.prepare(
    'SELECT recipient_owner FROM gift_claims WHERE source=?',
  )
    .bind(source)
    .first<{ recipient_owner: string }>();
  if (claim) return claim.recipient_owner;
  const legacy = await DB.prepare('SELECT r.owner ' + legacyRecipientFrom)
    .bind(source)
    .first<{ owner: string }>();
  return legacy?.owner || null;
}

export async function assertGiftRecipientAvailable(
  source: string,
  own: string,
) {
  const claimed = await giftClaimOwner(source);
  if (claimed && (await canonicalOwner(claimed)) !== own)
    throw giftAlreadyReceived();
}

/** Only an explicit receipt request backfills historical claims; GETs stay read-only. */
export async function seedLegacyGiftClaim(source: string) {
  await cloud()
    .DB.prepare(
      'INSERT INTO gift_claims(source,recipient_owner,created) SELECT r.source,r.owner,r.created ' +
        legacyRecipientFrom +
        ' ON CONFLICT(source) DO NOTHING',
    )
    .bind(source)
    .run();
}

/** Run in the same D1 batch transaction as inserting the intended private copy. */
export function giftClaimStatement(source: string, own: string) {
  return cloud()
    .DB.prepare(
      'INSERT INTO gift_claims(source,recipient_owner,created) VALUES(?,COALESCE((SELECT r.owner ' +
        legacyRecipientFrom +
        '),?),?) ON CONFLICT(source) DO NOTHING',
    )
    .bind(source, source, own, Date.now());
}
