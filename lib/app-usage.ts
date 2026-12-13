import { env } from 'cloudflare:workers';
import { APIError } from './server-ai';
import { digest } from './cloud-store';
import { isCountry, type Country } from './gifts';
export type UsageSettings = {
  limit: number;
  period: 'day' | 'all';
  measuredFrom: number;
};
export type Allowance = UsageSettings & {
  used: number;
  remaining: number;
  isAdmin?: boolean;
};
export const VISITOR_COOKIE = 'musubi-visitor';
export const SITE_DAILY_IMAGES = 60;
export const SITE_DAILY_MUSIC = 20;
const DAY = 86400000,
  JST = 9 * 3600000;
export function japanDay(now = Date.now()) {
  return Math.floor((now + JST) / DAY);
}
export function usageDB() {
  const { DB } = env as unknown as { DB: D1Database };
  if (!DB) throw new APIError('The studio is unavailable.', 503, 'missing');
  return DB;
}
export async function settings(
  db = usageDB(),
  now = Date.now(),
): Promise<UsageSettings> {
  await db
    .prepare(
      "INSERT INTO app_settings (id,generation_limit,quota_period,measured_from) VALUES (1,10,'day',?) ON CONFLICT(id) DO NOTHING",
    )
    .bind(now)
    .run();
  const row = await db
    .prepare(
      'SELECT generation_limit,quota_period,measured_from FROM app_settings WHERE id=1',
    )
    .first<{
      generation_limit: number;
      quota_period: 'day' | 'all';
      measured_from: number;
    }>();
  if (!row) throw new APIError('Settings are unavailable.', 503);
  return {
    limit: row.generation_limit,
    period: row.quota_period,
    measuredFrom: row.measured_from,
  };
}
function cookieToken(request: Request) {
  const value = request.headers
    .get('cookie')
    ?.split(';')
    .map((v) => v.trim())
    .find((v) => v.startsWith(VISITOR_COOKIE + '='))
    ?.slice(VISITOR_COOKIE.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export async function registerVisit(request: Request, browserId: unknown) {
  if (typeof browserId !== 'string' || !/^[a-f0-9]{64}$/.test(browserId))
    throw new APIError('Invalid browser session.');
  const token = cookieToken(request) || browserId;
  const id = await digest(token),
    now = Date.now(),
    db = usageDB();
  await db
    .prepare(
      'INSERT INTO app_visitors (id,first_seen,last_seen) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen',
    )
    .bind(id, now, now)
    .run();
  const allowance = await visitorAllowance(id, db, now);
  return {
    allowance,
    cookie:
      VISITOR_COOKIE +
      '=' +
      token +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' +
      (new URL(request.url).protocol === 'https:' ? '; Secure' : ''),
  };
}
export async function visitorId(request: Request, db = usageDB()) {
  const token = cookieToken(request);
  if (!token) throw new APIError('Please reload the studio.', 401, 'visitor');
  const id = await digest(token);
  if (
    !(await db
      .prepare('SELECT id FROM app_visitors WHERE id=?')
      .bind(id)
      .first())
  )
    throw new APIError('Please reload the studio.', 401, 'visitor');
  return id;
}
export async function visitorAllowance(
  id: string,
  db = usageDB(),
  now = Date.now(),
): Promise<Allowance> {
  const config = await settings(db, now);
  const row = await db
    .prepare(
      "SELECT count(*) AS used FROM generation_runs WHERE visitor=? AND (status='success' OR (status='pending' AND lease_until>?)) AND (?='all' OR day=?)",
    )
    .bind(id, now, config.period, japanDay(now))
    .first<{ used: number }>();
  const used = row?.used || 0;
  return { ...config, used, remaining: Math.max(0, config.limit - used) };
}
export async function assertAllowance(request: Request, minimum = 1) {
  const db = usageDB();
  const id = await visitorId(request, db);
  const allowance = await visitorAllowance(id, db);
  if (allowance.remaining < minimum)
    throw new APIError(
      'This browser has reached its generation limit.',
      429,
      'quota',
    );
}
export async function reserveGeneration(request: Request, giftType: Country) {
  if (!isCountry(giftType)) throw new APIError('Invalid culture.');
  const db = usageDB(),
    visitor = await visitorId(request, db),
    now = Date.now();
  await settings(db, now);
  const id = crypto.randomUUID();
  // One SQLite write atomically checks both successful images and live reservations.
  const row = await db
    .prepare(
      "INSERT INTO generation_runs (id,visitor,gift_type,day,status,started,lease_until) SELECT ?,?,?,?,'pending',?,? WHERE (SELECT count(*) FROM generation_runs WHERE visitor=? AND (status='success' OR (status='pending' AND lease_until>?)) AND ((SELECT quota_period FROM app_settings WHERE id=1)='all' OR day=?)) < (SELECT generation_limit FROM app_settings WHERE id=1) RETURNING id",
    )
    .bind(
      id,
      visitor,
      giftType,
      japanDay(now),
      now,
      now + 15 * 60000,
      visitor,
      now,
      japanDay(now),
    )
    .first();
  if (!row)
    throw new APIError(
      'This browser has reached its generation limit.',
      429,
      'quota',
    );
  return id;
}
export async function finishGeneration(id: string, success: boolean) {
  const row = await usageDB()
    .prepare(
      "UPDATE generation_runs SET status=?,finished=? WHERE id=? AND status='pending' AND (?=0 OR lease_until>?) RETURNING id",
    )
    .bind(
      success ? 'success' : 'failed',
      Date.now(),
      id,
      success ? 1 : 0,
      Date.now(),
    )
    .first();
  if (!row) throw new APIError('Generation could not be recorded.', 503);
}
export async function updateSettings(data: unknown) {
  if (!data || typeof data !== 'object')
    throw new APIError('Invalid settings.');
  const raw = data as Record<string, unknown>;
  if (
    typeof raw.limit !== 'number' ||
    !Number.isInteger(raw.limit) ||
    raw.limit < 0 ||
    raw.limit > 500 ||
    typeof raw.period !== 'string' ||
    !['day', 'all'].includes(raw.period)
  )
    throw new APIError('Use a whole number from 0 to 500.');
  await settings();
  await usageDB()
    .prepare(
      'UPDATE app_settings SET generation_limit=?,quota_period=? WHERE id=1',
    )
    .bind(raw.limit, raw.period as string)
    .run();
}
export type AdminSnapshot = {
  settings: UsageSettings;
  siteDailyCap: number;
  siteMusicCap: number;
  visitors: number;
  creators: number;
  generated: number;
  today: number;
  failed: number;
  byGift: { giftType: Country; count: number }[];
  feedback: {
    category: string;
    rating: number | null;
    message: string;
    locale: string;
    created: number;
  }[];
};
export async function adminSnapshot(): Promise<AdminSnapshot> {
  const db = usageDB(),
    config = await settings(db),
    midnight = japanDay() * DAY - JST;
  const visitors = await db
    .prepare('SELECT count(*) AS n FROM app_visitors')
    .first<{ n: number }>();
  const counts = await db
    .prepare(
      "SELECT count(DISTINCT CASE WHEN status='success' THEN visitor END) AS creators,sum(CASE WHEN status='success' THEN 1 ELSE 0 END) AS generated,sum(CASE WHEN status='success' AND finished>=? THEN 1 ELSE 0 END) AS today,sum(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed FROM generation_runs",
    )
    .bind(midnight)
    .first<{
      creators: number;
      generated: number;
      today: number;
      failed: number;
    }>();
  const { results: byGift } = await db
    .prepare(
      "SELECT gift_type AS giftType,count(*) AS count FROM generation_runs WHERE status='success' GROUP BY gift_type",
    )
    .all<{ giftType: Country; count: number }>();
  const { results: feedback } = await db
    .prepare(
      'SELECT category,rating,message,locale,created FROM feedback ORDER BY created DESC LIMIT 30',
    )
    .all<AdminSnapshot['feedback'][number]>();
  return {
    settings: config,
    siteDailyCap: SITE_DAILY_IMAGES,
    siteMusicCap: SITE_DAILY_MUSIC,
    visitors: visitors?.n || 0,
    creators: counts?.creators || 0,
    generated: counts?.generated || 0,
    today: counts?.today || 0,
    failed: counts?.failed || 0,
    byGift: byGift.filter((r) => isCountry(r.giftType)),
    feedback,
  };
}
