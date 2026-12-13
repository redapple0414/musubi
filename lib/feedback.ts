import { env } from 'cloudflare:workers';
import { APIError } from './server-ai';
import { isLocale, type Locale } from './i18n';
import { isCountry, type Country } from './gifts';
import { isGiftType, type GiftType } from './gift-types';
import {
  feedbackQuestionKeys,
  normalizeFeedbackRatings,
  parseStoredFeedbackRatings,
  type FeedbackRatings,
} from './feedback-questions';

export type Feedback = {
  id: string;
  category: 'experience' | 'bug' | 'idea';
  rating: number | null;
  ratings: FeedbackRatings | null;
  message: string;
  locale: Locale;
  giftType: Country | GiftType | null;
  source: 'created' | 'received' | 'settings' | 'general';
};

export function validateFeedback(data: unknown): Feedback {
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new APIError('Invalid feedback.');
  const raw = data as Record<string, unknown>;
  if (
    typeof raw.id !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      raw.id,
    )
  )
    throw new APIError('Invalid feedback.');
  if (
    typeof raw.category !== 'string' ||
    !['experience', 'bug', 'idea'].includes(raw.category)
  )
    throw new APIError('Invalid category.');
  const rating = raw.rating == null ? null : raw.rating;
  if (
    rating !== null &&
    (typeof rating !== 'number' ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5)
  )
    throw new APIError('Invalid rating.');
  let ratings: FeedbackRatings | null;
  try {
    ratings = normalizeFeedbackRatings(raw.ratings);
  } catch {
    throw new APIError('Invalid ratings.');
  }
  if (typeof raw.message !== 'string' || raw.message.length > 2000)
    throw new APIError('Invalid comment.');
  const message = raw.message.trim();
  const hasRatings =
    ratings && feedbackQuestionKeys.some((key) => ratings[key] !== null);
  if (
    raw.category === 'experience'
      ? !rating && !hasRatings && !message
      : !message
  )
    throw new APIError('Please add a rating or comment.');
  if (!isLocale(raw.locale)) throw new APIError('Invalid language.');
  if (
    raw.giftType != null &&
    !isGiftType(raw.giftType) &&
    !isCountry(raw.giftType)
  )
    throw new APIError('Invalid gift type.');
  if (
    typeof raw.source !== 'string' ||
    !['created', 'received', 'settings', 'general'].includes(raw.source)
  )
    throw new APIError('Invalid source.');
  // Only this allowlist is retained: never store submitted names, photos or collection tokens.
  return {
    id: raw.id,
    category: raw.category as Feedback['category'],
    rating,
    ratings,
    message,
    locale: raw.locale,
    giftType:
      raw.giftType == null ? null : (raw.giftType as Country | GiftType),
    source: raw.source as Feedback['source'],
  };
}

export async function saveFeedback(request: Request, item: Feedback) {
  const { DB } = env as unknown as { DB: D1Database };
  if (!DB) throw new APIError('Feedback is temporarily unavailable.', 503);
  const ratings = item.ratings === null ? null : JSON.stringify(item.ratings);
  const read = () =>
    DB.prepare(
      'SELECT category,rating,ratings,message,locale,gift_type,source FROM feedback WHERE id=?',
    )
      .bind(item.id)
      .first<Record<string, unknown>>();
  const matches = (old: Record<string, unknown>) =>
    old.category === item.category &&
    old.rating === item.rating &&
    (old.ratings == null
      ? null
      : JSON.stringify(parseStoredFeedbackRatings(old.ratings))) === ratings &&
    old.message === item.message &&
    old.locale === item.locale &&
    old.gift_type === item.giftType &&
    old.source === item.source;
  const old = await read();
  if (old) {
    if (!matches(old)) throw new APIError('Feedback already submitted.', 409);
    return;
  }
  const day = Math.floor(Date.now() / 86400000);
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(
      (request.headers.get('cf-connecting-ip') || 'local') + ':' + day,
    ),
  );
  const client = Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
  for (const [scope, maximum] of [
    [client, 20],
    ['all', 1000],
  ] as const) {
    const count = await DB.prepare(
      'INSERT INTO upload_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count',
    )
      .bind('feedback:' + day + ':' + scope, (day + 2) * 86400000, maximum)
      .first();
    if (!count) throw new APIError('Please try again tomorrow.', 429, 'limit');
  }
  await DB.prepare(
    'INSERT INTO feedback (id,category,rating,ratings,message,locale,gift_type,source,created) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
  )
    .bind(
      item.id,
      item.category,
      item.rating,
      ratings,
      item.message,
      item.locale,
      item.giftType,
      item.source,
      Date.now(),
    )
    .run();
  const saved = await read();
  if (!saved || !matches(saved))
    throw new APIError('Feedback already submitted.', 409);
  await DB.prepare('DELETE FROM upload_limits WHERE expires < ?')
    .bind(Date.now())
    .run();
}
