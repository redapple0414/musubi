import { isLocale, type Locale } from './i18n';

export const DISPLAY_LANGUAGE_UPDATED = 'musubi-display-language-updated';

/** Explicit UI choices remain separate from a person's profile or gift data. */
export function setDisplayLocale(locale: Locale): void {
  if (!isLocale(locale) || typeof window === 'undefined') return;
  try {
    localStorage.setItem('musubi-language', locale);
  } catch {
    // The URL and live UI can still follow this choice without browser storage.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('lang', locale);
    window.history.replaceState(window.history.state, '', url);
  } catch {
    // The current screen can still use the selection if navigation is restricted.
  }
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
  window.dispatchEvent(
    new CustomEvent(DISPLAY_LANGUAGE_UPDATED, { detail: locale }),
  );
}

/** Browser language is not a preference: an unspecified first visit starts in English. */
export function selectDisplayLocale(
  requested: unknown,
  stored: unknown,
): Locale {
  return isLocale(requested) ? requested : isLocale(stored) ? stored : 'en';
}

export function initialDisplayLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  let requested: string | null = null;
  try {
    requested = new URLSearchParams(window.location.search).get('lang');
  } catch {
    // Saved preferences remain usable if the location is unavailable.
  }
  let stored: string | null = null;
  try {
    stored = localStorage.getItem('musubi-language');
  } catch {
    // The URL choice still works when browser storage is unavailable.
  }
  return selectDisplayLocale(requested, stored);
}
