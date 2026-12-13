'use client';
/* oxlint-disable next/no-img-element -- Only sanitized small JPEG profile avatars render here. */
/* oxlint-disable react/react-compiler -- Ignore profile loads that finish after the dialog closes or retries. */
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, UserRound, X } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import {
  publishedProfile,
  type PublishedProfile,
} from '@/lib/published-profile';
import { safeSenderProfile } from '@/lib/sender-profile';
import SenderProfileCard from './sender-profile';
import CountryFlag from './country-flag';
import { SocialLinks } from './social-links';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import './gift-sender-profile.css';

const copy = {
  ja: {
    sender: '贈り主',
    profile: 'プロフィール',
    open: 'プロフィールを見る',
    country: '国',
    wish: '願い',
    likes: '好きなもの',
    socials: 'SNS',
    loading: '読み込み中…',
    failed: '最新のプロフィールを読み込めませんでした。',
    retry: '再試行',
    close: '閉じる',
    scotland: 'スコットランド',
  },
  en: {
    sender: 'Sender',
    profile: 'Profile',
    open: 'View profile',
    country: 'Country',
    wish: 'Wish',
    likes: 'Likes',
    socials: 'Social profiles',
    loading: 'Loading…',
    failed: 'Could not load the latest profile.',
    retry: 'Retry',
    close: 'Close',
    scotland: 'Scotland',
  },
  es: {
    sender: 'De',
    profile: 'Perfil',
    open: 'Ver perfil',
    country: 'País',
    wish: 'Deseo',
    likes: 'Gustos',
    socials: 'Redes sociales',
    loading: 'Cargando…',
    failed: 'No se pudo cargar el perfil actualizado.',
    retry: 'Reintentar',
    close: 'Cerrar',
    scotland: 'Escocia',
  },
  pt: {
    sender: 'De',
    profile: 'Perfil',
    open: 'Ver perfil',
    country: 'País',
    wish: 'Desejo',
    likes: 'Gostos',
    socials: 'Redes sociais',
    loading: 'Carregando…',
    failed: 'Não foi possível carregar o perfil atualizado.',
    retry: 'Tentar novamente',
    close: 'Fechar',
    scotland: 'Escócia',
  },
  hi: {
    sender: 'भेजने वाला',
    profile: 'प्रोफ़ाइल',
    open: 'प्रोफ़ाइल देखें',
    country: 'देश',
    wish: 'कामना',
    likes: 'पसंद',
    socials: 'सोशल प्रोफ़ाइल',
    loading: 'लोड हो रहा है…',
    failed: 'नई प्रोफ़ाइल लोड नहीं हो सकी।',
    retry: 'फिर कोशिश करें',
    close: 'बंद करें',
    scotland: 'स्कॉटलैंड',
  },
} satisfies Record<Locale, Record<string, string>>;

function countryName(code: string, locale: Locale) {
  if (code === 'GB-SCT') return copy[locale].scotland;
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

export function ReadonlyProfileContent({
  profile: raw,
  locale,
}: {
  profile: PublishedProfile;
  locale: Locale;
}) {
  const profile = publishedProfile(raw, '', true);
  const sender = safeSenderProfile(profile);
  const t = copy[locale];
  return (
    <div className="readonly-profile-content">
      {sender ? (
        <SenderProfileCard
          profile={sender}
          name={profile.name}
          locale={locale}
        />
      ) : profile.name ? (
        <h3 className="readonly-profile-name" dir="auto">
          {profile.name}
        </h3>
      ) : null}
      {(profile.homeCountry || profile.wish || profile.likes) && (
        <dl className="readonly-profile-details">
          {profile.homeCountry && (
            <div>
              <dt>{t.country}</dt>
              <dd className="readonly-profile-country">
                <CountryFlag code={profile.homeCountry} />
                <span>{countryName(profile.homeCountry, locale)}</span>
              </dd>
            </div>
          )}
          {profile.likes && (
            <div>
              <dt>{t.likes}</dt>
              <dd dir="auto">{profile.likes}</dd>
            </div>
          )}
          {profile.wish && (
            <div>
              <dt>{t.wish}</dt>
              <dd dir="auto">{profile.wish}</dd>
            </div>
          )}
        </dl>
      )}
      <SocialLinks
        links={profile.socials}
        locale={locale}
        heading={t.socials}
      />
    </div>
  );
}

export default function GiftSenderProfile({
  initial,
  locale,
  loadProfile,
}: {
  initial: PublishedProfile;
  locale: Locale;
  loadProfile: (signal: AbortSignal) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState(() => publishedProfile(initial));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const revision = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const t = copy[locale];
  useEffect(
    () => () => {
      revision.current++;
      controller.current?.abort();
      clearTimeout(timer.current);
    },
    [],
  );

  function refresh() {
    controller.current?.abort();
    clearTimeout(timer.current);
    const request = new AbortController();
    const current = ++revision.current;
    controller.current = request;
    setLoading(true);
    setFailed(false);
    const deadline = setTimeout(() => {
      request.abort();
      if (current === revision.current) {
        setLoading(false);
        setFailed(true);
      }
    }, 10_000);
    timer.current = deadline;
    void Promise.resolve()
      .then(() => loadProfile(request.signal))
      .then((value) => {
        if (current === revision.current && !request.signal.aborted)
          setProfile(publishedProfile(value, initial.name, true));
      })
      .catch(() => {
        if (current === revision.current && !request.signal.aborted)
          setFailed(true);
      })
      .finally(() => {
        clearTimeout(deadline);
        if (timer.current === deadline) timer.current = undefined;
        if (current === revision.current && !request.signal.aborted)
          setLoading(false);
      });
  }
  const label = profile.name || t.sender;
  return (
    <section className="gift-sender-profile" aria-label={t.sender}>
      <span className="gift-sender-label">{t.sender}</span>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) refresh();
          else {
            revision.current++;
            controller.current?.abort();
            clearTimeout(timer.current);
          }
        }}
      >
        <DialogTrigger
          className="gift-sender-profile-trigger"
          aria-label={`${label} · ${t.open}`}
        >
          <span className="gift-sender-profile-icon" aria-hidden="true">
            {profile.avatar ? (
              <img src={profile.avatar} alt="" width={36} height={36} />
            ) : (
              <UserRound size={20} />
            )}
          </span>
          <span dir="auto">{label}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </DialogTrigger>
        <DialogContent
          className="keepsake-dialog gift-sender-profile-popup"
          showCloseButton={false}
        >
          <DialogTitle>{t.profile}</DialogTitle>
          <DialogDescription className="sr-only">
            {label} · {t.profile}
          </DialogDescription>
          <DialogClose
            className="gift-sender-profile-close"
            aria-label={t.close}
          >
            <X size={18} aria-hidden="true" />
          </DialogClose>
          <ReadonlyProfileContent profile={profile} locale={locale} />
          <output className="gift-sender-profile-status" aria-live="polite">
            {loading && t.loading}
            {failed && (
              <>
                <span>{t.failed}</span>
                <button type="button" onClick={refresh}>
                  {t.retry}
                </button>
              </>
            )}
          </output>
        </DialogContent>
      </Dialog>
    </section>
  );
}
