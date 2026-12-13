'use client';
import '@/app/back-control.css';
import { initialDisplayLocale } from '@/lib/display-language';
/* oxlint-disable react/react-compiler -- Collection state is synchronized with browser storage and authenticated remote data. */
/* oxlint-disable next/no-img-element -- The brand mark is a local asset. */
import '@/app/collection-parity.css';
import '@/app/result-compact.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Download, Gift } from 'lucide-react';
import { NativeLink } from './native-link';
import { HeaderActions } from './header-actions';
import CreatedGiftDeleteAction from './created-gift-delete-action';
import { GiftLinkDialog, saveBlob, useObjectURL } from './keepsake-ui';
import {
  CollectionGiftArtwork,
  CollectionGiftDescription,
} from './collection-gift-artwork';
import { readGifts, saveGift } from '@/lib/storage';
import {
  checked,
  collectionFetch,
  idPattern,
  type OwnedGift,
  type PublicGift,
} from '@/lib/keepsakes';
import { getGift } from '@/lib/gift-catalog';
import { resolveGiftType } from '@/lib/gift-types';
import { collectionMessages } from '@/lib/collection-i18n';
import { collectionDetailCopy } from '@/lib/collection-detail-copy';
import { keepsakeMessages } from '@/lib/keepsake-i18n';
import { messages, type Locale } from '@/lib/i18n';
import { hasGiftMedia } from '@/lib/gift-media';
import type { Input, SavedGift } from '@/lib/gifts';
import type { SocialLink } from '@/lib/social-links';
import type { SenderProfile } from '@/lib/sender-profile';
import type { DarumaPupil } from '@/lib/daruma';

