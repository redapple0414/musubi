import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { countryCode } from '@/lib/country-language';
import {
  encounterCountryLabel,
  type EncounterPerson,
} from '@/lib/encounter-view';
import SocialLinks from './social-links';
import CountryFlag from './country-flag';

const copy: Record<
  Locale,
  { profile: string; likes: string; wish: string; socials: string }
> = {
  ja: {
    profile: 'プロフィール',
    likes: '好きなもの',
    wish: '願い',
    socials: 'SNS',
  },
  en: {
    profile: 'Profile',
    likes: 'Likes',
    wish: 'Wish',
    socials: 'Social profiles',
  },
  es: {
    profile: 'Perfil',
    likes: 'Gustos',
    wish: 'Deseo',
    socials: 'Redes sociales',
  },
  pt: {
    profile: 'Perfil',
    likes: 'Gostos',
    wish: 'Desejo',
    socials: 'Redes sociais',
  },
  hi: {
    profile: 'प्रोफ़ाइल',
    likes: 'पसंद',
    wish: 'कामना',
    socials: 'सोशल प्रोफ़ाइल',
  },
};

/** The peer's published profile, separate from this owner's editable record. */
export default function EncounterPersonProfile({
  person,
  portrait,
  locale,
  compact = false,
  onNameClick,
  disabled = false,
}: {
  person: EncounterPerson;
  portrait: ReactNode;
  locale: Locale;
  compact?: boolean;
  onNameClick?: () => void;
  disabled?: boolean;
}) {
  const t = copy[locale];
  const bio = person.bio?.trim();
  const likes = person.likes?.trim();
  const wish = person.wish?.trim();
  return (
    <section
      className={
        'encounter-person-profile' +
        (compact ? ' encounter-profile-compact' : '')
      }
      aria-label={t.profile}
    >
      <div className="encounter-profile-header">
        {portrait}
        <div className="encounter-profile-identity">
          <h3>
            {onNameClick ? (
              <button
                type="button"
                className="encounter-person-name"
                disabled={disabled}
                onClick={onNameClick}
              >
                {person.name}
              </button>
            ) : (
              person.name
            )}
          </h3>
          {person.country && (
            <p className="encounter-profile-country">
              <CountryFlag code={countryCode(person.country)} />
              <span>{encounterCountryLabel(person.country, locale)}</span>
            </p>
          )}
        </div>
      </div>
      {bio && <p className="encounter-profile-bio">{bio}</p>}
      {(likes || wish) && (
        <dl className="encounter-profile-details">
          {likes && (
            <div>
              <dt>{t.likes}</dt>
              <dd>{likes}</dd>
            </div>
          )}
          {wish && (
            <div>
              <dt>{t.wish}</dt>
              <dd>{wish}</dd>
            </div>
          )}
        </dl>
      )}
      <SocialLinks links={person.socials} locale={locale} heading={t.socials} />
    </section>
  );
}
