'use client';
/* oxlint-disable react/react-compiler -- This small history follows authenticated collection and local storage. */
/* oxlint-disable next/no-img-element -- Private artwork uses authenticated blob URLs. */
import { useEffect, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { collectionFetch, collectionKey, checked } from '@/lib/keepsakes';
import { readGifts } from '@/lib/storage';
import { PROFILE_UPDATED } from '@/lib/profile-client';
import type { SavedGift } from '@/lib/gifts';
import {
  encounterCreatedGifts,
  type EncounterGiftSummary,
  type EncounterHistoryGift,
} from '@/lib/encounter-gifts';
import './encounter-gift-history.css';

const copy = {
  ja: {
    heading: '贈り物',
    created: 'この人に作った贈り物',
    received: 'この人からもらった贈り物',
    empty: 'まだありません。',
    loading: '読み込み中…',
    failed: '一部の贈り物を読み込めませんでした。',
    retry: '再試行',
    gift: '贈り物',
  },
  en: {
    heading: 'Gifts',
    created: 'Created for them',
    received: 'Received from them',
    empty: 'No gifts yet.',
    loading: 'Loading…',
    failed: 'Some gifts could not be loaded.',
    retry: 'Retry',
    gift: 'Gift',
  },
  es: {
    heading: 'Regalos',
    created: 'Creados para esta persona',
    received: 'Recibidos de esta persona',
    empty: 'Aún no hay regalos.',
    loading: 'Cargando…',
    failed: 'No se pudieron cargar algunos regalos.',
    retry: 'Reintentar',
    gift: 'Regalo',
  },
  pt: {
    heading: 'Presentes',
    created: 'Criados para esta pessoa',
    received: 'Recebidos desta pessoa',
    empty: 'Ainda não há presentes.',
    loading: 'Carregando…',
    failed: 'Não foi possível carregar alguns presentes.',
    retry: 'Tentar novamente',
    gift: 'Presente',
  },
  hi: {
    heading: 'उपहार',
    created: 'उनके लिए बनाए',
    received: 'उनसे मिले',
    empty: 'अभी कोई उपहार नहीं।',
    loading: 'लोड हो रहा है…',
    failed: 'कुछ उपहार लोड नहीं हो सके।',
    retry: 'फिर कोशिश करें',
    gift: 'उपहार',
  },
} satisfies Record<Locale, Record<string, string>>;

export function EncounterHistoryCard({
  gift,
  received,
  locale,
}: {
  gift: EncounterHistoryGift;
  received: boolean;
  locale: Locale;
}) {
  const [url, setURL] = useState('');
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    let active = true,
      objectURL = '';
    const controller = new AbortController();
    const identity = collectionKey();
    const apply = (blob: Blob) => {
      resetIdentity();
      if (active && collectionKey() === identity) {
        objectURL = URL.createObjectURL(blob);
        setURL(objectURL);
      }
    };
    const resetIdentity = () => {
      if (collectionKey() !== identity) {
        active = false;
        controller.abort();
        if (objectURL) {
          URL.revokeObjectURL(objectURL);
          objectURL = '';
        }
        setURL('');
      }
    };
    window.addEventListener('storage', resetIdentity);
    window.addEventListener('focus', resetIdentity);
    window.addEventListener(PROFILE_UPDATED, resetIdentity);
    const stop = () => {
      active = false;
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
      window.removeEventListener('storage', resetIdentity);
      window.removeEventListener('focus', resetIdentity);
      window.removeEventListener(PROFILE_UPDATED, resetIdentity);
    };
    setURL('');
    if (gift.localImage) {
      apply(gift.localImage);
      return stop;
    }
    if (!gift.image || !ref.current) return stop;
    const load = () => {
      resetIdentity();
      if (!active || collectionKey() !== identity) return;
      const mediaId = received ? gift.id : gift.sharedId || gift.id;
      void collectionFetch(
        '/api/' +
          (received ? 'received/' : 'gifts/') +
          encodeURIComponent(mediaId) +
          '?media=image',
        { signal: controller.signal },
      )
        .then(checked)
        .then((response) => response.blob())
        .then(apply)
        .catch(() => {});
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return stop;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: '100px' },
    );
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [gift.id, gift.image, gift.localImage, gift.sharedId, received]);
  const title = gift.title || copy[locale].gift;
  const date = new Date(gift.created).toLocaleDateString(locale);
  return (
    <a
      ref={ref}
      className="encounter-history-card"
      aria-label={title + ' · ' + date}
      href={
        '/' +
        (received ? 'received/' : 'created/') +
        encodeURIComponent(gift.id) +
        '?lang=' +
        locale
      }
    >
      <span className="encounter-history-cover">
        {url ? <img src={url} alt="" /> : <Gift size={26} aria-hidden="true" />}
      </span>
      <time dateTime={new Date(gift.created).toISOString()}>{date}</time>
    </a>
  );
}

