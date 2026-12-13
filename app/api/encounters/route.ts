import {
  cloud,
  owner,
  ownerScope,
  boundedForm,
  field,
  mediaFile,
  putMedia,
  uploadLimit,
  validId,
} from '@/lib/cloud-store';
import { failure, json, APIError } from '@/lib/server-ai';
import { randomToken } from '@/lib/keepsakes';
import { encounterProjectionSQL, projectEncounter } from '@/lib/profile-store';

export async function GET(request: Request) {
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const { results } = await cloud()
      .DB.prepare(encounterProjectionSQL)
      .bind(scope)
      .all<Record<string, unknown>>();
    return json({ encounters: results.map(projectEncounter) });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  let uploaded: string | null = null;
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const form = await boundedForm(request, 700000);
    if (form.has('owner') || form.has('peerOwner'))
      throw new APIError('Invalid encounter.');
    const { DB } = cloud();
    const supplied = field(form, 'id', 32);
    const id = supplied ? validId(supplied) : randomToken(16);
    const old = supplied
      ? await DB.prepare(
          'SELECT photo,notes,place,connection_id FROM encounters WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
        )
          .bind(id, scope)
          .first<{
            photo: string | null;
            notes: string;
            place: string;
            connection_id: string | null;
          }>()
      : null;
    if (supplied && !old) throw new APIError('Not found.', 404);
    await uploadLimit(request);
    if (old) {
      // Identity belongs to the other person's profile. Only my notes and our place can change here.
      const notes = form.has('notes') ? field(form, 'notes', 1000) : old.notes;
      const place = form.has('place') ? field(form, 'place', 150) : old.place;
      const updates = [
        DB.prepare(
          'UPDATE encounters SET notes=?,place=? WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
        ).bind(notes, place, id, scope),
      ];
      if (old.connection_id && form.has('place'))
        updates.push(
          DB.prepare(
            'UPDATE profile_connections SET place=?,updated=? WHERE id=? AND (owner_a IN (SELECT value FROM json_each(?)) OR owner_b IN (SELECT value FROM json_each(?)))',
          ).bind(place, Date.now(), old.connection_id, scope, scope),
        );
      await DB.batch(updates);
      return json({ id }, 201);
    }
    const name = field(form, 'name', 60, true),
      country = field(form, 'country', 80),
      place = field(form, 'place', 150),
      likes = field(form, 'likes', 150),
      notes = field(form, 'notes', 1000),
      wish = field(form, 'wish', 150);
    const count = await DB.prepare(
      'SELECT count(*) AS n FROM encounters WHERE owner IN (SELECT value FROM json_each(?))',
    )
      .bind(scope)
      .first<{ n: number }>();
    if ((count?.n || 0) >= 500) throw new APIError('Collection is full.', 429);
    const photo = await mediaFile(form, 'photo', 'photo');
    uploaded = await putMedia(photo, 'encounters/' + id);
    await DB.prepare(
      'INSERT INTO encounters (id,owner,name,country,place,likes,notes,wish,photo,created) VALUES (?,?,?,?,?,?,?,?,?,?)',
    )
      .bind(
        id,
        own,
        name,
        country,
        place,
        likes,
        notes,
        wish,
        uploaded,
        Date.now(),
      )
      .run();
    uploaded = null;
    return json({ id }, 201);
  } catch (error) {
    if (uploaded)
      await cloud()
        .GIFTS.delete(uploaded)
        .catch(() => {});
    return failure(error);
  }
}
