import { countryCode } from './country-language';
import { countrySearchTerms, normalizeCountrySearch } from './country-search';
import { encounterCountryLabel } from './encounter-view';
import type { Locale } from './i18n';

type SearchablePerson = {
  name: string;
  country?: string;
  likes?: string;
  bio?: string;
  wish?: string;
  place?: string;
  notes?: string;
};

const locales: Locale[] = ['en', 'ja', 'es', 'pt', 'hi'];
const countryTerms = new Map<string, string[]>();

function searchableCountry(country: string) {
  const cached = countryTerms.get(country);
  if (cached) return cached;
  const code = countryCode(country);
  const terms = code
    ? countrySearchTerms(code, [
        country,
        ...locales.map((locale) => encounterCountryLabel(code, locale)),
      ])
    : [normalizeCountrySearch(country)];
  if (countryTerms.size >= 256) countryTerms.clear();
  countryTerms.set(country, terms);
  return terms;
}

/** Search only the contacts already loaded for this owner, without changing them. */
export function filterEncounterPeople<T extends SearchablePerson>(
  records: T[],
  query: string,
): T[] {
  const keywords = query
    .trim()
    .split(/\s+/u)
    .map(normalizeCountrySearch)
    .filter(Boolean);
  if (!keywords.length) return records;
  return records.filter((person) => {
    const fields = [
      person.name,
      person.likes,
      person.bio,
      person.wish,
      person.place,
      person.notes,
    ]
      .filter((value): value is string => typeof value === 'string')
      .map(normalizeCountrySearch);
    fields.push(...searchableCountry(person.country || ''));
    return keywords.every((keyword) =>
      fields.some((field) => field.includes(keyword)),
    );
  });
}
