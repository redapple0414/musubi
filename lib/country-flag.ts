import countries from './country-options.json';

const supported = new Set<string>(countries);

/** Local vector assets keep flags consistent across devices. */
export function countryFlagSource(code?: string): string | undefined {
  return code && supported.has(code)
    ? '/flags/' + code.toLowerCase() + '.svg'
    : undefined;
}
