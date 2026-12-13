import {
  cloud,
  owner,
  ownerScope,
  validId,
  mediaResponse,
} from '@/lib/cloud-store';
import { failure, json, guard, APIError } from '@/lib/server-ai';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = validId((await params).id);
    const row = await cloud()
      .DB.prepare(
        'SELECT metadata,image,audio,created FROM shared_gifts WHERE id=?',
      )
      .bind(id)
      .first<{
        metadata: string;
        image: string | null;
        audio: string | null;
        created: number;
      }>();
    if (!row) throw new APIError('Not found.', 404, 'notFound');
    const kind = new URL(request.url).searchParams.get('media');
    if (kind === 'image' || kind === 'audio')
      return await mediaResponse(row[kind]);
    const response = json({
      ...JSON.parse(row.metadata),
      id,
      image: !!row.image,
      audio: !!row.audio,
      created: row.created,
    });
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    guard(request);
    const own = await owner(request),
      scope = await ownerScope(own),
      id = validId((await params).id);
    const { DB, GIFTS } = cloud();
    const row = await DB.prepare(
      'SELECT image,audio FROM shared_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
    )
      .bind(id, scope)
      .first<{ image: string | null; audio: string | null }>();
    if (!row) throw new APIError('Not found.', 404);
    await DB.prepare(
      'DELETE FROM shared_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
    )
      .bind(id, scope)
      .run();
    const keys = [row.image, row.audio].filter((v): v is string => !!v);
    if (keys.length) await GIFTS.delete(keys);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
