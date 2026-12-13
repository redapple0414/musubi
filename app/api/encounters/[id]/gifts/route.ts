import {
  cloud,
  owner,
  ownerScope,
  canonicalOwner,
  validId,
} from '@/lib/cloud-store';
import {
  encounterPeerJoinsSQL,
  encounterPeerOwnerSQL,
} from '@/lib/profile-store';
import { APIError, failure, json } from '@/lib/server-ai';
import { encounterGiftSummary } from '@/lib/encounter-gifts';

type Row = {
  id: string;
  metadata: string;
  image: string | null;
  created: number;
  encounter?: string | null;
};
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const own = await owner(request),
      scope = await ownerScope(own),
      id = validId((await params).id);
    const { DB } = cloud();
    const person = await DB.prepare(
      `SELECT e.id,${encounterPeerOwnerSQL} AS peer_owner ${encounterPeerJoinsSQL} WHERE e.id=? AND e.owner IN (SELECT value FROM json_each(?))`,
    )
      .bind(id, scope)
      .first<{ id: string; peer_owner: string | null }>();
    if (!person) throw new APIError('Not found.', 404, 'notFound');
    const created = await DB.prepare(
      'SELECT id,metadata,image,created,encounter FROM shared_gifts WHERE owner IN (SELECT value FROM json_each(?)) AND encounter=? ORDER BY created DESC LIMIT 2000',
    )
      .bind(scope, id)
      .all<Row>();
    const received = person.peer_owner
      ? await DB.prepare(
          'SELECT r.id,r.metadata,r.image,r.created FROM received_gifts r LEFT JOIN shared_gifts s ON s.id=r.source WHERE r.owner IN (SELECT value FROM json_each(?)) AND COALESCE(r.sender_owner,s.owner) IN (SELECT value FROM json_each(?)) ORDER BY r.created DESC LIMIT 2000',
        )
          .bind(
            scope,
            await ownerScope(await canonicalOwner(person.peer_owner)),
          )
          .all<Row>()
      : { results: [] };
    const response = json({
      created: created.results.map(encounterGiftSummary),
      received: received.results.map(encounterGiftSummary),
    });
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  } catch (error) {
    return failure(error);
  }
}
