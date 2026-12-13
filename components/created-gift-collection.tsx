'use client';
/* oxlint-disable next/no-img-element -- Saved artwork uses private blob URLs. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gift, Plus } from 'lucide-react';
import '@/app/created-gift-delete.css';
import '@/app/created-gift-gallery.css';
import { NativeLink as Link } from './native-link';
import { useObjectURL } from './keepsake-ui';
import '@/app/collection-parity.css';
import { messages, type Locale } from '@/lib/i18n';
import { getGift } from '@/lib/gift-catalog';
import { resolveGiftType } from '@/lib/gift-types';
import { collectionMessages } from '@/lib/collection-i18n';
import { keepsakeMessages } from '@/lib/keepsake-i18n';
import { createdGiftCopy } from '@/lib/created-gift-copy';
import { mergeCreatedGifts, type CreatedGiftEntry } from '@/lib/created-gifts';
import { checked, collectionFetch, type OwnedGift } from '@/lib/keepsakes';
import type { SavedGift } from '@/lib/gifts';

function CreatedGiftCard({
  entry,
  locale,
}: {
  entry: CreatedGiftEntry;
  locale: Locale;
}) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [missing, setMissing] = useState(false);
  const ref = useRef<HTMLAnchorElement>(null);
  const image = entry.local?.image;
  const cloudId = entry.cloud?.id;
  const hasCloudImage = !!entry.cloud?.image;
  const url = useObjectURL(image || photo);
  const name = entry.local?.input.name || entry.cloud?.name || '';
  const country = entry.local?.input.country || entry.cloud!.country;
  const giftType = entry.local?.input.giftType || entry.cloud?.giftType;
  const giftName = getGift(resolveGiftType(country, giftType), locale).name;
  const t = createdGiftCopy[locale];
  const title = name.trim() || giftName;

  useEffect(() => {
    if (image || !cloudId || !hasCloudImage || !ref.current) return;
    let active = true;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void collectionFetch('/api/gifts/' + cloudId + '?media=image', {
          signal: controller.signal,
        })
          .then(checked)
          .then((response) => response.blob())
          .then((blob) => {
            if (active) {
              setPhoto(blob);
              setMissing(false);
            }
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
      controller.abort();
      observer.disconnect();
    };
  }, [image, cloudId, hasCloudImage]);

  return (
    <article
      className={'received-card culture-' + country + ' created-gift-card'}
    >
      <Link
        ref={ref}
        className="created-gift-open"
        href={'/created/' + entry.id + '?lang=' + locale}
      >
        <div className="received-cover">
          {url ? (
            <img src={url} alt={messages[locale].artAlt} />
          ) : (
            <div className="created-gift-placeholder">
              <Gift size={32} aria-hidden="true" />
              <span>{missing ? t.imageUnavailable : giftName}</span>
            </div>
          )}
        </div>
        <div className="received-copy">
          <h2>{title}</h2>
          <div className="created-gift-meta">
            <time dateTime={new Date(entry.created).toISOString()}>
              {new Date(entry.created).toLocaleDateString(locale)}
            </time>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function CreatedGiftCollection({
  locale,
  saved,
  onNew,
}: {
  locale: Locale;
  saved: SavedGift[];
  onNew: () => void;
  onDeleted?: () => void;
}) {
  const [owned, setOwned] = useState<OwnedGift[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const gifts = useMemo(() => mergeCreatedGifts(saved, owned), [saved, owned]);
  const t = createdGiftCopy[locale];
  const kt = keepsakeMessages[locale];

  const load = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setBusy(true);
    setError(false);
    try {
      const data = (await collectionFetch('/api/gifts', {
        signal: controller.signal,
      })
        .then(checked)
        .then((response) => response.json())) as { gifts: OwnedGift[] };
      if (!controller.signal.aborted) setOwned(data.gifts);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/react-compiler -- Load the authenticated collection on mount; the same request also supports a manual retry.
    void load();
    return () => activeRequest.current?.abort();
  }, [load]);

  return (
    <section className="received-collection created-gift-collection">
      <div className="collection-heading simple-collection-heading">
        <h1>
          {collectionMessages[locale].sent}
          <small>{gifts.length}</small>
        </h1>
        {gifts.length > 0 && (
          <button className="text-action created-new-action" onClick={onNew}>
            <Plus size={17} aria-hidden="true" />
            {t.create}
          </button>
        )}
      </div>
      {busy && <output className="created-gift-loading">{kt.loading}</output>}
      {error && (
        <div role="alert" className="inline-error">
          <p>{t.loadError}</p>
          <button className="ghost" onClick={() => void load()}>
            {kt.retry}
          </button>
        </div>
      )}
      {!busy && gifts.length === 0 && !error && (
        <div className="received-empty">
          <p>{t.empty}</p>
          <button className="primary" onClick={onNew}>
            <Plus size={18} aria-hidden="true" />
            {t.create}
          </button>
        </div>
      )}
      {error && gifts.length === 0 && (
        <button className="text-action created-new-action" onClick={onNew}>
          <Plus size={17} aria-hidden="true" />
          {t.create}
        </button>
      )}
      <div className="received-grid">
        {gifts.map((entry) => (
          <CreatedGiftCard key={entry.id} entry={entry} locale={locale} />
        ))}
      </div>
    </section>
  );
}
