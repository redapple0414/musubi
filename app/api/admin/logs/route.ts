import { requireAdministrator } from '@/lib/admin-access';
import { readAppEvents } from '@/lib/app-event-log';
import { APIError, failure, json } from '@/lib/server-ai';

export async function GET(request: Request) {
  try {
    // Sites-supplied identity and the existing administrator allowlist gate every read.
    requireAdministrator(request);
    const query = new URL(request.url).searchParams;
    const limit = query.has('limit') ? Number(query.get('limit')) : 100;
    const before = query.has('before')
      ? Number(query.get('before'))
      : undefined;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 200 ||
      (before !== undefined && (!Number.isSafeInteger(before) || before <= 0))
    )
      throw new APIError('Invalid log range.');
    const response = json({ events: await readAppEvents(limit, before) });
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('Vary', 'Cookie, Authorization');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  } catch (error) {
    return failure(error);
  }
}
