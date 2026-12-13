import { idPattern, type Encounter } from './keepsakes';
import type { Locale } from './i18n';
import type { SocialLink } from './social-links';

export type EncounterPerson = Encounter & {
  bio?: string;
  wish?: string;
  avatar?: string;
  linked?: boolean;
  socials?: SocialLink[];
};

const scotland: Record<Locale, string> = {
  en: 'Scotland',
  ja: 'スコットランド',
  es: 'Escocia',
  pt: 'Escócia',
  hi: 'स्कॉटलैंड',
};

export function encounterCountryLabel(country: string, locale: Locale): string {
  if (country === 'GB-SCT') return scotland[locale];
  if (!/^[A-Z]{2}$/i.test(country)) return country;
  try {
    return (
      new Intl.DisplayNames([locale], { type: 'region' }).of(
        country.toUpperCase(),
      ) || country
    );
  } catch {
    return country;
  }
}

/** Only the shared meeting place and this owner's private notes are editable. */
export function encounterRecordForm(
  record: Pick<EncounterPerson, 'id' | 'place' | 'notes'>,
  changes: { placeChanged?: boolean; notesChanged?: boolean } = {},
): FormData {
  if (!idPattern.test(record.id)) throw new Error('invalidEncounter');
  const form = new FormData();
  form.set('id', record.id);
  if (changes.placeChanged !== false) form.set('place', record.place || '');
  if (changes.notesChanged !== false) form.set('notes', record.notes || '');
  return form;
}
