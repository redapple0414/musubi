import {
  cloud,
  owner,
  ownerScope,
  validId,
  mediaResponse,
  uploadLimit,
} from '@/lib/cloud-store';
import { failure, json, guard, body, APIError } from '@/lib/server-ai';
import { pngDataURL, pngDimensions } from '@/lib/daruma-png';
import { isDarumaGift } from '@/lib/daruma';
import { randomToken } from '@/lib/keepsakes';
import {
  DARUMA_MAX_IMAGE_BYTES,
  normalizeDarumaPupil,
  normalizeDarumaProgress,
} from '@/lib/daruma';
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  try {
    const own = await owner(request),
      scope = await ownerScope(own),
      id = validId((await params).id);
    const row = await cloud()
      .DB.prepare(
        'SELECT metadata,image,audio,created FROM received_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
      )
      .bind(id, scope)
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
    if (kind === 'original') {
      if (!isDarumaGift(JSON.parse(row.metadata)))
        throw new APIError('Not found.', 404, 'notFound');
      return await mediaResponse('received/' + id + '/image');
    }
    return json({
      ...JSON.parse(row.metadata),
      id,
      image: !!row.image,
      audio: !!row.audio,
      created: row.created,
    });
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(request: Request, { params }: Context) {
  let uploaded: string | undefined;
  try {
    const max = Math.ceil((DARUMA_MAX_IMAGE_BYTES * 4) / 3) + 2048;
    guard(request, max);
    const own = await owner(request),
      scope = await ownerScope(own),
      id = validId((await params).id);
    const { DB, GIFTS } = cloud();
    type Row = {
      metadata: string;
      image: string | null;
      audio: string | null;
      created: number;
    };
    const row = await DB.prepare(
      'SELECT metadata,image,audio,created FROM received_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
    )
      .bind(id, scope)
      .first<Row>();
    if (!row) throw new APIError('Not found.', 404, 'notFound');
    const metadata = JSON.parse(row.metadata);
    if (!isDarumaGift(metadata) || !row.image)
      throw new APIError('Only a saved daruma can be completed.');
    const result = (data: typeof metadata) =>
      json({
        ...data,
        id,
        image: true,
        audio: !!row.audio,
        created: row.created,
      });
    // Completion is a single irreversible transition; retries keep the first saved result.
    if (normalizeDarumaProgress(metadata.daruma)) return result(metadata);
    const data = await body(request, max);
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      Object.keys(data).some((key) => !['image', 'pupil'].includes(key))
    )
      throw new APIError('Invalid eye-filling details.');
    let pupil;
    try {
      pupil = normalizeDarumaPupil(data.pupil);
    } catch {
      throw new APIError('Invalid pupil position.');
    }
    const image = pngDataURL(data.image);
    const verticalRadius = (pupil.r * image.width) / image.height;
    if (pupil.y - verticalRadius < 0 || pupil.y + verticalRadius > 1)
      throw new APIError('The pupil must be inside the image.');
    const original = await GIFTS.get(row.image);
    if (!original)
      throw new APIError('This gift is unavailable.', 404, 'notFound');
    const dimensions = pngDimensions(
      new Uint8Array(await new Response(original.body).arrayBuffer()),
    );
    if (dimensions.width !== image.width || dimensions.height !== image.height)
      throw new APIError('Keep the original artwork dimensions.');
    await uploadLimit(request);
    const daruma = {
      status: 'fulfilled' as const,
      pupil,
      fulfilledAt: Date.now(),
    };
    const next = { ...metadata, daruma };
    const key = 'received/' + id + '/fulfilled/' + randomToken(16);
    uploaded = key;
    await GIFTS.put(key, image.bytes, {
      httpMetadata: { contentType: 'image/png' },
    });
    const updated = await DB.prepare(
      'UPDATE received_gifts SET metadata=?,image=? WHERE id=? AND owner IN (SELECT value FROM json_each(?)) AND metadata=? AND image=? RETURNING id',
    )
      .bind(JSON.stringify(next), key, id, scope, row.metadata, row.image)
      .first<{ id: string }>();
    if (!updated) {
      await GIFTS.delete(key);
      uploaded = undefined;
      const current = await DB.prepare(
        'SELECT metadata FROM received_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
      )
        .bind(id, scope)
        .first<{ metadata: string }>();
      if (!current) throw new APIError('Not found.', 404, 'notFound');
      const saved = JSON.parse(current.metadata);
      if (normalizeDarumaProgress(saved.daruma)) return result(saved);
      throw new APIError(
        'The gift changed. Please reload and try again.',
        409,
        'cloudError',
      );
    }
    // Do not delete row.image: it is the untouched, private original artwork.
    uploaded = undefined;
    return result(next);
  } catch (e) {
    if (uploaded)
      await cloud()
        .GIFTS.delete(uploaded)
        .catch(() => {});
    return failure(e);
  }
}
export async function DELETE(request: Request, { params }: Context) {
  try {
    guard(request);
    const own = await owner(request),
      scope = await ownerScope(own),
      id = validId((await params).id),
      { DB, GIFTS } = cloud();
    // Return the media belonging to the actual deleted version, even if another tab just completed it.
    const row = await DB.prepare(
      'DELETE FROM received_gifts WHERE id=? AND owner IN (SELECT value FROM json_each(?)) RETURNING metadata,image,audio',
    )
      .bind(id, scope)
      .first<{
        metadata: string;
        image: string | null;
        audio: string | null;
      }>();
    if (!row) throw new APIError('Not found.', 404, 'notFound');
    const keys = [
      ...new Set(
        [
          row.image,
          row.audio,
          ...(isDarumaGift(JSON.parse(row.metadata))
            ? ['received/' + id + '/image']
            : []),
        ].filter((v): v is string => !!v),
      ),
    ];
    if (keys.length) await GIFTS.delete(keys);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
