'use client';
import '@/app/back-control.css';
import {
  DISPLAY_LANGUAGE_UPDATED,
  initialDisplayLocale,
} from '@/lib/display-language';
/* oxlint-disable react/react-compiler -- Collection state is synchronized with browser storage and authenticated remote data. */
/* oxlint-disable next/no-img-element -- The brand mark is a local asset. */
import '@/app/collection-parity.css';
import '@/app/result-compact.css';
import '@/app/gift-receiver-reveal.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Download } from 'lucide-react';
import { NativeLink as Link } from './native-link';
import { HeaderActions } from './header-actions';
import DarumaShare from './daruma-share';
import type { DarumaPupil } from '@/lib/daruma';
import {
  CollectionGiftArtwork,
  CollectionGiftDescription,
} from './collection-gift-artwork';
import ReceivedGiftActions from './received-gift-actions';
import GiftHandoffAnimation from './gift-handoff-animation';
import ProfileRegistration from './profile-registration';
import { ProfileRegistrationRequired } from '@/lib/recipient-profile-preflight';
import { safeOwnProfile, type OwnProfile } from '@/lib/own-profile';
import { readRemoteProfile, saveRemoteProfile } from '@/lib/profile-client';
import {
  initialRecipientLanguage,
  isRegistrationComplete,
  rememberRecipientProfile,
} from '@/lib/recipient-onboarding';
import GiftSenderProfile from './gift-sender-profile';
import { normalizeSpokenLanguage } from '@/lib/spoken-language';
import { publishedProfile } from '@/lib/published-profile';
import { useObjectURL, saveBlob } from './keepsake-ui';
import { isLocale, type Locale } from '@/lib/i18n';
import { getGift } from '@/lib/gift-catalog';
import { resolveGiftType } from '@/lib/gift-types';
import { collectionMessages } from '@/lib/collection-i18n';
import { collectionDetailCopy } from '@/lib/collection-detail-copy';
import { keepsakeMessages } from '@/lib/keepsake-i18n';
import {
  collectionFetch,
  collectionKey,
  checked,
  blobData,
  idPattern,
  type PublicGift,
} from '@/lib/keepsakes';
import { autoReceiveGift } from '@/lib/received-auto-save';

