import {
  cloud,
  owner,
  ownerScope,
  canonicalOwner,
  validId,
  uploadLimit,
} from '@/lib/cloud-store';
import { body, json, failure, APIError } from '@/lib/server-ai';
import { randomToken } from '@/lib/keepsakes';
import { bindGiftProfiles, readOwnProfile } from '@/lib/profile-store';
import {
  privateReceiptMetadata,
  receiptLanguage,
} from '@/lib/receipt-language';
import {
  assertGiftRecipientAvailable,
  giftAlreadyReceived,
  giftClaimStatement,
  seedLegacyGiftClaim,
} from '@/lib/gift-recipient-claim';
type Row = {
  id: string;
  metadata: string;
  image: string | null;
  audio: string | null;
  created: number;
};
export async function GET(request: Request) {
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const requestedSource = new URL(request.url).searchParams.get('giftId');
    if (requestedSource !== null) {
      const source = validId(requestedSource);
      const existing = await cloud()
        .DB.prepare(
          'SELECT id,metadata FROM received_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND source=? ORDER BY created,id LIMIT 1',
        )
        .bind(scope, source)
        .first<{ id: string; metadata: string }>();
      if (existing)
        return json({
          id: existing.id,
          profile: await readOwnProfile(own),
          ...(receiptLanguage(existing.metadata)
            ? { recipientSpokenLanguage: receiptLanguage(existing.metadata) }
            : {}),
        });
      const gift = await cloud()
        .DB.prepare('SELECT owner FROM shared_gifts WHERE id=?')
        .bind(source)
        .first<{ owner: string }>();
      if (!gift)
        throw new APIError('This gift is unavailable.', 404, 'notFound');
      if ((await canonicalOwner(gift.owner)) === own)
        return json({
          ownGift: true,
          source,
          profile: await readOwnProfile(own),
        });
      await assertGiftRecipientAvailable(source, own);
      return json({ canReceive: true, profile: await readOwnProfile(own) });
    }
    const { results } = await cloud()
      .DB.prepare(
        'SELECT id,metadata,image,audio,created FROM received_gifts WHERE owner IN (SELECT value FROM json_each(?)) ORDER BY created DESC LIMIT 2000',
      )
      .bind(scope)
      .all<Row>();
    return json({
      gifts: results.map((r) => ({
        ...JSON.parse(r.metadata),
        id: r.id,
        image: !!r.image,
        audio: !!r.audio,
        created: r.created,
      })),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  const uploaded: string[] = [];
  try {
    const own = await owner(request),
      scope = await ownerScope(own),
      data = await body(request, 1000);
    const source = validId(typeof data.giftId === 'string' ? data.giftId : '');
    const { DB, GIFTS } = cloud();
    const gift = await DB.prepare(
      'SELECT owner,metadata,image,audio,encounter,recipient_seed,meeting_place FROM shared_gifts WHERE id=?',
    )
      .bind(source)
      .first<
        Row & {
          owner: string;
          encounter: string | null;
          recipient_seed: string | null;
          meeting_place: string | null;
        }
      >();
    const existing = await DB.prepare(
      'SELECT id,metadata,sender_owner FROM received_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND source=? ORDER BY created,id LIMIT 1',
    )
      .bind(scope, source)
      .first<{ id: string; metadata: string; sender_owner: string | null }>();
    const rememberLanguage = async (
      saved: { id: string; metadata: string },
      seeded: boolean,
    ) => {
      let language = receiptLanguage(saved.metadata);
      if (gift && seeded) {
        const first = privateReceiptMetadata(gift.metadata, true).language;
        if (first) {
          // Preserve concurrent completion metadata on the private gift.
          await DB.prepare(
            "UPDATE received_gifts SET metadata=json_set(metadata,'$.recipientSpokenLanguage',?) WHERE id=? AND owner IN (SELECT value FROM json_each(?))",
          )
            .bind(first, saved.id, scope)
            .run();
          language = first;
        }
      }
      return language ? { recipientSpokenLanguage: language } : {};
    };
    // Existing copies retain their IDs even when their two browser identities
    // are later linked. Only a new self-receipt belongs in Created.
    if (!existing && gift && (await canonicalOwner(gift.owner)) === own)
      return json({
        ownGift: true,
        source,
        profile: await readOwnProfile(own),
        profileSeeded: false,
      });
    if (existing) {
      await seedLegacyGiftClaim(source);
      if (gift && !existing.sender_owner)
        await DB.prepare(
          'UPDATE received_gifts SET sender_owner=? WHERE id=? AND owner IN (SELECT value FROM json_each(?)) AND sender_owner IS NULL',
        )
          .bind(gift.owner, existing.id, scope)
          .run();
      const profile = gift
        ? await bindGiftProfiles(own, { ...gift, id: source })
        : { profile: await readOwnProfile(own), profileSeeded: false };
      return json({
        id: existing.id,
        ...profile,
        ...(await rememberLanguage(existing, profile.profileSeeded)),
      });
    }
    if (!gift) throw new APIError('This gift is unavailable.', 404, 'notFound');
    await seedLegacyGiftClaim(source);
    await assertGiftRecipientAvailable(source, own);
    await uploadLimit(request);
    const count = await DB.prepare(
      'SELECT count(*) AS n FROM received_gifts WHERE owner IN (SELECT value FROM json_each(?))',
    )
      .bind(scope)
      .first<{ n: number }>();
    if ((count?.n || 0) >= 200)
      throw new APIError('Your collection is full.', 429, 'uploadLimit');
    const snapshot = privateReceiptMetadata(gift.metadata, false);
    const id = randomToken(16);
    const copy = async (sourceKey: string | null, kind: string) => {
      if (!sourceKey) return null;
      const object = await GIFTS.get(sourceKey);
      if (!object)
        throw new APIError('This gift is unavailable.', 404, 'notFound');
      const target = 'received/' + id + '/' + kind;
      uploaded.push(target);
      await GIFTS.put(target, object.body, {
        httpMetadata: object.httpMetadata,
      });
      return target;
    };
    const image = await copy(gift.image, 'image'),
      audio = await copy(gift.audio, 'audio');
    // A private saved copy survives disabling the original link, just like a download.
    await DB.batch([
      giftClaimStatement(source, own),
      DB.prepare(
        'INSERT INTO received_gifts (id,owner,source,sender_owner,metadata,image,audio,created) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gift_claims WHERE source=? AND recipient_owner IN (SELECT value FROM json_each(?))) AND NOT EXISTS(SELECT 1 FROM received_gifts WHERE source=? AND owner IN (SELECT value FROM json_each(?))) ON CONFLICT(owner,source) DO NOTHING',
      ).bind(
        id,
        own,
        source,
        gift.owner,
        snapshot.metadata,
        image,
        audio,
        Date.now(),
        source,
        scope,
        source,
        scope,
      ),
    ]);
    const saved = await DB.prepare(
      'SELECT id,metadata FROM received_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND source=? ORDER BY created,id LIMIT 1',
    )
      .bind(scope, source)
      .first<{ id: string; metadata: string }>();
    if (!saved) throw giftAlreadyReceived();
    if (saved.id !== id) {
      if (uploaded.length) await GIFTS.delete(uploaded);
      uploaded.length = 0;
      const profile = await bindGiftProfiles(own, { ...gift, id: source });
      return json({
        id: saved.id,
        ...profile,
        ...(await rememberLanguage(saved, profile.profileSeeded)),
      });
    }
    // The receipt owns these files now. Profile linking can be retried without
    // deleting the accepted gift or undoing the first person's claim.
    uploaded.length = 0;
    const profile = await bindGiftProfiles(own, { ...gift, id: source });
    return json(
      {
        id,
        ...profile,
        ...(await rememberLanguage(saved, profile.profileSeeded)),
      },
      201,
    );
  } catch (e) {
    for (const key of uploaded) {
      const { DB, GIFTS } = cloud();
      const referenced = await DB.prepare(
        'SELECT 1 FROM received_gifts WHERE image=? OR audio=? LIMIT 1',
      )
        .bind(key, key)
        .first()
        .catch(() => true);
      if (!referenced) await GIFTS.delete(key).catch(() => {});
    }
    return failure(e);
  }
}
