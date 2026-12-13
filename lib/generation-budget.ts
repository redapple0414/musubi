import { env } from 'cloudflare:workers';
import { APIError } from './server-ai';
import { japanDay, SITE_DAILY_IMAGES, SITE_DAILY_MUSIC } from './app-usage';
export type GenerationKind = 'design' | 'art' | 'music' | 'translate';
// Atomic, shared counters keep centrally funded public generation bounded.
// Existing upload_limits storage is namespaced; upload allowances are unaffected.
export async function consumeGenerationBudget(
  db: D1Database,
  client: string,
  kind: GenerationKind,
  now = Date.now(),
) {
  const day = japanDay(now);
  const daily = {
    design: 150,
    art: SITE_DAILY_IMAGES,
    music: SITE_DAILY_MUSIC,
    translate: 300,
  }[kind];
  for (const [scope, maximum] of [
    [client, daily],
    ['all', daily],
  ] as const) {
    const id = 'generation:' + kind + ':' + day + ':' + scope;
    const count = await db
      .prepare(
        'INSERT INTO upload_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count',
      )
      .bind(id, (day + 2) * 86400000, maximum)
      .first<{ count: number }>();
    if (!count)
      throw new APIError(
        'The studio has reached its daily limit. Please try again later.',
        429,
        'limit',
      );
  }
  await db
    .prepare('DELETE FROM upload_limits WHERE expires < ?')
    .bind(now)
    .run();
}
export async function generationBudget(request: Request, kind: GenerationKind) {
  const { DB } = env as unknown as { DB: D1Database };
  if (!DB)
    throw new APIError('The gift studio is unavailable.', 503, 'missing');
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(
      request.headers.get('cf-connecting-ip') || 'local',
    ),
  );
  const client = Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  await consumeGenerationBudget(DB, client, kind);
}
