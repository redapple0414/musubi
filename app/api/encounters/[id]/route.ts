import {
  cloud,
  owner,
  ownerScope,
  validId,
  mediaResponse,
} from '@/lib/cloud-store';
import { guard, failure, json, APIError } from '@/lib/server-ai';
import { safeOwnProfile } from '@/lib/own-profile';
import { encounterPeerJoinsSQL } from '@/lib/profile-store';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = validId((await params).id),
      own = await owner(request),
      scope = await ownerScope(own);
    const r = await cloud()
      .DB.prepare(
        `SELECT e.photo,e.connection_id,COALESCE(p.metadata,legacy_p.metadata) AS peer_profile ${encounterPeerJoinsSQL} WHERE e.id=? AND e.owner IN (SELECT value FROM json_each(?))`,
      )
      .bind(id, scope)
      .first<{
        photo: string | null;
        connection_id: string | null;
        peer_profile: string | null;
      }>();
    if (!r) throw new APIError('Not found.', 404);
    if (r.connection_id) {
      let avatar;
      try {
        avatar = safeOwnProfile(JSON.parse(r.peer_profile || 'null'))?.avatar;
      } catch {
        /* No usable profile photo. */
      }
      if (!avatar) throw new APIError('Not found.', 404);
      return new Response(
        Uint8Array.from(atob(avatar.split(',')[1]), (char) =>
          char.charCodeAt(0),
        ),
        {
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'private, no-store',
          },
        },
      );
    }
    return await mediaResponse(r.photo);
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
    const id = validId((await params).id),
      own = await owner(request),
      scope = await ownerScope(own);
    const { DB, GIFTS } = cloud();
    const row = await DB.prepare(
      'SELECT photo FROM encounters WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
    )
      .bind(id, scope)
      .first<{ photo: string | null }>();
    if (!row) throw new APIError('Not found.', 404);
    await DB.batch([
      DB.prepare(
        'DELETE FROM encounters WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
      ).bind(id, scope),
      DB.prepare(
        'UPDATE shared_gifts SET encounter=NULL WHERE encounter=? AND owner IN (SELECT value FROM json_each(?))',
      ).bind(id, scope),
    ]);
    if (row.photo) await GIFTS.delete(row.photo);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
