import { safeOwnProfile, type OwnProfile } from './own-profile';
import { safeSenderProfile } from './sender-profile';
import { safeSocialLinks } from './social-links';

export type PublishedProfile = Pick<
  OwnProfile,
  'name' | 'bio' | 'likes' | 'avatar' | 'socials' | 'homeCountry' | 'wish'
>;

/** Project only profile fields; gift inputs, ownership and encounter notes never cross this boundary. */
export function publishedProfile(
  raw: unknown,
  fallbackName = '',
  connectedFields = false,
): PublishedProfile {
  const profile = safeOwnProfile(raw);
  const fallback = safeOwnProfile({ name: fallbackName });
  return {
    name: profile?.name || fallback?.name || '',
    ...safeSenderProfile(profile),
    socials: safeSocialLinks(profile?.socials),
    ...(connectedFields && profile?.homeCountry
      ? { homeCountry: profile.homeCountry }
      : {}),
    ...(connectedFields && profile?.wish ? { wish: profile.wish } : {}),
  };
}
