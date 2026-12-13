import type { Locale } from './i18n';
export const speechLanguages = [
  ['ja-JP', '日本語'],
  ['en-US', 'English'],
  ['ar-SA', 'العربية'],
  ['es-MX', 'Español'],
  ['pt-BR', 'Português'],
  ['hi-IN', 'हिन्दी'],
  ['zh-CN', '中文'],
  ['ko-KR', '한국어'],
  ['fr-FR', 'Français'],
  ['de-DE', 'Deutsch'],
  ['it-IT', 'Italiano'],
  ['ru-RU', 'Русский'],
  ['tr-TR', 'Türkçe'],
  ['fa-IR', 'فارسی'],
  ['ur-PK', 'اردو'],
  ['bn-BD', 'বাংলা'],
  ['th-TH', 'ไทย'],
  ['vi-VN', 'Tiếng Việt'],
  ['id-ID', 'Bahasa Indonesia'],
] as const;
export function isSpokenLanguage(raw: unknown): raw is string {
  return (
    typeof raw === 'string' && speechLanguages.some(([code]) => code === raw)
  );
}
/** Unset is distinct from English: only an explicit choice/recording seeds a language. */
export function normalizeSpokenLanguage(raw: unknown): string | undefined {
  return isSpokenLanguage(raw) ? raw : undefined;
}

const preferenceKey = 'musubi-spoken-language';
type LanguageStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Remember only the language choice, never audio or the spoken name. */
export function readSpokenLanguagePreference(
  storage?: LanguageStorage,
): string | undefined {
  try {
    return normalizeSpokenLanguage(
      (storage || globalThis.localStorage)?.getItem(preferenceKey),
    );
  } catch {
    return undefined;
  }
}

export function rememberSpokenLanguage(
  language: string,
  storage?: LanguageStorage,
) {
  if (!isSpokenLanguage(language)) return;
  try {
    (storage || globalThis.localStorage)?.setItem(preferenceKey, language);
  } catch {
    // Private browsing or full storage must not interrupt name input.
  }
}
export function defaultSpeechLanguage(locale: Locale): string {
  return { ja: 'ja-JP', en: 'en-US', es: 'es-MX', pt: 'pt-BR', hi: 'hi-IN' }[
    locale
  ];
}
export function displayLocaleForSpokenLanguage(
  raw: unknown,
): Locale | undefined {
  const language = normalizeSpokenLanguage(raw);
  if (!language) return undefined;
  const primary = language.split('-')[0];
  return ['ja', 'en', 'es', 'pt', 'hi'].includes(primary)
    ? (primary as Locale)
    : 'en';
}