export default function GiftReceiver({
  id,
  privateCopy = false,
}: {
  id: string;
  privateCopy?: boolean;
}) {
  const [privateImage, setPrivateImage] = useState<Blob | null>(null),
    [privateAudio, setPrivateAudio] = useState<Blob | null>(null);
  const imageURL = useObjectURL(privateImage),
    audioURL = useObjectURL(privateAudio);
  const [gift, setGift] = useState<PublicGift | null>(null),
    [locale, setLocale] = useState<Locale>('en'),
    [error, setError] = useState(false),
    [mediaError, setMediaError] = useState(false),
    [missing, setMissing] = useState(false),
    [alreadyReceived, setAlreadyReceived] = useState(false),
    [ownGift, setOwnGift] = useState(false),
    [busy, setBusy] = useState(true);
  // Receiving retries keep the same private copy.
  const ownedId = useRef<string | null>(privateCopy ? id : null);
  const ownSource = useRef<string | null>(null);
  const receiptIntent = useRef<string | null>(null);
  const copyRequest = useRef<Promise<string | null> | null>(null);
  const loadRevision = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  const [receipt, setReceipt] = useState<'saving' | 'waiting' | null>(null);
  const [celebration, setCelebration] = useState<{
    id: string;
    owner: string;
  } | null>(null);
  const [revealedSource, setRevealedSource] = useState<string | null>(
    privateCopy ? id : null,
  );
  const revealed = useRef<string | null>(privateCopy ? id : null);
  const revealGift = useCallback(() => {
    revealed.current = id;
    setRevealedSource(id);
  }, [id]);
  const [initialLanguage] = useState(initialRecipientLanguage);
  const preferredLanguage = useRef(initialLanguage);
  const appliedLocale = useRef<Locale | undefined>(undefined);
  const recipientSpokenLanguage = useRef<string | undefined>(undefined);
  const [registration, setRegistration] = useState<
    OwnProfile | null | undefined
  >(undefined);
  const acceptProfile = useCallback(
    (profile: OwnProfile | null, spokenLanguage?: string) => {
      const spoken = normalizeSpokenLanguage(spokenLanguage);
      if (spoken) recipientSpokenLanguage.current = spoken;
      if (profile) {
        const remembered = rememberRecipientProfile(
          profile,
          preferredLanguage.current,
          recipientSpokenLanguage.current,
        );
        appliedLocale.current = remembered.locale;
        setLocale(remembered.locale);
      }
      setRegistration(isRegistrationComplete(profile) ? undefined : profile);
    },
    [],
  );
  useEffect(() => {
    const changeLanguage = (event: Event) => {
      const next = (event as CustomEvent<unknown>).detail;
      if (!isLocale(next)) return;
      // An explicit registration choice wins over earlier gift/country hints,
      // including a receipt that finishes after the language was chosen.
      preferredLanguage.current = next;
      appliedLocale.current = next;
      setLocale(next);
    };
    window.addEventListener(DISPLAY_LANGUAGE_UPDATED, changeLanguage);
    return () =>
      window.removeEventListener(DISPLAY_LANGUAGE_UPDATED, changeLanguage);
  }, []);
  const t = keepsakeMessages[locale],
    ct = collectionMessages[locale];

  const ensureOwnedCopy = useCallback(async (): Promise<string | null> => {
    if (privateCopy) return id;
    if (ownSource.current === id) return null;
    if (ownedId.current) return ownedId.current;
    if (copyRequest.current) return copyRequest.current;
    receiptIntent.current = id;
    // The durable queue follows a shared link across page navigation and retries.
    setReceipt('saving');
    const receiptOwner = collectionKey();
    const pending = autoReceiveGift(id)
      .then((saved) => {
        const active =
          copyRequest.current === pending && collectionKey() === receiptOwner;
        if ('profile' in saved && active)
          acceptProfile(
            safeOwnProfile(saved.profile),
            saved.recipientSpokenLanguage,
          );
        if ('ownGift' in saved) {
          if (saved.ownGift !== true || saved.source !== id)
            throw new Error('gift');
          if (active) {
            ownSource.current = id;
            setOwnGift(true);
            setReceipt(null);
          }
          return null;
        }
        if (!idPattern.test(saved.id)) throw new Error('gift');
        if (active) {
          ownedId.current = saved.id;
          setReceipt(null);
          if (saved.newlyReceived && revealed.current !== id)
            setCelebration({ id: saved.id, owner: receiptOwner });
          else revealGift();
        }
        return saved.id;
      })
      .catch((error) => {
        const active =
          copyRequest.current === pending && collectionKey() === receiptOwner;
        if (active && error instanceof ProfileRegistrationRequired) {
          setRegistration(error.profile);
          setReceipt(null);
        } else if (
          active &&
          error instanceof Error &&
          error.message === 'giftAlreadyReceived'
        ) {
          receiptIntent.current = null;
          setAlreadyReceived(true);
          setReceipt(null);
          setCelebration(null);
          setRegistration(undefined);
        } else if (active) {
          setReceipt('waiting');
        }
        throw error;
      })
      .finally(() => {
        // A failed background save must not prevent an explicit retry.
        if (copyRequest.current === pending) copyRequest.current = null;
      });
    copyRequest.current = pending;
    return pending;
  }, [id, privateCopy, acceptProfile, revealGift]);

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    const loadOwner = collectionKey();
    const current = () =>
      revision === loadRevision.current &&
      !controller.signal.aborted &&
      collectionKey() === loadOwner;
    setBusy(true);
    setError(false);
    setMediaError(false);
    setMissing(false);
    setAlreadyReceived(false);
    setGift(null);
    setPrivateImage(null);
    setPrivateAudio(null);
    try {
      if (!privateCopy) {
        // Checking a link only reads its status. The recipient claims it by
        // choosing Receive, or by confirming their required registration.
        const status = await collectionFetch('/api/received?giftId=' + id, {
          signal: controller.signal,
        });
        if (!current()) return;
        if (!status.ok) {
          if (status.status === 404) setMissing(true);
          const detail = (await status.json().catch(() => ({}))) as {
            code?: unknown;
          };
          if (detail.code === 'giftAlreadyReceived')
            throw new Error('giftAlreadyReceived');
          throw new Error('cloudError');
        }
        const state = (await status.json()) as {
          id?: string;
          ownGift?: boolean;
          source?: string;
          canReceive?: boolean;
          profile?: unknown;
          recipientSpokenLanguage?: string;
        };
        if (!current()) return;
        if (state.ownGift === true && state.source === id) {
          ownSource.current = id;
          setOwnGift(true);
        } else if (state.id && idPattern.test(state.id)) {
          ownedId.current = state.id;
          revealGift();
        } else if (state.canReceive !== true) throw new Error('cloudError');
        acceptProfile(
          safeOwnProfile(state.profile),
          state.recipientSpokenLanguage,
        );
      }
      const response = await (privateCopy
        ? collectionFetch('/api/received/' + id, { signal: controller.signal })
        : fetch('/api/gifts/' + id, { signal: controller.signal }));
      if (!current()) return;
      if (!response.ok) {
        if (response.status === 404) setMissing(true);
        throw new Error();
      }
      const data = (await response.json()) as PublicGift;
      if (!current()) return;
      setGift(data);
      setLocale(appliedLocale.current || initialDisplayLocale());
      if (privateCopy) {
        const profileOwner = collectionKey();
        void readRemoteProfile()
          .then((profile) => {
            if (current() && collectionKey() === profileOwner)
              acceptProfile(profile, data.recipientSpokenLanguage);
          })
          .catch(() => {
            /* The saved gift remains available while the profile service retries. */
          });
        const get = async (kind: string) =>
          collectionFetch('/api/received/' + id + '?media=' + kind, {
            signal: controller.signal,
          })
            .then(checked)
            .then((response) => response.blob())
            .catch(() => {
              // Artwork and audio failures must not hide the saved story.
              if (current()) setMediaError(true);
              return null;
            });
        const [image, audio] = await Promise.all([
          data.image ? get('image') : null,
          data.audio ? get('audio') : null,
        ]);
        if (!current()) return;
        setPrivateImage(image);
        setPrivateAudio(audio);
      } else {
        setPrivateImage(null);
        setPrivateAudio(null);
      }
    } catch (error) {
      if (current()) {
        if (error instanceof Error && error.message === 'giftAlreadyReceived') {
          receiptIntent.current = null;
          setAlreadyReceived(true);
          setRegistration(undefined);
        } else setError(true);
      }
    } finally {
      if (current()) setBusy(false);
      if (loadController.current === controller) loadController.current = null;
    }
  }, [id, privateCopy, acceptProfile, revealGift]);

  useEffect(() => {
    ownedId.current = privateCopy ? id : null;
    ownSource.current = null;
    receiptIntent.current = null;
    copyRequest.current = null;
    setOwnGift(false);
    setReceipt(null);
    setCelebration(null);
    revealed.current = privateCopy ? id : null;
    setRevealedSource(privateCopy ? id : null);
    setRegistration(undefined);
    appliedLocale.current = undefined;
    recipientSpokenLanguage.current = undefined;
    setLocale(initialDisplayLocale());
    void load();
    const retry = () => {
      if (
        document.visibilityState === 'visible' &&
        receiptIntent.current === id
      )
        void ensureOwnedCopy().catch(() => {});
    };
    const timers = privateCopy
      ? []
      : [1500, 5000, 15000].map((delay) => setTimeout(retry, delay));
    if (!privateCopy) {
      window.addEventListener('online', retry);
      window.addEventListener('focus', retry);
      document.addEventListener('visibilitychange', retry);
    }
    return () => {
      loadRevision.current += 1;
      loadController.current?.abort();
      loadController.current = null;
      // Receiving continues in the queue, but this view no longer owns its UI.
      copyRequest.current = null;
      timers.forEach(clearTimeout);
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [id, privateCopy, load, ensureOwnedCopy, acceptProfile]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const canReveal = privateCopy || ownGift || revealedSource === id;
  const backLink = (
    <Link
      className="collection-gift-back icon-only-back"
      aria-label={ownGift ? ct.sent : ct.received}
      title={ownGift ? ct.sent : ct.received}
      href={(ownGift ? '/created/' + id : '/received') + '?lang=' + locale}
      referrerPolicy="no-referrer"
    >
      <ChevronLeft size={24} aria-hidden="true" />
    </Link>
  );

  const media = (kind: 'image' | 'audio') =>
    privateCopy
      ? kind === 'image'
        ? imageURL
        : audioURL
      : '/api/gifts/' + id + '?media=' + kind;

  async function download(kind: 'image' | 'audio') {
    setMediaError(false);
    try {
      const blob = privateCopy
        ? kind === 'image'
          ? privateImage
          : privateAudio
        : await fetch(media(kind))
            .then(checked)
            .then((response) => response.blob());
      if (!blob) throw new Error('media');
      saveBlob(
        blob,
        kind === 'image'
          ? 'musubi.png'
          : blob.type === 'audio/wav'
            ? 'musubi.wav'
            : 'musubi.mp3',
      );
    } catch {
      setMediaError(true);
    }
  }
  async function completeDaruma(image: Blob, pupil: DarumaPupil) {
    const revision = loadRevision.current;
    if (!gift || gift.giftType !== 'daruma') throw new Error('daruma');
    const copyId = await ensureOwnedCopy();
    if (!copyId) throw new Error('ownGift');
    const updated = (await collectionFetch('/api/received/' + copyId, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: await blobData(image), pupil }),
    })
      .then(checked)
      .then((response) => response.json())) as PublicGift;
    if (revision !== loadRevision.current) return;
    const controller = new AbortController();
    loadController.current?.abort();
    loadController.current = controller;
    try {
      const canonical = await collectionFetch(
        '/api/received/' + copyId + '?media=image',
        { signal: controller.signal },
      )
        .then(checked)
        .then((response) => response.blob());
      if (revision !== loadRevision.current || controller.signal.aborted)
        return;
      setPrivateImage(canonical);
      setGift(updated);
      if (!privateCopy)
        location.replace('/received/' + copyId + '?lang=' + locale);
    } finally {
      if (loadController.current === controller) loadController.current = null;
    }
  }
  return (
    <main
      className={
        'culture-shell collection-gift-page received-gift-page gift-receiver culture-' +
        (gift?.country || 'neutral')
      }
      data-view="result"
    >
      <header className="topbar">
        <Link
          className="brand"
          href={'/?lang=' + locale}
          aria-label="musubi"
          referrerPolicy="no-referrer"
        >
          <img
            className="musubi-mark"
            src="/musubi-knot.png"
            width={40}
            height={40}
            alt=""
          />
          <span>musubi</span>
        </Link>
        <HeaderActions
          locale={locale}
          current={ownGift ? 'sent' : 'received'}
          onChange={(next) => {
            preferredLanguage.current = next;
            appliedLocale.current = next;
            setLocale(next);
          }}
        />
      </header>
      {(busy || error || alreadyReceived || !gift || !canReveal) && (
        <div className="back-title-row">{backLink}</div>
      )}
      {!privateCopy && !ownGift && !error && !alreadyReceived && receipt && (
        <output className="receiver-auto-receipt" aria-live="polite">
          {collectionDetailCopy[locale][receipt]}
        </output>
      )}
      {busy ? (
        <output className="collection-gift-state">{t.loading}</output>
      ) : alreadyReceived ? (
        <output className="collection-gift-state">
          <p>{collectionDetailCopy[locale].alreadyReceived}</p>
        </output>
      ) : error ? (
        <div className="collection-gift-state" role="alert">
          <p>{missing ? t.notFound : t.cloudError}</p>
          {!missing && (
            <button className="ghost" onClick={() => void load()}>
              {t.retry}
            </button>
          )}
        </div>
      ) : (
        gift &&
        (canReveal ? (
          <article
            className={
              'collection-gift-work result-screen' +
              (celebration ? ' receiver-gift-revealed' : '')
            }
          >
            <div className="collection-gift-heading back-title-row">
              {backLink}
              <h1>
                {
                  getGift(resolveGiftType(gift.country, gift.giftType), locale)
                    .name
                }
              </h1>
              {privateCopy && (
                <ReceivedGiftActions
                  key={id}
                  id={id}
                  locale={locale}
                  onRemoved={() => location.replace('/received?lang=' + locale)}
                />
              )}
            </div>
            <CollectionGiftArtwork
              gift={gift}
              locale={locale}
              image={gift.image ? media('image') : null}
              audio={gift.audio ? media('audio') : null}
              onError={() => setMediaError(true)}
              onDarumaComplete={ownGift ? undefined : completeDaruma}
            />
            <div className="result-compact">
              <CollectionGiftDescription
                compactSummary
                gift={gift}
                locale={locale}
              />
            </div>
            {privateCopy && gift.giftType === 'daruma' && gift.daruma && (
              <DarumaShare id={id} title={gift.design.title} locale={locale} />
            )}

            {!ownGift &&
              (gift.giver?.trim() ||
                gift.giverProfile ||
                gift.giverSocials?.length) && (
                <GiftSenderProfile
                  key={id}
                  locale={locale}
                  initial={publishedProfile({
                    name: gift.giver,
                    ...gift.giverProfile,
                    socials: gift.giverSocials,
                  })}
                  loadProfile={async (signal) => {
                    const currentOwner = collectionKey();
                    const copyId = privateCopy ? id : await ensureOwnedCopy();
                    if (
                      !copyId ||
                      signal.aborted ||
                      currentOwner !== collectionKey()
                    )
                      throw new Error('profile');
                    const response = await checked(
                      await collectionFetch(
                        '/api/received/' + copyId + '/sender',
                        { signal },
                      ),
                    );
                    const data = (await response.json()) as {
                      profile?: unknown;
                    };
                    if (signal.aborted || currentOwner !== collectionKey())
                      throw new Error('profile');
                    if (
                      !data ||
                      typeof data !== 'object' ||
                      !Object.hasOwn(data, 'profile')
                    )
                      throw new Error('profile');
                    return data.profile;
                  }}
                />
              )}
            {gift.audio && media('audio') && (
              <div className="collection-gift-downloads">
                <button
                  className="text-action"
                  onClick={() => void download('audio')}
                >
                  <Download size={17} aria-hidden="true" />
                  {t.downloadSong}
                </button>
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
          </article>
        ) : (
          <div className="collection-gift-unopened collection-gift-accept">
            <img src="/musubi-knot.png" width={72} height={72} alt="" />
            <p>{collectionDetailCopy[locale].ready}</p>
            <button
              className="primary"
              disabled={
                receipt === 'saving' ||
                registration !== undefined ||
                !!celebration
              }
              onClick={() => void ensureOwnedCopy().catch(() => {})}
            >
              {receipt === 'saving'
                ? t.saving
                : receipt === 'waiting'
                  ? t.retry
                  : collectionDetailCopy[locale].receive}
            </button>
          </div>
        ))
      )}
      {celebration &&
        celebration.owner === collectionKey() &&
        registration === undefined &&
        !busy &&
        !error &&
        gift &&
        !ownGift && (
          <GiftHandoffAnimation
            key={celebration.id}
            onOpen={() => {
              if (celebration.owner === collectionKey()) revealGift();
            }}
            onComplete={() => {
              if (celebration.owner === collectionKey()) revealGift();
              setCelebration(null);
            }}
          />
        )}
      {registration !== undefined && (
        <ProfileRegistration
          key={id}
          initial={registration}
          locale={locale}
          onSave={async (profile) => {
            const saved = await saveRemoteProfile(profile);
            acceptProfile(saved);
            if (!privateCopy) void ensureOwnedCopy().catch(() => {});
          }}
        />
      )}
    </main>
  );
}
