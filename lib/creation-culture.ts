import type { Country } from './gifts';
import { countryCode } from './country-language';
import type { OwnProfile } from './own-profile';

/** Countries with a supported creation culture; also used for the informational list. */
export const creationCountries = {
  JP: 'japan',
  'GB-SCT': 'scotland',
  IN: 'india',
  MX: 'mexico',
  TT: 'trinidad',
} as const satisfies Record<string, Country>;

/** A culture follows the registered country, independently of the display language. */
export function creationCulture(
  profile: Pick<OwnProfile, 'homeCountry'> | null,
): Country | undefined {
  const code = countryCode(profile?.homeCountry);
  return (creationCountries as Record<string, Country>)[code || ''];
}
