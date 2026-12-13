'use client';
/* oxlint-disable next/no-img-element -- Photos and QR images use local object URLs. */
/* oxlint-disable react/react-compiler -- Effects synchronize media and remote collections. */
import { useEffect, useRef, useState, useCallback } from 'react';
import { safeSocialLinks, type SocialLink } from '@/lib/social-links';
import {
  safeSenderProfile,
  isProfileAvatar,
  type SenderProfile,
} from '@/lib/sender-profile';
import {
  Camera,
  ImagePlus,
  Copy,
  Share2,
  UserRound,
  MapPin,
  Trash2,
  ArrowRight,
  Search,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { keepsakeMessages, type KeepsakeMessages } from '@/lib/keepsake-i18n';
import { messages, type Locale } from '@/lib/i18n';
import '@/app/encounter-profile.css';
import {
  encounterRecordForm,
  type EncounterPerson,
} from '@/lib/encounter-view';
import { peopleUI } from '@/lib/people-ui';
import { filterEncounterPeople } from '@/lib/encounter-search';
import '@/app/encounter-search.css';
import EncounterGiftHistory from './encounter-gift-history';
import EncounterPersonProfile from './encounter-person-profile';
import { PROFILE_UPDATED } from '@/lib/profile-client';
import {
  acknowledgeGiftLinkRequest,
  giftLinkRequest,
  observeGiftLinkRequest,
} from '@/lib/gift-link-request';
import {
  collectionFetch,
  collectionKey,
  checked,
  preparePhoto,
  type Encounter,
  type OwnedGift,
} from '@/lib/keepsakes';
import { collectionMessages } from '@/lib/collection-i18n';
import { EncounterMap } from './encounter-map';
import { hasGiftMedia } from '@/lib/gift-media';
import type { DarumaProgress } from '@/lib/daruma';
import { getGift } from '@/lib/gift-catalog';
import { resolveGiftType } from '@/lib/gift-types';
import type { Input, Design, SavedGift } from '@/lib/gifts';
import GiftHandoffAnimation from './gift-handoff-animation';

export function useObjectURL(blob: Blob | null | undefined) {
  const [url, setURL] = useState('');
  useEffect(() => {
    if (!blob) {
      setURL('');
      return;
    }
    const u = URL.createObjectURL(blob);
    setURL(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
export function saveBlob(blob: Blob, name: string) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
function errorText(e: unknown, t: KeepsakeMessages) {
  return e instanceof Error && e.message === 'uploadLimit'
    ? t.uploadLimit
    : t.cloudError;
}

export function PhotoPicker({
  photo,
  onChange,
  onBusy,
  locale,
  disabled = false,
}: {
  photo: Blob | null;
  onChange: (b: Blob | null) => void;
  note?: string;
  onBusy?: (v: boolean) => void;
  locale: Locale;
  disabled?: boolean;
}) {
  const t = keepsakeMessages[locale],
    url = useObjectURL(photo),
    camera = useRef<HTMLInputElement>(null),
    library = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function select(file?: File) {
    if (!file) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      onChange(await preparePhoto(file));
    } catch {
      setError(t.photoError);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  return (
    <div className="photo-picker">
      <span className="field-label">
        {t.photo} <small>{messages[locale].optional}</small>
      </span>
      <div className="photo-controls">
        {url ? (
          <img className="portrait-preview" src={url} alt={t.photo} />
        ) : (
          <div className="portrait-placeholder">
            <UserRound size={32} />
          </div>
        )}
        <div className="photo-buttons">
          <button
            className="ghost"
            type="button"
            disabled={disabled || busy}
            onClick={() => camera.current?.click()}
          >
            <Camera size={18} />
            {t.takePhoto}
          </button>
          <button
            className="ghost"
            type="button"
            disabled={disabled || busy}
            onClick={() => library.current?.click()}
          >
            <ImagePlus size={18} />
            {t.choosePhoto}
          </button>
          {photo && (
            <button
              type="button"
              className="text-action"
              disabled={disabled || busy}
              onClick={() => onChange(null)}
            >
              {t.removePhoto}
            </button>
          )}
        </div>
      </div>
      <input
        className="sr-only"
        tabIndex={-1}
        ref={camera}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(e) => {
          void select(e.target.files?.[0]);
          e.target.value = '';
        }}
        aria-label={t.takePhoto}
      />
      <input
        className="sr-only"
        tabIndex={-1}
        ref={library}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          void select(e.target.files?.[0]);
          e.target.value = '';
        }}
        aria-label={t.choosePhoto}
      />
      {busy && <output>{t.loading}</output>}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export async function persistEncounter(
  input: Input,
  photo: Blob | null,
  id?: string | null,
) {
  const identity = collectionKey();
  const assertIdentity = () => {
    if (identity !== collectionKey()) throw new Error('Collection changed');
  };
  const form = new FormData();
  form.set('name', input.name);
  form.set('country', input.recipientCountry || '');
  form.set('place', input.meetingPlace || '');
  form.set('likes', input.likes);
  form.set('wish', input.wish);
  if (id) form.set('id', id);
  if (photo) form.set('photo', photo, 'portrait.jpg');
  else form.set('removePhoto', 'true');
  assertIdentity();
  const res = await checked(
    await collectionFetch('/api/encounters', { method: 'POST', body: form }),
  );
  assertIdentity();
  const result = (await res.json()) as { id: string };
  assertIdentity();
  return result.id;
}

export function GiftLinkDialog({
  open,
  onClose,
  locale,
  input,
  design,
  image,
  audio,
  format,
  daruma,
  encounterId,
  sharedId,
  giftIdentity,
  giverSocials,
  giverProfile,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  input: Input;
  design: Design;
  image: Blob | null;
  audio: Blob | null;
  format?: SavedGift['format'];
  daruma?: DarumaProgress;
  encounterId?: string | null;
  sharedId?: string | null;
  giftIdentity?: string;
  giverSocials?: SocialLink[];
  giverProfile?: SenderProfile;
  onCreated: (
    id: string,
    giverSocials?: SocialLink[],
    giverProfile?: SenderProfile,
  ) => void;
}) {
  const t = keepsakeMessages[locale];
  const [id, setId] = useState(sharedId || ''),
    [busy, setBusy] = useState(open && !sharedId),
    [waited, setWaited] = useState(false),
    [error, setError] = useState(''),
    [qr, setQR] = useState(''),
    [copied, setCopied] = useState(false);
  type LinkResult = {
    id: string;
    socials?: SocialLink[];
    profile?: SenderProfile;
  };
  const attempt = useRef<Promise<LinkResult> | null>(null);
  const failedAttempt = useRef<Promise<LinkResult> | null>(null);
  const delivered = useRef<Promise<LinkResult> | null>(null);
  const [retryRevision, setRetryRevision] = useState(0);
  const url =
    id && typeof window !== 'undefined'
      ? new URL('/gift/' + id, window.location.origin).href
      : '';
  useEffect(() => {
    if (!url) return;
    let active = true;
    void import('qrcode')
      .then((q) =>
        q.toDataURL(url, {
          width: 320,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#172b2b', light: '#ffffff' },
        }),
      )
      .then((u) => {
        if (active) setQR(u);
      })
      .catch(() => {
        if (active) setError(t.cloudError);
      });
    return () => {
      active = false;
    };
  }, [url, t.cloudError]);
  useEffect(() => {
    if (!open) return;
    if (sharedId) {
      setId(sharedId);
      setBusy(false);
      return;
    }
    if (id) return;
    if (!hasGiftMedia({ ...input, design, image: !!image, audio: !!audio })) {
      setError(t.cloudError);
      setBusy(false);
      return;
    }
    if (!attempt.current) {
      let nextSocials = safeSocialLinks(giverSocials);
      let nextProfile = safeSenderProfile(giverProfile);
      if (giverSocials === undefined && giverProfile === undefined) {
        try {
          const profile = JSON.parse(
            localStorage.getItem('musubi-profile') || 'null',
          );
          if (
            profile &&
            typeof profile === 'object' &&
            !Array.isArray(profile)
          ) {
            nextSocials = safeSocialLinks(profile.socials);
            nextProfile = safeSenderProfile(profile);
          }
        } catch {
          /* Supplied gift data also works when local storage is unavailable. */
        }
      }
      const metadata = JSON.stringify({
        input,
        design,
        format,
        daruma,
        giverSocials: nextSocials,
        giverProfile: nextProfile,
      });
      attempt.current = giftLinkRequest(
        {
          owner: collectionKey(),
          metadata: JSON.stringify([metadata, encounterId || '']),
          image,
          audio,
          giftIdentity,
        },
        async () => {
          const form = new FormData();
          form.set('gift', metadata);
          if (encounterId) form.set('encounter', encounterId);
          if (image) form.set('image', image, 'musubi.png');
          if (audio) form.set('audio', audio, 'musubi.mp3');
          const res = await checked(
            await collectionFetch('/api/gifts', { method: 'POST', body: form }),
          );
          const data = (await res.json()) as { id: string };
          if (typeof data.id !== 'string' || !/^[a-f0-9]{32}$/.test(data.id))
            throw new Error('cloudError');
          return { id: data.id, socials: nextSocials, profile: nextProfile };
        },
        { retainUntilDelivered: true },
      );
    }
    const current = attempt.current;
    setBusy(true);
    setWaited(false);
    setError('');
    return observeGiftLinkRequest(current, {
      onSuccess: (result) => {
        setId(result.id);
        setBusy(false);
        setWaited(false);
        if (delivered.current !== current) {
          delivered.current = current;
          try {
            onCreated(result.id, result.socials, result.profile);
            acknowledgeGiftLinkRequest(current);
          } catch {
            // The completed public link remains usable if remembering it fails.
            setError(t.cloudError);
          }
        }
      },
      onFailure: (reason: unknown) => {
        failedAttempt.current = current;
        setError(errorText(reason, t));
        setBusy(false);
      },
      onWaitTimeout: () => {
        setWaited(true);
        setBusy(false);
      },
    });
  }, [
    open,
    sharedId,
    giftIdentity,
    giverSocials,
    giverProfile,
    id,
    retryRevision,
    input,
    design,
    image,
    audio,
    format,
    daruma,
    encounterId,
    onCreated,
    t,
  ]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError(t.cloudError);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="keepsake-dialog">
        {open && id && <GiftHandoffAnimation key={id} mode="give" />}
        <DialogTitle>{t.shareTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          {t.shareTitle}
        </DialogDescription>
        {url ? (
          <>
            <div className="gift-qr">
              {qr ? (
                <img src={qr} alt={t.qr} width={256} height={256} />
              ) : (
                <p>{t.loading}</p>
              )}
            </div>
            <a
              className="gift-link-text"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              {url}
            </a>
            <div className="keepsake-actions">
              <button className="primary" onClick={() => void copy()}>
                <Copy size={17} />
                {copied ? t.copied : t.copyLink}
              </button>
              <button
                className="ghost"
                onClick={async () => {
                  try {
                    if (navigator.share)
                      await navigator.share({ url, title: design.title });
                    else await copy();
                  } catch (e) {
                    if (!(e instanceof Error && e.name === 'AbortError'))
                      setError(t.cloudError);
                  }
                }}
              >
                <Share2 size={17} />
                {t.shareLink}
              </button>
            </div>
          </>
        ) : error || waited ? (
          <button
            className="primary full"
            disabled={busy}
            onClick={() => {
              // A slow upload may still succeed. Reattach instead of posting it twice.
              if (failedAttempt.current === attempt.current) {
                attempt.current = null;
                failedAttempt.current = null;
              }
              setError('');
              setWaited(false);
              setRetryRevision((value) => value + 1);
            }}
          >
            {t.retry}
          </button>
        ) : (
          <output aria-live="polite">{t.creatingLink}</output>
        )}
        {waited && (
          <output>
            {
              {
                ja: '準備に時間がかかっています。閉じても大丈夫です。後でもう一度「渡す」を開いて確認できます。',
                en: 'This is taking longer than usual. You can close this and open Give again later to check.',
                es: 'Está tardando más de lo habitual. Puedes cerrar esta ventana y volver a abrir Dar más tarde.',
                pt: 'Está demorando mais que o normal. Você pode fechar e abrir Dar novamente mais tarde.',
                hi: 'तैयारी में अधिक समय लग रहा है। आप इसे बंद करके बाद में फिर से दें खोलकर देख सकते हैं।',
              }[locale]
            }
          </output>
        )}
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PrivatePortrait({
  record,
  nameFallback = false,
}: {
  record: EncounterPerson;
  nameFallback?: boolean;
}) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const url = useObjectURL(photo);
  const avatar =
    isProfileAvatar(record.avatar) && !avatarFailed ? record.avatar : '';
  useEffect(() => {
    setAvatarFailed(false);
  }, [record.id, record.avatar]);
  useEffect(() => {
    let active = true;
    setPhoto(null);
    // Linked people display their own profile photo, never an older creator-uploaded photo.
    if (record.linked || !record.photo) return;
    void collectionFetch('/api/encounters/' + record.id)
      .then(checked)
      .then((response) => response.blob())
      .then((blob) => {
        if (active) setPhoto(blob);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [record.id, record.photo, record.created, record.linked]);
  const source = avatar || (record.linked ? '' : url);
  return source ? (
    <img
      src={source}
      alt={record.name}
      loading="lazy"
      onError={() => {
        if (avatar) setAvatarFailed(true);
        else setPhoto(null);
      }}
    />
  ) : nameFallback ? (
    <span className="atlas-person-name">{record.name}</span>
  ) : (
    <div className="encounter-avatar">
      <UserRound size={40} />
    </div>
  );
}

export function CollectionPanel({
  mode = 'people',
  locale,
  onUse,
  onNew,
}: {
  locale: Locale;
  onUse: (record: Encounter, photo: Blob | null) => void;
  onNew?: () => void;
  mode?: 'people' | 'sent';
}) {
  const t = keepsakeMessages[locale];
  const ct = collectionMessages[locale];
  const ui = peopleUI[locale];
  const [view, setView] = useState<'map' | 'list'>('map');
  const [revision, setRevision] = useState(0);
  const [records, setRecords] = useState<EncounterPerson[]>([]),
    [links, setLinks] = useState<OwnedGift[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [confirm, setConfirm] = useState(''),
    [edit, setEdit] = useState<EncounterPerson | null>(null);
  const editPlaceDirty = useRef(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const editNotesDirty = useRef(false);
  const loadRevision = useRef(0);
  const loadController = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    loadController.current?.abort();
    const controller = new AbortController();
    const identity = collectionKey();
    loadController.current = controller;
    const current = () =>
      loadRevision.current === revision &&
      !controller.signal.aborted &&
      collectionKey() === identity;
    setBusy(true);
    setError('');
    try {
      if (mode === 'people') {
        const data = (await collectionFetch('/api/encounters', {
          signal: controller.signal,
        })
          .then(checked)
          .then((response) => response.json())) as {
          encounters: EncounterPerson[];
        };
        if (current()) {
          setRecords(data.encounters);
          setEdit((active) => {
            if (!active) return null;
            const latest = data.encounters.find(
              (person) => person.id === active.id,
            );
            return latest
              ? {
                  ...latest,
                  place: editPlaceDirty.current ? active.place : latest.place,
                  notes: editNotesDirty.current ? active.notes : latest.notes,
                }
              : active;
          });
        }
      } else {
        const data = (await collectionFetch('/api/gifts', {
          signal: controller.signal,
        })
          .then(checked)
          .then((response) => response.json())) as { gifts: OwnedGift[] };
        if (current()) setLinks(data.gifts);
      }
      if (current()) setRevision((value) => value + 1);
    } catch (failure) {
      if (current()) setError(errorText(failure, t));
    } finally {
      if (current()) setBusy(false);
      if (loadController.current === controller) loadController.current = null;
    }
  }, [t, mode]);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      loadRevision.current += 1;
      loadController.current?.abort();
      loadController.current = null;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);
  useEffect(() => {
    let identity = collectionKey();
    const refreshIdentity = () => {
      const next = collectionKey();
      if (next === identity) return;
      identity = next;
      loadRevision.current++;
      loadController.current?.abort();
      setEdit(null);
      setRecords([]);
      setLinks([]);
      setConfirm('');
      setQuery('');
      setError('');
      setBusy(false);
      void load();
    };
    window.addEventListener('storage', refreshIdentity);
    window.addEventListener('focus', refreshIdentity);
    window.addEventListener(PROFILE_UPDATED, refreshIdentity);
    return () => {
      window.removeEventListener('storage', refreshIdentity);
      window.removeEventListener('focus', refreshIdentity);
      window.removeEventListener(PROFILE_UPDATED, refreshIdentity);
    };
  }, [load]);
  async function portrait(record: EncounterPerson) {
    if (isProfileAvatar(record.avatar))
      return fetch(record.avatar).then((response) => response.blob());
    if (record.linked || !record.photo) return null;
    return collectionFetch('/api/encounters/' + record.id)
      .then(checked)
      .then((response) => response.blob());
  }
  async function use(record: EncounterPerson, editing = false) {
    setError('');
    if (editing) {
      editPlaceDirty.current = false;
      editNotesDirty.current = false;
      setEdit({ ...record });
      return;
    }
    setBusy(true);
    const identity = collectionKey();
    try {
      const photo = await portrait(record);
      if (collectionKey() === identity) onUse(record, photo);
    } catch {
      if (collectionKey() === identity) onUse(record, null);
    } finally {
      setBusy(false);
    }
  }
  async function remove(path: string, id: string) {
    setBusy(true);
    setError('');
    try {
      await checked(await collectionFetch(path + id, { method: 'DELETE' }));
      setConfirm('');
      await load();
    } catch (e) {
      setError(errorText(e, t));
      setBusy(false);
    }
  }
  const filtered = filterEncounterPeople(records, query);
  return (
    <div
      className="encounter-collection"
      data-view={mode === 'people' ? view : undefined}
    >
      <div className="people-view-header">
        <div className="collection-heading simple-collection-heading">
          <h1>
            {mode === 'people' ? ct.encounters : ct.sent}
            <small>{mode === 'people' ? records.length : links.length}</small>
          </h1>
        </div>
        {mode === 'people' && (
          <div className="people-search-row">
            <search className="encounter-search">
              <Search size={19} aria-hidden="true" />
              <input
                ref={searchInput}
                type="search"
                aria-label={ui.search}
                placeholder={ui.search}
                autoComplete="off"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
              {query && (
                <button
                  type="button"
                  aria-label={ui.clearSearch}
                  onClick={() => {
                    setQuery('');
                    searchInput.current?.focus();
                  }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </search>
          </div>
        )}
        {mode === 'people' && (
          <div className="people-toolbar">
            <fieldset className="people-view-toggle" aria-label={ui.views}>
              <button
                className={view === 'map' ? 'active' : ''}
                aria-pressed={view === 'map'}
                onClick={() => setView('map')}
              >
                {ui.map}
              </button>
              <button
                className={view === 'list' ? 'active' : ''}
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
              >
                {ui.list}
              </button>
            </fieldset>
          </div>
        )}
        {mode === 'people' &&
          !busy &&
          !error &&
          records.length > 0 &&
          filtered.length === 0 && (
            <output className="encounter-search-empty" aria-live="polite">
              {ct.noMatches}
            </output>
          )}
      </div>
      {error && (
        <div className="inline-error collection-status" role="alert">
          <p>{error}</p>
          <button className="ghost" disabled={busy} onClick={() => void load()}>
            {t.retry}
          </button>
        </div>
      )}
      {busy && <output className="collection-status">{t.loading}</output>}
      {mode === 'people' && (
        <>
          {!busy && !error && records.length === 0 && (
            <div className="simple-collection-empty">
              <p>{ui.empty}</p>
            </div>
          )}
          {view === 'map' && (
            <EncounterMap
              compact
              records={filtered}
              locale={locale}
              revision={revision}
              onEdit={(record) => {
                if (!busy) void use(record, true);
              }}
            />
          )}
          {view === 'list' && filtered.length > 0 && (
            <>
              <div className="encounter-grid simple-encounter-grid">
                {filtered.map((r) => (
                  <article
                    className="encounter-card simple-encounter-card"
                    key={r.id}
                  >
                    <EncounterPersonProfile
                      compact
                      person={r}
                      portrait={
                        <PrivatePortrait
                          key={r.id + ':' + revision}
                          record={r}
                        />
                      }
                      locale={locale}
                      disabled={busy}
                      onNameClick={() => void use(r, true)}
                    />
                    <div className="encounter-copy">
                      {r.place && (
                        <p>
                          <MapPin size={15} />
                          {r.place}
                        </p>
                      )}
                      {r.notes?.trim() && (
                        <p className="encounter-notes">
                          <span>{ui.notes}</span>
                          {r.notes}
                        </p>
                      )}
                      <small className="encounter-date">
                        {new Date(r.created).toLocaleDateString(locale)}
                      </small>
                      <button
                        className="ghost encounter-gift-action"
                        disabled={busy}
                        onClick={() => void use(r)}
                      >
                        {t.makeGift}
                        <ArrowRight size={15} />
                      </button>
                      <div className="keepsake-actions encounter-actions">
                        <button
                          className="text-action"
                          disabled={busy}
                          onClick={() => void use(r, true)}
                        >
                          {t.edit}
                        </button>
                        {confirm !== r.id && (
                          <button
                            className="text-action delete-action"
                            disabled={busy}
                            onClick={() => setConfirm(r.id)}
                          >
                            <Trash2 size={14} />
                            {t.delete}
                          </button>
                        )}
                      </div>
                      {confirm === r.id && (
                        <div className="inline-confirm">
                          <p>{t.confirmDelete}</p>
                          <button
                            className="ghost"
                            disabled={busy}
                            onClick={() =>
                              void remove('/api/encounters/', r.id)
                            }
                          >
                            {t.delete}
                          </button>
                          <button
                            className="ghost"
                            onClick={() => setConfirm('')}
                          >
                            {t.cancel}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {mode === 'sent' && (
        <>
          {!busy && !error && !links.length && (
            <div className="simple-collection-empty">
              <p>{ui.sentEmpty}</p>
              <button className="primary" onClick={onNew}>
                {t.makeGift}
                <ArrowRight size={17} />
              </button>
            </div>
          )}
          <div className="shared-link-list simple-link-list">
            {links.map((g) => (
              <article key={g.id}>
                <div>
                  <h3>{g.name}</h3>
                  <span className="eyebrow">
                    {
                      getGift(resolveGiftType(g.country, g.giftType), locale)
                        .name
                    }
                  </span>
                </div>
                <a
                  className="ghost"
                  href={'/gift/' + g.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t.openGift}
                </a>
                <div className="sent-card-actions">
                  <p className="sent-card-date">
                    {g.giver.trim() ? g.giver + ' · ' : ''}
                    {new Date(g.created).toLocaleDateString(locale)}
                  </p>
                  <button
                    className="ghost"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          new URL('/gift/' + g.id, location.origin).href,
                        );
                      } catch {
                        setError(t.cloudError);
                      }
                    }}
                  >
                    {t.copyLink}
                  </button>
                  {confirm === g.id ? (
                    <div className="inline-confirm">
                      <p>{t.confirmRevoke}</p>
                      <button
                        className="ghost"
                        disabled={busy}
                        onClick={() => void remove('/api/gifts/', g.id)}
                      >
                        {t.revoke}
                      </button>
                      <button className="ghost" onClick={() => setConfirm('')}>
                        {t.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-action"
                      disabled={busy}
                      onClick={() => setConfirm(g.id)}
                    >
                      {t.revoke}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      <Dialog
        open={!!edit}
        onOpenChange={(v) => {
          if (!v && !busy) setEdit(null);
        }}
      >
        <DialogContent className="keepsake-dialog">
          <DialogTitle>{ui.record}</DialogTitle>
          <DialogDescription className="sr-only">{ui.record}</DialogDescription>
          {edit && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError('');
                try {
                  const f = encounterRecordForm(edit, {
                    placeChanged: editPlaceDirty.current,
                    notesChanged: editNotesDirty.current,
                  });
                  await checked(
                    await collectionFetch('/api/encounters', {
                      method: 'POST',
                      body: f,
                    }),
                  );
                  setEdit(null);
                  await load();
                } catch (err) {
                  setError(errorText(err, t));
                  setBusy(false);
                }
              }}
            >
              <EncounterPersonProfile
                person={edit}
                portrait={<PrivatePortrait record={edit} />}
                locale={locale}
              />
              <button
                className="ghost encounter-person-create"
                type="button"
                disabled={busy}
                onClick={() => {
                  setEdit(null);
                  void use(edit);
                }}
              >
                {t.makeGift}
                <ArrowRight size={16} />
              </button>
              <EncounterGiftHistory
                key={edit.id}
                encounterId={edit.id}
                locale={locale}
              />
              <label className="field">
                <span>
                  {messages[locale].place}
                  <small>{messages[locale].optional}</small>
                </span>
                <input
                  maxLength={150}
                  value={edit.place}
                  onChange={(event) => {
                    editPlaceDirty.current = true;
                    setEdit({ ...edit, place: event.target.value });
                  }}
                />
              </label>
              <label className="field">
                <span>
                  {ui.notes}
                  <small>{messages[locale].optional}</small>
                </span>
                <textarea
                  maxLength={1000}
                  rows={3}
                  value={edit.notes || ''}
                  onChange={(event) => {
                    editNotesDirty.current = true;
                    setEdit({ ...edit, notes: event.target.value });
                  }}
                />
              </label>
              <button
                className="primary full"
                disabled={
                  busy || (!editPlaceDirty.current && !editNotesDirty.current)
                }
                type="submit"
              >
                {busy ? t.saving : t.save}
              </button>
              {error && (
                <p role="alert" className="inline-error">
                  {error}
                </p>
              )}
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
