import { env } from 'cloudflare:workers';

/** Fixed operational labels only: never log request bodies, URLs, messages or headers. */
export const APP_EVENTS = [
  'account_checked',
  'account_linked',
  'account_failed',
  'created_backup_read',
  'created_backup_saved',
  'created_backup_deleted',
  'created_backup_failed',
  'generation_design_failed',
  'generation_art_failed',
  'generation_music_failed',
  'generation_tartan_failed',
] as const;
const events = new Set<string>(APP_EVENTS);
const codes = new Set([
  'request',
  'generation',
  'authorization',
  'limit',
  'moderation',
  'transient',
  'model',
  'provider',
  'timeout',
  'missing',
  'visitor',
  'quota',
  'profile',
  'culture',
  'cloudError',
  'notFound',
  'uploadLimit',
  'signIn',
  'accountConflict',
  'accountChanged',
  'accountNotConnected',
  'backupConflict',
  'storage',
  'removedGift',
  'unknown',
]);
const HOUR = 3600000;
const DAY = 24 * HOUR;
const RETENTION = 30 * DAY;
const MAX_EVENTS = 10000;
const hashPattern = /^[a-f0-9]{64}$/;

type EventDetails = {
  status?: number;
  code?: string;
  durationMs?: number;
  /** An already-hashed canonical owner; this is domain-separated before storage. */
  owner?: string;
};
export type AppEvent = {
  id: string;
  event: string;
  status: number | null;
  code: string | null;
  duration_ms: number | null;
  owner_hash: string | null;
  created: number;
};
async function hash(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
function database(): D1Database | undefined {
  return (env as unknown as { DB?: D1Database }).DB;
}
async function prune(db: D1Database, now: number): Promise<void> {
  await db
    .prepare('DELETE FROM app_event_logs WHERE created < ?')
    .bind(now - RETENTION)
    .run();
  await db
    .prepare('DELETE FROM app_event_limits WHERE expires < ?')
    .bind(now)
    .run();
  // The indexed newest-first order also makes the total storage bound explicit.
  await db
    .prepare(
      'DELETE FROM app_event_logs WHERE id IN (SELECT id FROM app_event_logs ORDER BY created DESC, id DESC LIMIT -1 OFFSET ?)',
    )
    .bind(MAX_EVENTS)
    .run();
}
async function allow(
  db: D1Database,
  request: Request,
  now: number,
): Promise<boolean> {
  const hour = Math.floor(now / HOUR);
  const day = Math.floor(now / DAY);
  const authorization = request.headers.get('authorization') || '';
  const token =
    authorization.startsWith('Bearer ') &&
    hashPattern.test(authorization.slice(7))
      ? authorization.slice(7)
      : '';
  const rawIP = request.headers.get('cf-connecting-ip') || '';
  const ip = /^[a-fA-F0-9:.]{3,64}$/.test(rawIP) ? rawIP : 'unknown';
  // Only short-lived, time-scoped hashes enter the rate-limit table.
  for (const [scope, maximum, expires] of [
    // Count attempts first so rotating browser/IP values cannot grow this table
    // without bound after the daily diagnostics budget has been used.
    ['site:' + day, 1000, (day + 2) * DAY],
    ['ip:' + hour + ':' + ip, 200, (hour + 2) * HOUR],
    ['browser:' + hour + ':' + (token || ip), 50, (hour + 2) * HOUR],
  ] as const) {
    const id = await hash('musubi:event-limit:' + scope);
    const row = await db
      .prepare(
        'INSERT INTO app_event_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count',
      )
      .bind(id, expires, maximum)
      .first<{ count: number }>();
    if (!row) return false;
  }
  return true;
}

/** Diagnostics must never prevent account access, saving, or generation error recovery. */
export async function recordAppEvent(
  request: Request,
  event: string,
  details: EventDetails = {},
): Promise<void> {
  try {
    if (!events.has(event)) return;
    const db = database();
    if (!db) return;
    const now = Date.now();
    if (!(await allow(db, request, now))) return;
    const status =
      typeof details.status === 'number' &&
      Number.isInteger(details.status) &&
      details.status >= 100 &&
      details.status <= 599
        ? details.status
        : null;
    const code =
      details.code === undefined
        ? null
        : codes.has(details.code)
          ? details.code
          : 'unknown';
    const duration =
      typeof details.durationMs === 'number' &&
      Number.isFinite(details.durationMs) &&
      details.durationMs >= 0
        ? Math.min(600000, Math.round(details.durationMs))
        : null;
    const owner =
      typeof details.owner === 'string' && hashPattern.test(details.owner)
        ? await hash('musubi:event-owner:' + details.owner)
        : null;
    await db
      .prepare(
        'INSERT INTO app_event_logs (id,event,status,code,duration_ms,owner_hash,created) VALUES (?,?,?,?,?,?,?)',
      )
      .bind(crypto.randomUUID(), event, status, code, duration, owner, now)
      .run();
    await prune(db, now);
  } catch {
    // Deliberately do not report the exception: it can contain SQL bindings or private data.
  }
}

/** Only the administrator route calls this reader. All timestamps are UTC epoch milliseconds. */
export async function readAppEvents(
  limit = 100,
  before?: number,
): Promise<AppEvent[]> {
  const db = database();
  if (!db) throw new Error('Event storage unavailable');
  const now = Date.now();
  await prune(db, now);
  const maximum = Number.isInteger(limit)
    ? Math.max(1, Math.min(200, limit))
    : 100;
  const upper =
    typeof before === 'number' && Number.isSafeInteger(before) && before > 0
      ? Math.min(before, now + 1)
      : now + 1;
  const result = await db
    .prepare(
      'SELECT id,event,status,code,duration_ms,owner_hash,created FROM app_event_logs WHERE created >= ? AND created < ? ORDER BY created DESC, id DESC LIMIT ?',
    )
    .bind(now - RETENTION, upper, maximum)
    .all<AppEvent>();
  return result.results;
}
