/** Matches the existing recipient/giver preference limit used by gift creation. */
export const MAX_PROFILE_LIKES_LENGTH = 150;

export function normalizeProfileLikes(raw: unknown): string | undefined {
  if (raw == null || raw === '') return undefined;
  if (
    typeof raw !== 'string' ||
    raw.length > MAX_PROFILE_LIKES_LENGTH ||
    // oxlint-disable-next-line eslint/no-control-regex -- Keep stored preferences as plain text.
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(raw)
  )
    throw new Error('Invalid profile preferences');
  return raw.replace(/\r\n?/g, '\n').trim() || undefined;
}

export function safeProfileLikes(raw: unknown): string | undefined {
  try {
    return normalizeProfileLikes(raw);
  } catch {
    return undefined;
  }
}