export default function CreatedGiftView({ id }: { id: string }) {
  const [locale, setLocale] = useState<Locale>('en');
  const [localGift, setLocalGift] = useState<SavedGift | null>(null);
  const [cloudGift, setCloudGift] = useState<OwnedGift | null>(null);
  const [image, setImage] = useState<Blob | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [missing, setMissing] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [notice, setNotice] = useState('');
  const requestRevision = useRef(0);
  const art = useObjectURL(image),
    song = useObjectURL(audio);
  const t = keepsakeMessages[locale],
    m = messages[locale],
    ct = collectionMessages[locale];
  const gift: PublicGift | null = localGift
    ? {
        id: localGift.id,
        country: localGift.input.country,
        giftType: localGift.input.giftType,
        name: localGift.input.name,
        giver: localGift.input.giver,
        giverProfile: localGift.giverProfile,
        giverSocials: localGift.giverSocials,
        language: localGift.input.language,
        design: localGift.design,
        format: localGift.format,
        daruma: localGift.daruma,
        created: localGift.created,
        image: !!image,
        audio: !!audio,
      }
    : cloudGift;
  const sharedId = localGift?.sharedId || cloudGift?.id;
  const dialogInput: Input | undefined =
    localGift?.input ||
    (cloudGift
      ? {
          country: cloudGift.country,
          giftType: cloudGift.giftType,
          name: cloudGift.name,
          giver: cloudGift.giver,
          language: cloudGift.language,
          likes: '',
          giverLikes: '',
          wish: '',
          pronunciation: '',
          colorA: '#557c73',
          colorB: '#e9d7aa',
        }
      : undefined);
  const dialogDesign =
    localGift?.design ||
    (cloudGift ? { ...cloudGift.design, artPrompt: '' } : undefined);

  useEffect(() => {
    setLocale(initialDisplayLocale());
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const load = useCallback(async () => {
    const revision = ++requestRevision.current;
    const current = () => requestRevision.current === revision;
    setBusy(true);
    setError(false);
    setMissing(false);
    setMediaError(false);
    setLocalGift(null);
    setCloudGift(null);
    setImage(null);
    setAudio(null);
    try {
      let local: SavedGift | undefined;
      try {
        local = (await readGifts()).find(
          (entry) => entry.id === id || entry.sharedId === id,
        );
      } catch {}
      if (!current()) return;
      if (local) {
        setLocalGift(local);
        setImage(local.image || null);
        setAudio(local.audio || null);
        if (local.image || local.audio || !local.sharedId) return;
      } else if (!idPattern.test(id)) {
        setMissing(true);
        return;
      }
      // Only the authenticated owner's collection can open this page.
      const data = (await collectionFetch('/api/gifts')
        .then(checked)
        .then((response) => response.json())) as { gifts: OwnedGift[] };
      if (!current()) return;
      const owned = data.gifts.find(
        (entry) => entry.id === (local?.sharedId || id),
      );
      if (!owned) {
        if (!local) setMissing(true);
        return;
      }
      if (!local) setCloudGift(owned);
      const media = async (kind: 'image' | 'audio') => {
        try {
          return await fetch('/api/gifts/' + owned.id + '?media=' + kind)
            .then(checked)
            .then((response) => response.blob());
        } catch {
          if (current()) setMediaError(true);
          return null;
        }
      };
      const [restoredImage, restoredAudio] = await Promise.all([
        owned.image ? media('image') : null,
        owned.audio ? media('audio') : null,
      ]);
      if (!current()) return;
      setImage(restoredImage);
      setAudio(restoredAudio);
    } catch {
      if (current()) setError(true);
    } finally {
      if (current()) setBusy(false);
    }
  }, [id]);
  useEffect(() => {
    void load();
    return () => {
      requestRevision.current += 1;
    };
  }, [load]);

  async function rememberShared(
    linkId: string,
    giverSocials?: SocialLink[],
    giverProfile?: SenderProfile,
  ) {
    if (!localGift) return;
    const next = {
      ...localGift,
      sharedId: linkId,
      giverSocials: giverSocials || [],
      giverProfile,
    };
    try {
      await saveGift(next);
      setLocalGift(next);
    } catch {
      setNotice(m.storage);
    }
  }

  async function completeDaruma(completed: Blob, pupil: DarumaPupil) {
    const revision = requestRevision.current;
    if (!localGift || localGift.input.giftType !== 'daruma' || !localGift.image)
      throw new Error('daruma');
    const next: SavedGift = {
      ...localGift,
      image: completed,
      sharedId: undefined,
      daruma: { status: 'fulfilled', pupil, fulfilledAt: Date.now() },
      darumaOriginalImage: localGift.darumaOriginalImage || localGift.image,
    };
    await saveGift(next);
    if (revision !== requestRevision.current) return;
    setLocalGift(next);
    setImage(completed);
    setShowLink(false);
  }
  return (
    <main
      className={
        'culture-shell collection-gift-page created-gift-page culture-' +
        (gift?.country || 'neutral')
      }
      data-view="result"
    >
      <header className="topbar">
        <NativeLink
          className="brand"
          href={'/?lang=' + locale}
          aria-label="musubi"
        >
          <img
            className="musubi-mark"
            src="/musubi-knot.png"
            width={40}
            height={40}
            alt=""
          />
          <span>musubi</span>
        </NativeLink>
        <HeaderActions locale={locale} onChange={setLocale} current="sent" />
      </header>
      <div className="created-gift-navigation back-title-row">
        <NativeLink
          className="collection-gift-back icon-only-back"
          aria-label={ct.sent}
          href={'/created?lang=' + locale}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </NativeLink>
        {!busy && !missing && !error && gift && (
          <>
            <h1>
              {
                getGift(resolveGiftType(gift.country, gift.giftType), locale)
                  .name
              }
            </h1>
            <CreatedGiftDeleteAction
              key={localGift?.id || cloudGift?.id || id}
              entry={{
                id,
                created: gift.created,
                local: localGift || undefined,
                cloud: cloudGift || undefined,
              }}
              locale={locale}
              onDeleted={() => location.replace('/created?lang=' + locale)}
            />
          </>
        )}
      </div>
      {busy ? (
        <output className="collection-gift-state">{t.loading}</output>
      ) : missing ? (
        <p className="collection-gift-state" role="alert">
          {t.notFound}
        </p>
      ) : error ? (
        <div className="collection-gift-state" role="alert">
          <p>{t.cloudError}</p>
          <button className="ghost" onClick={() => void load()}>
            {t.retry}
          </button>
        </div>
      ) : (
        gift && (
          <article className="collection-gift-work result-screen result-compact">
            <CollectionGiftArtwork
              gift={gift}
              locale={locale}
              image={art}
              audio={song}
              onError={() => setMediaError(true)}
              onDarumaComplete={localGift ? completeDaruma : undefined}
            />
            <CollectionGiftDescription
              compactSummary
              gift={gift}
              locale={locale}
              place={localGift?.input.meetingPlace}
            />
            <div className="collection-gift-primary-actions">
              <button
                className="primary"
                disabled={
                  !sharedId &&
                  !hasGiftMedia({ ...gift, image: !!image, audio: !!audio })
                }
                onClick={() => setShowLink(true)}
              >
                <Gift size={18} aria-hidden="true" />
                {collectionDetailCopy[locale].share}
              </button>
            </div>
            {audio && (
              <div className="collection-gift-downloads">
                {audio && (
                  <button
                    className="text-action"
                    onClick={() =>
                      saveBlob(
                        audio,
                        audio.type === 'audio/wav'
                          ? 'musubi.wav'
                          : 'musubi.mp3',
                      )
                    }
                  >
                    <Download size={17} />
                    {t.downloadSong}
                  </button>
                )}
              </div>
            )}
            {mediaError && (
              <div className="inline-error" role="alert">
                <p>{t.cloudError}</p>
                <button className="ghost" onClick={() => void load()}>
                  {t.retry}
                </button>
              </div>
            )}
            {notice && <p role="alert">{notice}</p>}
          </article>
        )
      )}
      {showLink && dialogInput && dialogDesign && (
        <GiftLinkDialog
          key={sharedId || id}
          open
          onClose={() => setShowLink(false)}
          locale={locale}
          input={dialogInput}
          design={dialogDesign}
          image={image}
          audio={audio}
          format={localGift?.format || cloudGift?.format}
          daruma={localGift?.daruma || cloudGift?.daruma}
          encounterId={localGift?.encounterId || cloudGift?.encounter}
          giftIdentity={localGift?.id || id}
          sharedId={sharedId || null}
          giverSocials={
            localGift
              ? (localGift.giverSocials ??
                (Object.hasOwn(localGift, 'giverProfile') ? [] : undefined))
              : cloudGift?.giverSocials || []
          }
          giverProfile={
            localGift ? localGift.giverProfile : cloudGift?.giverProfile
          }
          onCreated={(linkId, giverSocials, giverProfile) => {
            void rememberShared(linkId, giverSocials, giverProfile);
          }}
        />
      )}
    </main>
  );
}
