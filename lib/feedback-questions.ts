export const feedbackQuestionKeys = [
  'makeFriends',
  'icebreaker',
  'commonGround',
  'culturalExchange',
] as const;

export type FeedbackQuestionKey = (typeof feedbackQuestionKeys)[number];
export type FeedbackRatings = Record<FeedbackQuestionKey, number | null>;

// Shared with browser UI; keep this module free of server bindings and secrets.
export function normalizeFeedbackRatings(
  value: unknown,
): FeedbackRatings | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid ratings.');
  const raw = value as Record<string, unknown>;
  if (
    Object.keys(raw).some((key) => !feedbackQuestionKeys.some((q) => q === key))
  )
    throw new Error('Invalid rating question.');
  const ratings = {} as FeedbackRatings;
  for (const question of feedbackQuestionKeys) {
    const rating = Object.hasOwn(raw, question) ? raw[question] : null;
    if (
      rating !== null &&
      (typeof rating !== 'number' ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5)
    )
      throw new Error('Invalid rating.');
    ratings[question] = rating;
  }
  return ratings;
}

export function parseStoredFeedbackRatings(
  value: unknown,
): FeedbackRatings | null {
  if (typeof value !== 'string') return null;
  try {
    return normalizeFeedbackRatings(JSON.parse(value));
  } catch {
    return null;
  }
}
