import { normalizeProfileLikes, safeProfileLikes } from './profile-likes';
import { countryCode } from './country-language';
import { normalizeSenderProfile, safeSenderProfile } from './sender-profile';
import {
  normalizeSocialLinks,
  safeSocialLinks,
  type SocialLink,
} from './social-links';

export type OwnProfile = {
  name: string;
  homeCountry?: string;
  bio?: string;
  likes?: string;
  wish?: string;
  avatar?: string;
  socials?: SocialLink[];
};
export const REQUIRE_HOME_COUNTRY = true;
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function text(value: unknown, max: number) {
  if (value == null) return '';
  if (
    typeof value !== 'string' ||
    value.length > max ||
    // oxlint-disable-next-line eslint/no-control-regex -- Reject non-text control characters in stored profile fields.
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)
  )
    throw new Error('Invalid profile text');
  return value.trim();
}
export function normalizeOwnProfile(
  raw: unknown,
  options: { requireName?: boolean; requireCountry?: boolean } = {},
): OwnProfile {
  if (
    !object(raw) ||
    ['owner', 'ownerId', 'peerOwner'].some((key) => key in raw)
  )
    throw new Error('Invalid profile');
  const name = text(raw.name, 60);
  const wish = text(raw.wish, 150);
  const likes = normalizeProfileLikes(raw.likes);
  const homeCountry = countryCode(raw.homeCountry);
  if ((options.requireName ?? true) && !name)
    throw new Error('Name is required');
  if ((options.requireCountry ?? REQUIRE_HOME_COUNTRY) && !homeCountry)
    throw new Error('Country is required');
  if (raw.homeCountry && !homeCountry) throw new Error('Invalid country');
  return {
    name,
    ...normalizeSenderProfile(raw),
    ...(likes ? { likes } : {}),
    ...(homeCountry ? { homeCountry } : {}),
    ...(wish ? { wish } : {}),
    socials: normalizeSocialLinks(raw.socials),
  };
}
export function safeOwnProfile(raw: unknown): OwnProfile | null {
  if (!object(raw)) return null;
  let name = '',
    wish = '';
  try {
    name = text(raw.name, 60);
  } catch {
    /* Invalid legacy fields are omitted independently. */
  }
  try {
    wish = text(raw.wish, 150);
  } catch {
    /* Invalid legacy fields are omitted independently. */
  }
  const homeCountry = countryCode(raw.homeCountry);
  const likes = safeProfileLikes(raw.likes);
  return {
    name,
    ...safeSenderProfile(raw),
    ...(likes ? { likes } : {}),
    ...(homeCountry ? { homeCountry } : {}),
    ...(wish ? { wish } : {}),
    socials: safeSocialLinks(raw.socials),
  };
}
export function isCompleteOwnProfile(raw: unknown) {
  const profile = safeOwnProfile(raw);
  return !!profile?.name && (!REQUIRE_HOME_COUNTRY || !!profile.homeCountry);
}
