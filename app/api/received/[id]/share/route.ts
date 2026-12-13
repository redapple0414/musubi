import {
  cloud,
  owner,
  ownerScope,
  validId,
  uploadLimit,
} from '@/lib/cloud-store';
import { failure, json, guard, APIError } from '@/lib/server-ai';
import { randomToken } from '@/lib/keepsakes';
import { isDarumaGift } from '@/lib/daruma';
import { normalizeDarumaProgress } from '@/lib/daruma';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const uploaded: string[] = [];
  try {
    guard(request);
    const own = await owner(request),
      scope = await ownerScope(own),
      source = validId((await params).id);
    const { DB, GIFTS } = cloud();
    const row = await DB.prepare(
      'SELECT metadata,image,audio FROM received_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
    )
      .bind(source, scope)
      .first<{
        metadata: string;
        image: string | null;
        audio: string | null;
      }>();
    if (!row) throw new APIError('Not found.', 404, 'notFound');
    const metadata = JSON.parse(row.metadata);
    if (
      !isDarumaGift(metadata) ||
      !normalizeDarumaProgress(metadata.daruma) ||
      !row.image
    )
      throw new APIError('Complete the daruma before sharing this saved copy.');
    await uploadLimit(request);
    const count = await DB.prepare(
      'SELECT count(*) AS n FROM shared_gifts WHERE owner IN (SELECT value FROM json_each(?))',
    )
      .bind(scope)
      .first<{ n: number }>();
    if ((count?.n || 0) >= 200)
      throw new APIError('Gift collection is full.', 429, 'uploadLimit');
    const id = randomToken(16);
    const copy = async (sourceKey: string | null, kind: string) => {
      if (!sourceKey) return null;
      const object = await GIFTS.get(sourceKey);
      if (!object)
        throw new APIError('This gift is unavailable.', 404, 'notFound');
      const target = 'gifts/' + id + '/' + kind;
      uploaded.push(target);
      await GIFTS.put(target, object.body, {
        httpMetadata: object.httpMetadata,
      });
      return target;
    };
    const image = await copy(row.image, 'image'),
      audio = await copy(row.audio, 'audio');
    // Photo observations and generation instructions stay out of public snapshots.
    delete metadata.design?.darumaPortrait;
    delete metadata.design?.artPrompt;
    delete metadata.recipientSpokenLanguage;
    // Store a new independent public snapshot; never mutate the giver's source link.
    await DB.prepare(
      'INSERT INTO shared_gifts (id,owner,encounter,metadata,image,audio,created) VALUES (?,?,?,?,?,?,?)',
    )
      .bind(id, own, null, JSON.stringify(metadata), image, audio, Date.now())
      .run();
    return json({ id, url: new URL('/gift/' + id, request.url).href }, 201);
  } catch (e) {
    if (uploaded.length)
      await cloud()
        .GIFTS.delete(uploaded)
        .catch(() => {});
    return failure(e);
  }
}
