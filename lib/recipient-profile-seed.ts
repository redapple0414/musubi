import { safeOwnProfile, type OwnProfile } from './own-profile';

/** Gift inputs may suggest identity, but never register somebody else's personal profile. */
export function recipientProfileSeed(
  raw: unknown,
  fallbackName?: unknown,
): OwnProfile {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const identity = safeOwnProfile({
    name: input.name,
    homeCountry: input.homeCountry,
  });
  const fallback = safeOwnProfile({ name: fallbackName });
  return {
    name: identity?.name || fallback?.name || '',
    ...(identity?.homeCountry ? { homeCountry: identity.homeCountry } : {}),
  };
}
