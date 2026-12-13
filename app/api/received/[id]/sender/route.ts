import {
  cloud,
  owner,
  ownerScope,
  canonicalOwner,
  validId,
} from '@/lib/cloud-store';
import { APIError, failure, json } from '@/lib/server-ai';
import { readOwnProfile, findProfileConnection } from '@/lib/profile-store';
import { publishedProfile } from '@/lib/published-profile';

/** The viewer's saved gift is the capability; sender identifiers stay on the server. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const id = validId((await params).id);
    const row = await cloud()
      .DB.prepare(
        'SELECT r.metadata,r.owner AS record_owner,s.owner AS sender_owner FROM received_gifts r LEFT JOIN shared_gifts s ON s.id=r.source WHERE r.id=? AND r.owner IN (SELECT value FROM json_each(?))',
      )
      .bind(id, scope)
      .first<{
        metadata: string;
        sender_owner: string | null;
        record_owner: string;
      }>();
    if (!row || row.sender_owner === row.record_owner)
      throw new APIError('Not found.', 404, 'notFound');
    const metadata = JSON.parse(row.metadata);
    const canonical = row.sender_owner
      ? await readOwnProfile(row.sender_owner)
      : null;
    const connection = row.sender_owner
      ? await findProfileConnection(own, await canonicalOwner(row.sender_owner))
      : null;
    // A revoked source cannot reveal a new identity. Its saved public snapshot remains usable.
    const profile = canonical
      ? publishedProfile(canonical, metadata.giver, !!connection)
      : publishedProfile({
          name: metadata.giver,
          ...metadata.giverProfile,
          socials: metadata.giverSocials,
        });
    const response = json({ profile });
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  } catch (error) {
    return failure(error);
  }
}
