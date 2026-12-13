import { isPCMWavHeader } from './wav-audio';
import { env } from 'cloudflare:workers';
import { APIError, guard } from './server-ai';
import { idPattern, tokenPattern, randomToken } from './keepsakes';
export function cloud() {
  const bindings = env as unknown as { DB: D1Database; GIFTS: R2Bucket };
  if (!bindings.DB || !bindings.GIFTS)
    throw new APIError('Storage is not ready.', 503, 'cloudError');
  return bindings;
}
export async function digest(text: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
    ),
    (v) => v.toString(16).padStart(2, '0'),
  ).join('');
}
export function browserToken(request: Request) {
  const token =
    request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
  if (!tokenPattern.test(token))
    throw new APIError('Collection access is required.', 401, 'cloudError');
  return token;
}
export async function browserOwner(request: Request) {
  return digest(browserToken(request));
}
export async function accountHash(request: Request) {
  const id = request.headers.get('oai-authenticated-user-id');
  return id && id.length <= 512 ? digest('musubi:chatgpt-account:' + id) : null;
}
export async function accountScope(hash: string) {
  return digest('musubi:account-cache-scope:' + hash);
}
export async function canonicalOwner(raw: string): Promise<string> {
  const row = await cloud()
    .DB.prepare(
      'SELECT canonical_owner FROM account_members WHERE browser_owner=?',
    )
    .bind(raw)
    .first<{ canonical_owner: string }>();
  return row?.canonical_owner || raw;
}
/** Only an already-authorized canonical principal expands to its linked browsers. */
export async function ownerScope(own: string): Promise<string> {
  const { results } = await cloud()
    .DB.prepare(
      'SELECT browser_owner FROM account_members WHERE canonical_owner=? ORDER BY browser_owner',
    )
    .bind(own)
    .all<{ browser_owner: string }>();
  return JSON.stringify([
    ...new Set([own, ...results.map((row) => row.browser_owner)]),
  ]);
}
export async function owner(request: Request) {
  const token = browserToken(request),
    browser = await digest(token),
    hash = await accountHash(request),
    { DB } = cloud();
  const account = hash
    ? await DB.prepare(
        'SELECT canonical_owner FROM account_collections WHERE account_hash=?',
      )
        .bind(hash)
        .first<{ canonical_owner: string }>()
    : null;
  let own = browser;
  let scope = token;
  if (account) {
    own = account.canonical_owner;
    scope = await accountScope(hash!);
  } else {
    const linked = await DB.prepare(
      'SELECT account_hash FROM account_members WHERE browser_owner=?',
    )
      .bind(browser)
      .first<{ account_hash: string }>();
    if (linked)
      throw new APIError(
        'Sign in to the connected account.',
        hash ? 409 : 401,
        hash ? 'accountConflict' : 'signIn',
      );
  }
  const expected = request.headers.get('x-musubi-account-scope');
  if (expected && expected !== scope)
    throw new APIError(
      'The account changed. Please reload.',
      409,
      'accountChanged',
    );
  return own;
}
export function validId(id: string) {
  if (!idPattern.test(id)) throw new APIError('Not found.', 404, 'notFound');
  return id;
}
export async function uploadLimit(request: Request) {
  const { DB } = cloud();
  const day = Math.floor(Date.now() / 86400000);
  const id = await digest(
    (request.headers.get('cf-connecting-ip') || 'local') + ':' + day,
  );
  const result = await DB.prepare(
    'INSERT INTO upload_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count',
  )
    .bind(id, (day + 2) * 86400000)
    .first<{ count: number }>();
  if (!result || result.count > 100)
    throw new APIError('Please try again tomorrow.', 429, 'uploadLimit');
  await DB.prepare('DELETE FROM upload_limits WHERE expires < ?')
    .bind(Date.now())
    .run();
}
export async function boundedForm(request: Request, max = 24 * 1024 * 1024) {
  guard(request, max);
  if (!request.body) throw new APIError('Missing upload.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new APIError('Upload too large.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  try {
    return await new Response(bytes, {
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
    }).formData();
  } catch {
    throw new APIError('Invalid upload.');
  }
}
export function field(
  form: FormData,
  name: string,
  max: number,
  required = false,
) {
  const v = form.get(name);
  if (v !== null && typeof v !== 'string')
    throw new APIError('Invalid details.');
  const text = String(v || '').trim();
  if (text.length > max || (required && !text))
    throw new APIError('Invalid details.');
  return text;
}
export async function mediaFile(
  form: FormData,
  name: string,
  kind: 'image' | 'audio' | 'photo',
) {
  const f = form.get(name);
  if (f === null) return null;
  if (
    typeof f === 'string' ||
    f.size === 0 ||
    f.size > (kind === 'photo' ? 600000 : 12 * 1024 * 1024)
  )
    throw new APIError('Invalid file.', 400);
  const head = new Uint8Array(
    await f.slice(0, kind === 'audio' ? 44 : 12).arrayBuffer(),
  );
  const png =
    head[0] === 137 &&
    head[1] === 80 &&
    head[2] === 78 &&
    head[3] === 71 &&
    head[4] === 13 &&
    head[5] === 10;
  const jpg = head[0] === 255 && head[1] === 216 && head[2] === 255;
  const mp3 =
    (head[0] === 73 && head[1] === 68 && head[2] === 51) ||
    (head[0] === 255 && (head[1] & 224) === 224);
  const type =
    kind === 'audio'
      ? mp3
        ? 'audio/mpeg'
        : isPCMWavHeader(head, f.size)
          ? 'audio/wav'
          : ''
      : png
        ? 'image/png'
        : jpg
          ? 'image/jpeg'
          : '';
  if (!type || f.type !== type) throw new APIError('Unsupported file.', 400);
  return { file: f, type };
}
export async function putMedia(
  file: Awaited<ReturnType<typeof mediaFile>>,
  prefix: string,
) {
  if (!file) return null;
  const key = prefix + '/' + randomToken(16);
  await cloud().GIFTS.put(key, file.file, {
    httpMetadata: { contentType: file.type },
  });
  return key;
}
export async function mediaResponse(key: string | null) {
  if (!key) throw new APIError('Not found.', 404, 'notFound');
  const o = await cloud().GIFTS.get(key);
  if (!o) throw new APIError('Not found.', 404, 'notFound');
  return new Response(o.body, {
    headers: {
      'Content-Type': o.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
