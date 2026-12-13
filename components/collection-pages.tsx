'use client';
import { initialDisplayLocale } from '@/lib/display-language';
import '@/app/collection-parity.css';
import '@/app/received-gift-gallery.css';
/* oxlint-disable next/no-img-element -- Private artwork uses authenticated blob URLs. */
/* oxlint-disable react/react-compiler -- Collection and language state are synchronized with browser storage. */
import { useEffect, useState, useCallback, useRef } from 'react';
import { NativeLink as Link } from '@/components/native-link';
import { Gift } from 'lucide-react';
import { CollectionPanel, useObjectURL } from './keepsake-ui';
import { HeaderActions } from './header-actions';
import { getGift } from '@/lib/gift-catalog';
import { resolveGiftType } from '@/lib/gift-types';
import { collectionMessages } from '@/lib/collection-i18n';
import { keepsakeMessages } from '@/lib/keepsake-i18n';
import { culture as cultureCopy, messages, type Locale } from '@/lib/i18n';
import { peopleUI } from '@/lib/people-ui';
import { flushPendingReceived } from '@/lib/received-auto-save';
import { checked, collectionFetch, type PublicGift } from '@/lib/keepsakes';
import { cachedProfile, PROFILE_UPDATED } from '@/lib/profile-client';
import { creationCulture } from '@/lib/creation-culture';
import type { Country } from '@/lib/gifts';
import CountryFlag from './country-flag';
const cultureFlagCodes: Record<PublicGift['country'], string> = {
  japan: 'JP',
  scotland: 'GB-SCT',
  india: 'IN',
  mexico: 'MX',
  trinidad: 'TT',
};
const giftCultureLabels: Record<Locale, string> = {
  en: 'Gift culture',
  ja: '贈り物の文化',
  es: 'Cultura del regalo',
  pt: 'Cultura do presente',
  hi: 'उपहार की संस्कृति',
};
function ReceivedCard({ gift, locale }: { gift: PublicGift; locale: Locale }) {
  const [photo, setPhoto] = useState<Blob | null>(null),
    [missing, setMissing] = useState(false);
  const ref = useRef<HTMLAnchorElement>(null),
    url = useObjectURL(photo);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (!gift.image || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void collectionFetch('/api/received/' + gift.id + '?media=image', {
          signal: controller.signal,
        })
          .then(checked)
          .then((r) => r.blob())
          .then((b) => {
            if (active) setPhoto(b);
          })
          .catch(() => {
            if (active) setMissing(true);
          });
      },
      { rootMargin: '150px' },
    );
    observer.observe(ref.current);
    return () => {
      active = false;
      observer.disconnect();
      controller.abort();
    };
  }, [gift.id, gift.image]);
  const t = keepsakeMessages[locale];
  const giftName = getGift(
    resolveGiftType(gift.country, gift.giftType),
    locale,
  ).name;
  const title = gift.giver?.trim() || giftName;
  const flagLabel =
    giftCultureLabels[locale] +
    ': ' +
    cultureCopy(locale, gift.country).country;
  return (
    <Link
      ref={ref}
      className={'received-card culture-' + gift.country}
      href={'/received/' + gift.id + '?lang=' + locale}
    >
      <div className="received-cover">
        {url ? (
          <img src={url} alt={messages[locale].artAlt} />
        ) : (
          <div className="received-gift-placeholder">
            <Gift size={32} aria-hidden="true" />
            <span>{missing ? t.retry : giftName}</span>
          </div>
        )}
      </div>
      <div className="received-copy">
        <h2 dir="auto">{title}</h2>
        <span className="received-culture-flag" title={flagLabel}>
          <CountryFlag code={cultureFlagCodes[gift.country]} />
          <span className="sr-only">{flagLabel}</span>
        </span>
        <div className="created-gift-meta">
          <time dateTime={new Date(gift.created).toISOString()}>
            {new Date(gift.created).toLocaleDateString(locale)}
          </time>
        </div>
      </div>
    </Link>
  );
}
export default function CollectionPage({
  kind,
}: {
  kind: 'people' | 'received';
}) {
  const [locale, setLocale] = useState<Locale>('en'),
    [culture, setCulture] = useState<Country | undefined>(),
    [gifts, setGifts] = useState<PublicGift[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const t = collectionMessages[locale],
    kt = keepsakeMessages[locale],
    pt = peopleUI[locale];
  const loadRevision = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  useEffect(() => {
    setLocale(initialDisplayLocale());
    const refreshCulture = () => setCulture(creationCulture(cachedProfile()));
    refreshCulture();
    window.addEventListener(PROFILE_UPDATED, refreshCulture);
    return () => window.removeEventListener(PROFILE_UPDATED, refreshCulture);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const load = useCallback(async () => {
    if (kind !== 'received') return;
    const revision = ++loadRevision.current;
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    const current = () =>
      revision === loadRevision.current && !controller.signal.aborted;
    setBusy(true);
    setError(false);
    try {
      // A gift opened just before navigating here finishes receiving first.
      await flushPendingReceived();
      if (!current()) return;
      const data = (await collectionFetch('/api/received', {
        signal: controller.signal,
      })
        .then(checked)
        .then((r) => r.json())) as { gifts: PublicGift[] };
      if (current()) setGifts(data.gifts);
    } catch {
      if (current()) setError(true);
    } finally {
      if (current()) setBusy(false);
      if (loadController.current === controller) loadController.current = null;
    }
  }, [kind]);
  useEffect(() => {
    void load();
    if (kind !== 'received') return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      loadRevision.current += 1;
      loadController.current?.abort();
      loadController.current = null;
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [kind, load]);
  return (
    <main
      className={
        'culture-shell culture-' +
        (culture || 'neutral') +
        ' collection-page' +
        (kind === 'people' ? ' encounter-page' : '')
      }
    >
      <header className="topbar">
        <Link className="brand" href={'/?lang=' + locale} aria-label="musubi">
          <img
            className="musubi-mark"
            src="/musubi-knot.png"
            width={40}
            height={40}
            alt=""
          />
          <span className="wordmark">musubi</span>
        </Link>
        <HeaderActions
          locale={locale}
          current={kind}
          onChange={(l) => {
            setLocale(l);
            try {
              localStorage.setItem('musubi-language', l);
            } catch {
              setError(true);
            }
          }}
        />
      </header>
      {kind === 'people' ? (
        <CollectionPanel
          locale={locale}
          onNew={() => {
            location.href = '/?lang=' + locale;
          }}
          onUse={(r) => {
            location.href = '/?encounter=' + r.id + '&lang=' + locale;
          }}
        />
      ) : (
        <section className="received-collection received-link-collection">
          <div className="collection-heading simple-collection-heading">
            <h1>
              {t.received}
              <small>{gifts.length}</small>
            </h1>
          </div>
          {busy && <output>{kt.loading}</output>}
          {error && (
            <div role="alert" className="inline-error">
              <p>{kt.cloudError}</p>
              <button className="ghost" onClick={() => void load()}>
                {kt.retry}
              </button>
            </div>
          )}
          {!busy && !error && gifts.length === 0 && (
            <div className="received-empty">
              <p>{pt.receivedEmpty}</p>
            </div>
          )}
          <div className="received-grid">
            {gifts.map((g) => (
              <ReceivedCard key={g.id} gift={g} locale={locale} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
