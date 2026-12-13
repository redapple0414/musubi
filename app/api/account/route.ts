import { accountStatus, connectAccount } from '@/lib/account-store';
import { body, failure, json, APIError } from '@/lib/server-ai';
import { recordAppEvent } from '@/lib/app-event-log';

function response(value: Awaited<ReturnType<typeof accountStatus>>) {
  const result = json(value);
  result.headers.set('Cache-Control', 'private, no-store');
  result.headers.set('Vary', 'Cookie, Authorization');
  return result;
}
export async function GET(request: Request) {
  try {
    return response(await accountStatus(request));
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  const started = Date.now();
  try {
    if (
      request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase() !== 'application/json'
    )
      throw new APIError('Connect from musubi.', 403);
    const data = await body(request, 256);
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      data.action !== 'connect' ||
      Object.keys(data).length !== 1
    )
      throw new APIError('Choose Connect.', 400);
    const connected = await connectAccount(request);
    await recordAppEvent(request, 'account_linked', {
      status: 200,
      durationMs: Date.now() - started,
    });
    return response(connected);
  } catch (error) {
    await recordAppEvent(request, 'account_failed', {
      status: error instanceof APIError ? error.status : 500,
      code: error instanceof APIError ? error.code : 'generation',
      durationMs: Date.now() - started,
    });
    return failure(error);
  }
}
