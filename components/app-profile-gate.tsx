'use client';
import {
  DISPLAY_LANGUAGE_UPDATED,
  initialDisplayLocale,
} from '@/lib/display-language';
/* oxlint-disable react/react-compiler -- Registration follows browser identity and route navigation. */
import { useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { type Locale } from '@/lib/i18n';
import { isCompleteOwnProfile, type OwnProfile } from '@/lib/own-profile';
import {
  cachedProfile,
  cacheProfile,
  readRemoteProfile,
  saveRemoteProfile,
} from '@/lib/profile-client';
import ProfileRegistration from './profile-registration';
import '@/app/profile-gate.css';

export default function AppProfileGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  // A shared gift must seed its recipient before registration is checked.
  const gift = /^\/(?:gift|received)\/[a-f0-9-]+\/?$/.test(path || '');
  const exempt = gift || /^\/(?:admin|api|account)(?:\/|$)/.test(path || '');
  const [status, setStatus] = useState<
    'loading' | 'register' | 'ready' | 'error'
  >('loading');
  const [initial, setInitial] = useState<OwnProfile | null>(null);
  const [locale, setLocale] = useState<Locale>('en');
  const [retry, setRetry] = useState(0);
  const [profileRevision, setProfileRevision] = useState(0);
  useEffect(() => {
    const language = () => setLocale(initialDisplayLocale());
    window.addEventListener(DISPLAY_LANGUAGE_UPDATED, language);
    return () => window.removeEventListener(DISPLAY_LANGUAGE_UPDATED, language);
  }, []);
  useEffect(() => {
    if (exempt) return;
    let active = true;
    setStatus('loading');
    setLocale(initialDisplayLocale());
    void (async () => {
      try {
        let profile = await readRemoteProfile();
        if (!active) return;
        // Preserve a name already registered in an older release.
        const legacy = !profile ? cachedProfile() : null;
        if (legacy && isCompleteOwnProfile(legacy))
          profile = await saveRemoteProfile(legacy, { onlyIfMissing: true });
        if (!active) return;
        if (profile) cacheProfile(profile);
        setInitial(profile || legacy);
        setStatus(isCompleteOwnProfile(profile) ? 'ready' : 'register');
      } catch {
        if (active) setStatus('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [exempt, path, retry]);
  if (exempt) return <>{children}</>;
  const ready = status === 'ready';
  return (
    <>
      <div
        key={profileRevision}
        inert={!ready || undefined}
        aria-hidden={!ready || undefined}
      >
        {children}
      </div>
      {status === 'register' && (
        <ProfileRegistration
          initial={initial}
          locale={locale}
          onSave={async (value) => {
            const profile = await saveRemoteProfile(value);
            setInitial(profile);
            setProfileRevision((revision) => revision + 1);
            setStatus('ready');
          }}
        />
      )}
      {(status === 'loading' || status === 'error') && (
        <output className="profile-gate-status">
          {status === 'loading' ? (
            <span
              className="profile-gate-spinner"
              aria-label={locale === 'ja' ? '読み込み中' : 'Loading'}
            />
          ) : (
            <div>
              <p>
                {locale === 'ja'
                  ? 'プロフィールを読み込めませんでした。'
                  : 'Unable to load your profile.'}
              </p>
              <button
                className="primary"
                onClick={() => setRetry((value) => value + 1)}
              >
                {locale === 'ja' ? 'もう一度試す' : 'Try again'}
              </button>
            </div>
          )}
        </output>
      )}
    </>
  );
}
