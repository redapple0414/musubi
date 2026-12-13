import type { Locale } from './i18n';

/** Check the writing system of a phonetic reading without changing its sound. */
export function isReadingForLocale(reading: string, target: Locale): boolean {
  if (typeof reading !== 'string' || !reading.trim()) return false;
  const script =
    target === 'ja'
      ? /[\p{Script=Hiragana}\p{Script=Katakana}]/u
      : target === 'hi'
        ? /\p{Script=Devanagari}/u
        : /\p{Script=Latin}/u;
  let hasLetter = false;
  for (const character of reading.normalize('NFC').trim()) {
    if (target === 'ja' && character === 'ー') continue;
    if (/\p{L}/u.test(character)) {
      if (!script.test(character)) return false;
      hasLetter = true;
    } else if (/\p{M}/u.test(character)) {
      if (!script.test(character) && !/\p{Script=Inherited}/u.test(character))
        return false;
    } else if (
      !/[\p{Zs}\p{Dash_Punctuation}'’]/u.test(character) &&
      !(target === 'ja' && character === '・') &&
      !(target === 'hi' && /[\u200c\u200d]/u.test(character))
    )
      return false;
  }
  return hasLetter;
}
