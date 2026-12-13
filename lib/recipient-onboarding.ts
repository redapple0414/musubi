import { displayLocaleForSpokenLanguage } from './spoken-language';
import type { OwnProfile } from './own-profile';
import { collectionKey } from './keepsakes';
import { cacheProfile } from './profile-client';
import { countryCode, countryLanguage } from './country-language';
import { isLocale, type Locale } from './i18n';

const LANGUAGE_KEY = 'musubi-language';
const INITIALIZED_KEY = 'musubi-recipient-profile-v1';
const initialized = new Map<string, Locale>();

export function isRegistrationComplete(profile: OwnProfile | null | undefined) {
  return !!profile?.name?.trim() && !!countryCode(profile.homeCountry);
}

/** Capture on the first client render, before any mount effect saves a default. */
export function initialRecipientLanguage(): Locale | undefined {
  if (typeof window === 'undefined') return;
  const requested = new URLSearchParams(window.location.search).get('lang');
  if (isLocale(requested)) return requested;
  try {
    const language = localStorage.getItem(LANGUAGE_KEY);
    if (isLocale(language)) return language;
  } catch {
    /* A denied browser store does not prevent registration. */
  }
}

/** Cache the canonical self-profile; the gift culture remains a separate field. */
export function rememberRecipientProfile(
  profile: OwnProfile,
  preferred?: Locale,
  spokenLanguage?: string,
) {
  const owner = collectionKey();
  let first = !initialized.has(owner);
  try {
    if (localStorage.getItem(INITIALIZED_KEY) === owner) first = false;
  } catch {
    /* Session fallback. */
  }
  let returningLocale = initialized.get(owner);
  if (!first) {
    try {
      const stored = localStorage.getItem(LANGUAGE_KEY);
      if (isLocale(stored)) returningLocale = stored;
    } catch {
      /* Keep this session's preference when storage is denied. */
    }
  }
  const locale = countryLanguage(
    profile.homeCountry,
    preferred ||
      (!first
        ? returningLocale
        : displayLocaleForSpokenLanguage(spokenLanguage)),
  );

  cacheProfile(profile);
  if (!isRegistrationComplete(profile)) return { locale, first: false };
  try {
    if (first) localStorage.setItem(LANGUAGE_KEY, locale);
    localStorage.setItem(INITIALIZED_KEY, owner);
  } catch {
    /* The server profile remains durable when local caching is blocked. */
  }
  initialized.set(owner, locale);
  while (initialized.size > 50)
    initialized.delete(initialized.keys().next().value!);
  return { locale, first };
}