export default function EncounterGiftHistory({
  encounterId,
  locale,
}: {
  encounterId: string;
  locale: Locale;
}) {
  const [tab, setTab] = useState<'created' | 'received'>('created');
  const [local, setLocal] = useState<SavedGift[]>([]);
  const [remote, setRemote] = useState<{
    created: EncounterGiftSummary[];
    received: EncounterGiftSummary[];
  }>({ created: [], received: [] });
  const [busy, setBusy] = useState(true),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  const t = copy[locale];
  useEffect(() => {
    let active = true;
    const identity = collectionKey();
    const controller = new AbortController();
    const resetIdentity = () => {
      if (collectionKey() === identity) return;
      active = false;
      controller.abort();
      setLocal([]);
      setRemote({ created: [], received: [] });
      setBusy(false);
      setFailed(false);
    };
    const current = () => {
      if (!active) return false;
      resetIdentity();
      return active;
    };
    window.addEventListener('storage', resetIdentity);
    window.addEventListener('focus', resetIdentity);
    window.addEventListener(PROFILE_UPDATED, resetIdentity);
    setBusy(true);
    setFailed(false);
    setLocal([]);
    setRemote({ created: [], received: [] });
    void readGifts()
      .then((gifts) => {
        if (current()) setLocal(gifts);
      })
      .catch(() => {
        if (current()) setFailed(true);
      });
    const deadline = setTimeout(() => {
      controller.abort();
      if (current()) {
        setBusy(false);
        setFailed(true);
      }
    }, 10_000);
    void collectionFetch(
      '/api/encounters/' + encodeURIComponent(encounterId) + '/gifts',
      { signal: controller.signal },
    )
      .then(checked)
      .then((response) => response.json())
      .then((value) => {
        const data = value as {
          created: EncounterGiftSummary[];
          received: EncounterGiftSummary[];
        };
        if (current() && !controller.signal.aborted) {
          if (!Array.isArray(data.created) || !Array.isArray(data.received))
            throw new Error('gifts');
          setRemote(data);
        }
      })
      .catch(() => {
        if (current()) setFailed(true);
      })
      .finally(() => {
        clearTimeout(deadline);
        if (current()) setBusy(false);
      });
    return () => {
      active = false;
      controller.abort();
      clearTimeout(deadline);
      window.removeEventListener('storage', resetIdentity);
      window.removeEventListener('focus', resetIdentity);
      window.removeEventListener(PROFILE_UPDATED, resetIdentity);
    };
  }, [encounterId, attempt]);
  const created = encounterCreatedGifts(encounterId, local, remote.created);
  const visible = tab === 'created' ? created : remote.received;
  return (
    <section className="encounter-gift-history" aria-label={t.heading}>
      <fieldset className="encounter-history-tabs">
        <legend className="sr-only">{t.heading}</legend>
        <button
          type="button"
          aria-pressed={tab === 'created'}
          onClick={() => setTab('created')}
        >
          {t.created}
          <span>{created.length}</span>
        </button>
        <button
          type="button"
          aria-pressed={tab === 'received'}
          onClick={() => setTab('received')}
        >
          {t.received}
          <span>{remote.received.length}</span>
        </button>
      </fieldset>
      {busy && (
        <output className="encounter-history-status">{t.loading}</output>
      )}
      {failed && (
        <div className="encounter-history-status" aria-live="polite">
          <p>{t.failed}</p>
          <button
            type="button"
            className="text-action"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t.retry}
          </button>
        </div>
      )}
      {!busy && !visible.length && (
        <p className="encounter-history-empty">{t.empty}</p>
      )}
      <div className="encounter-history-grid">
        {visible.map((gift) => (
          <EncounterHistoryCard
            key={gift.id}
            gift={gift}
            received={tab === 'received'}
            locale={locale}
          />
        ))}
      </div>
    </section>
  );
}
