import codes from './country-options.json';
import { countrySearchTerms, normalizeCountrySearch } from './country-search';
import { isLocale, type Locale } from './i18n';

const supported: Locale[] = ['en', 'ja', 'es', 'pt', 'hi'];
const scotland = ['Scotland', 'スコットランド', 'Escocia', 'Escócia', 'स्कॉटलैंड'];
let aliases: Map<string, string> | undefined;

/** Match the same stored names, codes and kana aliases as the country picker. */
export function countryCode(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) return;
  if (!aliases) {
    aliases = new Map();
    const names = supported.map(
      (locale) => new Intl.DisplayNames([locale], { type: 'region' }),
    );
    for (const code of codes) {
      const labels =
        code === 'GB-SCT'
          ? scotland
          : names.map((list) => list.of(code) || code);
      for (const alias of countrySearchTerms(code, labels))
        aliases.set(alias, code);
    }
  }
  return aliases.get(normalizeCountrySearch(value));
}

/** A starting suggestion only: an existing supported choice always wins. */
export function countryLanguage(country: unknown, preferred?: unknown): Locale {
  if (isLocale(preferred)) return preferred;
  const code = countryCode(country);
  if (!code || code === 'GB-SCT') return 'en';
  try {
    // Intl's likely-subtags data supplies the territory's usual language without
    // confusing a culture chosen for a gift with the person's home country.
    const language = new Intl.Locale('und-' + code).maximize().language;
    return isLocale(language) ? language : 'en';
  } catch {
    return 'en';
  }
}
