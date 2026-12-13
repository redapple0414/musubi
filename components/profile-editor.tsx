'use client';
import '@/app/social-profiles-editor.css';
import '@/app/profile-editor.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { Profile } from '@/lib/gifts';
import { messages, type Locale } from '@/lib/i18n';
import { profileCopy } from '@/lib/profile-copy';
import { countryCode } from '@/lib/country-language';
import CountryFlag from './country-flag';
import { MAX_PROFILE_LIKES_LENGTH } from '@/lib/profile-likes';
import { normalizeSocialLinks } from '@/lib/social-links';
import { normalizeOwnProfile, REQUIRE_HOME_COUNTRY } from '@/lib/own-profile';
import CountrySelect from './country-select';
import ProfileAvatarPicker from './profile-avatar-picker';
import SocialProfilesEditor, {
  socialEditorCopy,
} from './social-profiles-editor';

export default function ProfileEditor({
  value,
  onChange,
  onSave,
  onCancel,
  locale,
  requireHomeCountry = REQUIRE_HOME_COUNTRY,
}: {
  value: Profile;
  onChange: (value: Profile) => void;
  onSave: (value: Profile) => void | Promise<void>;
  onCancel?: () => void;
  locale: Locale;
  requireHomeCountry?: boolean;
}) {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const t = messages[locale];
  const copy = profileCopy[locale];
  const flagCode = countryCode(value.homeCountry);
  const change = (patch: Partial<Profile>) => {
    setError('');
    onChange({ ...latest.current, ...patch });
  };
  async function save() {
    if (avatarBusy || saving) return;
    let next: Profile;
    try {
      const socials = normalizeSocialLinks(
        (latest.current.socials || []).filter((entry) => entry.username.trim()),
      );
      const introduction = normalizeOwnProfile(
        { ...latest.current, socials },
        { requireName: true, requireCountry: requireHomeCountry },
      );
      next = {
        country: latest.current.country,
        ...introduction,
        socials,
      };
    } catch {
      setError(socialEditorCopy[locale].invalid);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(next);
    } catch {
      setError(t.storage);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      className="profile-editor profile-dialog"
      aria-label={copy.title}
      aria-busy={saving || avatarBusy}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {onCancel && (
        <div className="profile-editor-navigation">
          <button
            type="button"
            className="profile-editor-back"
            aria-label={t.back}
            title={t.back}
            onClick={onCancel}
            disabled={saving}
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </button>
        </div>
      )}
      <fieldset disabled={saving}>
        <ProfileAvatarPicker
          value={value.avatar}
          onChange={(avatar) => change({ avatar })}
          onBusy={setAvatarBusy}
          locale={locale}
          trailing={
            flagCode ? (
              <span
                className="profile-country-flag"
                role="img"
                aria-label={value.homeCountry}
              >
                <CountryFlag code={flagCode} />
              </span>
            ) : undefined
          }
        />
        <label className="field">
          <span>{t.yourName}</span>
          <input
            type="text"
            value={value.name}
            maxLength={60}
            required
            autoComplete="name"
            onChange={(event) => change({ name: event.target.value })}
            disabled={saving}
          />
        </label>
        <CountrySelect
          showSelectedFlag={false}
          label={
            {
              ja: 'あなたの国',
              en: 'Your country',
              es: 'Tu país',
              pt: 'Seu país',
              hi: 'आपका देश',
            }[locale]
          }
          value={value.homeCountry || ''}
          onChange={(homeCountry) => change({ homeCountry })}
          locale={locale}
          optionalLabel={requireHomeCountry ? undefined : t.optional}
        />
        <label className="field">
          <span>
            {copy.likes} <small>{t.optional}</small>
          </span>
          <input
            value={value.likes || ''}
            maxLength={MAX_PROFILE_LIKES_LENGTH}
            onChange={(event) => change({ likes: event.target.value })}
          />
        </label>
        <label className="field profile-bio-field">
          <span>
            {copy.bio} <small>{t.optional}</small>
          </span>
          <textarea
            value={value.bio || ''}
            maxLength={300}
            rows={3}
            onChange={(event) => change({ bio: event.target.value })}
          />
        </label>
        <label className="field">
          <span>
            {
              {
                ja: '願い',
                en: 'My wish',
                es: 'Mi deseo',
                pt: 'Meu desejo',
                hi: 'मेरी इच्छा',
              }[locale]
            }{' '}
            <small>{t.optional}</small>
          </span>
          <input
            value={value.wish || ''}
            maxLength={150}
            onChange={(event) => change({ wish: event.target.value })}
          />
        </label>
        <SocialProfilesEditor
          showNote={false}
          value={value.socials || []}
          onChange={(socials) => change({ socials })}
          locale={locale}
        />
        {error && (
          <p className="profile-social-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile-editor-actions">
          <button
            type="submit"
            className="primary"
            disabled={
              saving ||
              avatarBusy ||
              !value.name.trim() ||
              (requireHomeCountry && !value.homeCountry)
            }
          >
            {copy.save}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
