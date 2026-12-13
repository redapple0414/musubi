'use client';
import GiftCreationAnimation from '@/components/gift-creation-animation';
import '@/app/creation-loading.css';
import { initialDisplayLocale } from '@/lib/display-language';
/* oxlint-disable next/no-img-element -- Generated local Blob URLs cannot use a server image optimizer. */
/* oxlint-disable react/react-compiler -- Effects synchronize browser-only storage and object URL lifecycles. */
import { useEffect, useState, useRef } from 'react';
import { ChevronLeft, Download, Gift, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { LanguagePicker } from '@/components/gift-ui';
import {
  gifts,
  type Design,
  type Input,
  type SavedGift,
  type Profile,
} from '@/lib/gifts';
import { culture, messages, type Locale, type Messages } from '@/lib/i18n';
import { tartanImage } from '@/lib/tartan-image';
import { useCompletionSound } from '@/components/completion-sound';
import { GiftCulture } from '@/components/gift-culture';
import { visitSession } from '@/lib/visitor-session';
import type { Allowance } from '@/lib/app-usage';
import adminCopy from '@/lib/admin-copy.json';
import { readGifts, saveGift } from '@/lib/storage';
import {
  PhotoPicker,
  GiftLinkDialog,
  persistEncounter,
} from '@/components/keepsake-ui';
import { keepsakeMessages } from '@/lib/keepsake-i18n';
import { HeaderActions } from '@/components/header-actions';
import {
  ScotlandFields,
  ScotlandStory,
} from '@/components/scotland-connection';
import { serviceMessages } from '@/lib/service-i18n';
import { flowMessages } from '@/lib/flow-i18n';
import '@/app/result-compact.css';
import { collectionMessages } from '@/lib/collection-i18n';
import { collectionDetailCopy } from '@/lib/collection-detail-copy';
import { sameRecipientCopy } from '@/lib/gift-result-copy';
import {
  blobData,
  collectionFetch,
  collectionKey,
  browserCollectionKey,
  checked,
  type Encounter,
  photoColors,
} from '@/lib/keepsakes';

import { musicMessages } from '@/lib/music-i18n';
import ProfileEditor from '@/components/profile-editor';
import {
  cachedProfile,
  PROFILE_UPDATED,
  saveRemoteProfile,
} from '@/lib/profile-client';
import { creationCountries, creationCulture } from '@/lib/creation-culture';
import CountryFlag from '@/components/country-flag';
import { safeSenderProfile } from '@/lib/sender-profile';
import { safeSocialLinks } from '@/lib/social-links';
import {
  creationGiftTypesByCountry,
  isCreationGiftType,
  resolveGiftType,
  usesGiftPhoto,
  giftAudioKind,
  type GiftType,
} from '@/lib/gift-types';
import { getGift } from '@/lib/gift-catalog';
import { giftCreationInput, giftInputFields } from '@/lib/gift-input-fields';
import GiftPickerVisual from '@/components/gift-picker-visual';
import { CulturalGiftArtwork } from '@/components/cultural-gift-artwork';
import { hasGiftMedia } from '@/lib/gift-media';
import CreationProgress from '@/components/creation-progress';
import CultureStep from '@/components/culture-step';
import { assembleCalypsoSong } from '@/lib/calypso-audio';
import type { DarumaProgress, DarumaPupil } from '@/lib/daruma';
import NameVoiceField from '@/components/name-voice-field';
import RecipientQuestionGuide from '@/components/recipient-question-guide';
import type { RecipientQuestionField } from '@/lib/recipient-questions';
import { CreatedGiftCollection } from '@/components/created-gift-collection';
import {
  lastMeetingPlace,
  rememberMeetingPlace,
} from '@/lib/last-meeting-place';
import { globalFlowCopy } from '@/lib/global-flow-copy';
import { createCreatedGiftSaver } from '@/lib/created-gift-auto-save';
import {
  createCreationDraftStore,
  shouldRestoreCreationDraft,
} from '@/lib/creation-draft';
const initial: Input = {
  scottishConnection: { weave: 'personal-v2' },
  musicKind: 'calypso',
  timeOfDay: 'morning',
  dance: 'sway',
  country: 'japan',
  giftType: 'kanji',
  name: '',
  likes: '',
  giver: '',
  giverLikes: '',
  wish: '',
  pronunciation: '',
  colorA: '#276269',
  colorB: '#bf8837',
  meetingPlace: '',
  language: 'en',
};
function MusubiMark() {
  return (
    <img
      className="musubi-mark"
      src="/musubi-knot.png"
      alt=""
      width={38}
      height={38}
    />
  );
}
function useBlob(blob?: Blob | null) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Field({
  label,
  value,
  onChange,
  optional = false,
  hint = '',
  max = 150,
  t,
  question,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  optional?: boolean;
  hint?: string;
  max?: number;
  t: Messages;
  question?: RecipientQuestionField;
}) {
  return (
    <label className="field" data-recipient-question={question}>
      <span>
        {label}
        {optional && <small>{t.optional}</small>}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hint}
        required={!optional}
        maxLength={max}
      />
    </label>
  );
}
export default function Home({
  initialView = 'country',
}: { initialView?: 'country' | 'saved' } = {}) {
  const [locale, setLocale] = useState<Locale>('en');
  const [questionLanguage, setQuestionLanguage] = useState<Locale>();
  const t = messages[locale];
  const ft = flowMessages[locale];
  const st = serviceMessages[locale];
  const [services, setServices] = useState<{
    openai: boolean;
    music: boolean;
  } | null>(null);
  const kt = keepsakeMessages[locale];
  const ct = collectionMessages[locale];
  const mt = musicMessages[locale];
  const at = adminCopy[locale];
  const completion = useCompletionSound();
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  useEffect(() => {
    const refresh = () => {
      void visitSession(true)
        .then(setAllowance)
        .catch(() => {});
    };
    void visitSession()
      .then(setAllowance)
      .catch(() => {});
    window.addEventListener('focus', refresh);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          refresh();
          schedule();
        },
        86400000 - ((Date.now() + 9 * 3600000) % 86400000) + 100,
      );
    };
    schedule();
    return () => {
      window.removeEventListener('focus', refresh);
      clearTimeout(timer);
    };
  }, []);
  const [artBlocked, setArtBlocked] = useState(false);
  const blockedDraft = useRef<{
    input: string;
    photo: Blob | null;
    usePhoto: boolean;
  } | null>(null);
  const [profile, setProfile] = useState<Profile>({
    country: 'japan',
    name: '',
    likes: '',
  });
  const generationProfile = useRef<Profile>(profile);
  const [view, setView] = useState<
    'country' | 'culture' | 'profile' | 'make' | 'result' | 'saved'
  >(initialView);
  const [input, setInput] = useState<Input>(initial);
  const [profileDraft, setProfileDraft] = useState<Profile>({
    country: 'japan',
    name: '',
  });
  const [profileReturn, setProfileReturn] = useState<typeof view>('country');
  const generationScope = useRef<string | null>(
    typeof window === 'undefined' ? null : collectionKey(),
  );
  const isGenerationScope = () =>
    generationScope.current !== null &&
    generationScope.current === collectionKey();
  const assertGenerationScope = () => {
    if (!isGenerationScope()) throw new Error('Collection changed');
  };
  const createdSaver = useRef(
    createCreatedGiftSaver((gift) => {
      assertGenerationScope();
      return saveGift(gift);
    }),
  );
  const generationRevision = useRef(0);
  const encounterNavigation = useRef(0);
  const encounterRequest = useRef<AbortController | null>(null);
  const draftStore = useRef<ReturnType<typeof createCreationDraftStore> | null>(
    null,
  );
  const draftActive = useRef(initialView !== 'saved');
  const draftPhotoRevision = useRef(0);
  const [draftReady, setDraftReady] = useState(false);
  const [design, setDesign] = useState<Design | null>(null);
  const [image, setImage] = useState<Blob | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [format, setFormat] = useState<SavedGift['format']>();
  const [switchingGift, setSwitchingGift] = useState(false);
  const [darumaProgress, setDarumaProgress] = useState<DarumaProgress>();
  const [darumaOriginalImage, setDarumaOriginalImage] = useState<Blob>();
  const [loading, setLoading] = useState<keyof Messages | null>(null);
  const [error, setError] = useState<keyof Messages | null>(null);
  const [notice, setNotice] = useState<keyof Messages | null>(null);
  const [saved, setSaved] = useState<SavedGift[]>([]);
  const [showConnection, setShowConnection] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [nameVoiceBusy, setNameVoiceBusy] = useState(false);
  const [usePhoto, setUsePhoto] = useState(true);
  const [encounterId, setEncounterId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [showGiftLink, setShowGiftLink] = useState(false);
  const [cloudMessage, setCloudMessage] = useState('');
  const art = useBlob(image);
  const song = useBlob(audio);
  const kind = resolveGiftType(input.country, input.giftType);
  const inputFields = giftInputFields(kind);
  const selected = getGift(kind, locale);
  const audioKind = giftAudioKind(kind);
  const completeMedia =
    !!design &&
    hasGiftMedia({
      country: input.country,
      giftType: input.giftType,
      design,
      image: !!image,
      audio: !!audio,
    });
  const ui = globalFlowCopy[locale];
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    let active = true;
    const drafts = createCreationDraftStore(
      undefined,
      undefined,
      undefined,
      undefined,
      {
        scope: collectionKey(),
        adoptLegacy: collectionKey() === browserCollectionKey(),
      },
    );
    draftStore.current = drafts;
    let hydratedProfile: Profile | undefined;
    try {
      const l = initialDisplayLocale();
      setLocale(l);
      setInput((v) => ({
        ...v,
        language: l,
        meetingPlace: lastMeetingPlace(),
      }));
      const current = cachedProfile();
      if (current) {
        hydratedProfile = {
          ...current,
          country: creationCulture(current) || current.country,
        };
        setProfile(hydratedProfile);
        setProfileDraft(hydratedProfile);
        setInput((value) => ({
          ...value,
          country: hydratedProfile!.country,
          giftType: resolveGiftType(hydratedProfile!.country, undefined),
          giver: hydratedProfile!.name,
          giverLikes: hydratedProfile!.likes || '',
        }));
      }
    } catch {
      setError('storage');
    }
    const allowed = creationCulture(hydratedProfile || null);
    const requestedCulture = gifts.find(
      (g) => g.id === query.get('culture') && g.id === allowed,
    )?.id;
    let requestedGift: GiftType | undefined;
    const requestedGiftValue =
      allowed === 'mexico' && query.get('gift') === 'loteria'
        ? 'calavera'
        : query.get('gift');
    if (allowed && isCreationGiftType(allowed, requestedGiftValue)) {
      try {
        requestedGift = resolveGiftType(allowed, requestedGiftValue);
      } catch {
        /* A mismatched bookmark returns to the person's own choices. */
      }
    }
    if (requestedGift || requestedCulture) {
      const country = allowed!;
      setInput((value) => ({
        ...value,
        country,
        giftType: requestedGift || resolveGiftType(country, undefined),
        giver: hydratedProfile?.name || '',
        giverLikes: hydratedProfile?.likes || '',
      }));
      setView('culture');
    }
    if (query.get('settings') === '1') setShowConnection(true);
    if (query.get('profile') === '1') setView('profile');
    if (query.get('view') === 'saved') setView('saved');
    const savedRoute = initialView === 'saved' || query.get('view') === 'saved';
    draftActive.current = !savedRoute && !query.has('encounter');
    const draft = drafts.read();
    if (
      draft &&
      shouldRestoreCreationDraft(draft, {
        country: query.get('culture'),
        gift: query.get('gift'),
        encounter: query.has('encounter'),
        saved: savedRoute,
      })
    ) {
      setInput((value) => ({ ...value, ...draft.input }));
      setUsePhoto(true);
      setEncounterId(draft.encounterId || null);
      if (!query.has('profile')) setView(draft.stage);
      const revision = draftPhotoRevision.current;
      void drafts
        .readPhoto(draft)
        .then((restored) => {
          if (active && revision === draftPhotoRevision.current)
            setPhoto(draft.usePhoto ? restored : null);
        })
        .finally(() => {
          if (active) setDraftReady(true);
        });
    } else {
      if (!savedRoute && !query.has('encounter') && requestedCulture)
        drafts.clear();
      setDraftReady(true);
    }
    const encounter = query.get('encounter');
    if (!savedRoute && encounter && /^[a-f0-9]{32}$/.test(encounter)) {
      void (async () => {
        const own = collectionKey(),
          navigation = encounterNavigation.current,
          photoRevision = draftPhotoRevision.current;
        const controller = new AbortController();
        encounterRequest.current?.abort();
        encounterRequest.current = controller;
        const current = () =>
          active &&
          !controller.signal.aborted &&
          collectionKey() === own &&
          encounterNavigation.current === navigation &&
          draftPhotoRevision.current === photoRevision &&
          new URLSearchParams(location.search).get('encounter') === encounter;
        try {
          const { encounters } = (await collectionFetch('/api/encounters', {
            signal: controller.signal,
          })
            .then(checked)
            .then((r) => r.json())) as { encounters: Encounter[] };
          if (!current()) return;
          const record = encounters.find((r) => r.id === encounter);
          if (!record) throw new Error();
          const portrait = record.photo
            ? collectionFetch('/api/encounters/' + encounter, {
                signal: controller.signal,
              })
                .then(checked)
                .then((r) => r.blob())
                .catch(() => null)
            : Promise.resolve(null);
          const p = cachedProfile() || hydratedProfile || null;
          if (!current()) return;
          const l = initialDisplayLocale();
          setInput({
            ...initial,
            country: creationCulture(p) || 'japan',
            giftType: resolveGiftType(creationCulture(p) || 'japan', undefined),
            giver: p?.name || '',
            giverLikes: p?.likes || '',
            name: record.name,
            likes: record.likes,
            wish: record.wish || '',
            meetingPlace: record.place,
            recipientCountry: record.country,
            language: l,
          });
          setPhoto(null);
          setEncounterId(encounter);
          setUsePhoto(true);
          draftActive.current = true;
          setView('country');
          const image = await portrait;
          if (current()) setPhoto(image);
        } catch {
          if (current()) setCloudMessage(keepsakeMessages.en.cloudError);
        } finally {
          controller.abort();
          if (encounterRequest.current === controller)
            encounterRequest.current = null;
        }
      })();
    }
    void fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (
          r &&
          typeof r === 'object' &&
          'openai' in r &&
          'music' in r &&
          typeof r.openai === 'boolean' &&
          typeof r.music === 'boolean'
        )
          setServices({ openai: r.openai, music: r.music });
      })
      .catch(() => {});
    void readGifts()
      .then(setSaved)
      .catch(() => setError('storage'));
    return () => {
      active = false;
      encounterRequest.current?.abort();
    };
  }, [initialView]);
  useEffect(() => {
    if (
      !draftReady ||
      !draftActive.current ||
      !['country', 'culture', 'make'].includes(view)
    )
      return;
    draftStore.current?.save(
      input,
      view as 'country' | 'culture' | 'make',
      photo,
      usePhoto,
      encounterId,
    );
  }, [draftReady, input, view, photo, usePhoto, encounterId]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = 'musubi · ' + t.start;
  }, [locale, t.start]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);
  useEffect(() => {
    const refresh = () => {
      const own = cachedProfile();
      if (!own) return;
      const country = creationCulture(own) || own.country;
      setProfile({ ...own, country });
      if (view === 'profile') setProfileDraft({ ...own, country });
      if (
        view !== 'result' &&
        view !== 'saved' &&
        !(view === 'profile' && profileReturn === 'result')
      )
        setInput((value) => ({
          ...value,
          country,
          giftType: resolveGiftType(
            country,
            value.country === country &&
              isCreationGiftType(country, value.giftType)
              ? value.giftType
              : undefined,
          ),
          giver: own.name,
          giverLikes: own.likes || '',
        }));
    };
    window.addEventListener(PROFILE_UPDATED, refresh);
    return () => window.removeEventListener(PROFILE_UPDATED, refresh);
  }, [view, profileReturn]);
  const allowedCulture = creationCulture(profile);
  useEffect(() => {
    if (
      (view === 'culture' || view === 'make') &&
      allowedCulture !== input.country
    )
      setView('country');
  }, [allowedCulture, input.country, view]);
  const changeLanguage = (l: Locale) => {
    setLocale(l);
    const nextURL = new URL(location.href);
    nextURL.searchParams.set('lang', l);
    history.replaceState(history.state, '', nextURL);
    if (
      view !== 'result' &&
      !(view === 'profile' && profileReturn === 'result')
    )
      setInput((v) => (v.language === locale ? { ...v, language: l } : v));
    try {
      localStorage.setItem('musubi-language', l);
    } catch {
      setError('storage');
    }
  };
  const patch = (key: keyof Input, value: string) => {
    encounterNavigation.current++;
    encounterRequest.current?.abort();
    if (key === 'meetingPlace') rememberMeetingPlace(value);
    setInput((v) => ({ ...v, [key]: value }));
  };
  const go = (v: typeof view) => {
    encounterNavigation.current++;
    encounterRequest.current?.abort();
    setError(null);
    setNotice(null);
    setView(v);
  };
  const openProfile = () => {
    setProfileDraft(cachedProfile() || profile);
    setProfileReturn(view === 'profile' ? 'country' : view);
    go('profile');
  };
  const continueProfile = async (next: Profile) => {
    const own = await saveRemoteProfile(next);
    const updated = { ...own, country: creationCulture(own) || next.country };
    setProfile(updated);
    setProfileDraft(updated);
    if (profileReturn !== 'result' && profileReturn !== 'saved')
      setInput((value) => ({
        ...value,
        country: updated.country,
        giftType: resolveGiftType(
          updated.country,
          value.country === updated.country &&
            isCreationGiftType(updated.country, value.giftType)
            ? value.giftType
            : undefined,
        ),
        giver: updated.name,
        giverLikes: updated.likes || '',
      }));
    go(profileReturn);
  };
  const request = async (path: string, details: Input, ready?: Design) => {
    assertGenerationScope();
    await visitSession();
    assertGenerationScope();
    const photoInput =
      ['design', 'art'].includes(path) &&
      usesGiftPhoto(resolveGiftType(details.country, details.giftType)) &&
      photo &&
      usePhoto
        ? { photo: await blobData(photo), usePhoto: true }
        : {};
    assertGenerationScope();
    const response = await collectionFetch('/api/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: giftCreationInput(details),
        design: ready,
        ...photoInput,
      }),
    });
    assertGenerationScope();
    if (!response.ok) {
      const detail = (await response.json().catch(() => ({}))) as {
        code?: string;
      };
      assertGenerationScope();
      if (detail.code === 'moderation')
        blockedDraft.current = {
          input: JSON.stringify(details),
          photo,
          usePhoto,
        };
      throw new Error(
        response.status === 503
          ? 'missing'
          : response.status === 429
            ? detail.code === 'quota'
              ? 'quota'
              : 'limit'
            : response.status === 504
              ? 'timeout'
              : ['authorization', 'generation', 'moderation'].includes(
                    detail.code || '',
                  )
                ? detail.code
                : 'failed',
      );
    }
    return response;
  };
  const create = async () => {
    if (!isGenerationScope() || nameVoiceBusy) return;
    generationProfile.current = { ...profile };
    if (creationCulture(profile) !== input.country) {
      go('country');
      return;
    }
    if (
      blockedDraft.current &&
      blockedDraft.current.input === JSON.stringify(input) &&
      blockedDraft.current.photo === photo &&
      blockedDraft.current.usePhoto === usePhoto
    ) {
      setArtBlocked(true);
      setView(design ? 'result' : 'make');
      return;
    }
    generationRevision.current += 1;
    createdSaver.current.reset();
    setDarumaProgress(undefined);
    setDarumaOriginalImage(undefined);
    setArtBlocked(false);
    setError(null);
    setNotice(null);
    completion.prepare(input.country);
    setSavedId(null);
    setSharedId(null);
    setCloudMessage('');
    setDesign(null);
    setImage(null);
    setAudio(null);
    setFormat(undefined);
    try {
      setLoading('writing');
      const enriched = {
        ...input,
        giftType: kind,
        language: locale,
        ...(kind === 'tartan'
          ? {
              scottishConnection: {
                ...input.scottishConnection,
                weave: 'personal-v2' as const,
              },
            }
          : {}),
        ...(kind === 'calypso' ? { musicKind: 'calypso' as const } : {}),
        photoColors:
          photo && usePhoto && usesGiftPhoto(kind)
            ? await photoColors(photo)
            : undefined,
      };
      assertGenerationScope();
      setInput(enriched);
      try {
        const id = await persistEncounter(enriched, photo, encounterId);
        assertGenerationScope();
        setEncounterId(id);
      } catch {
        assertGenerationScope();
        setCloudMessage(kt.cloudError);
      }
      const response = await request('design', enriched);
      const data = (await response.json().catch(() => {
        throw new Error('generation');
      })) as { design?: Design } | null;
      assertGenerationScope();
      const next = data?.design;
      // Only the woven gift consumes this palette. An empty palette must not
      // stop an otherwise valid image or song before its generation request.
      if (
        !next ||
        (kind === 'tartan' &&
          (!Array.isArray(next.colors) || next.colors.length !== 3))
      )
        throw new Error('generation');
      setDesign(next);
      setView('result');
      if (audioKind) {
        setLoading('composing');
        const voice = await (
          await request(
            audioKind === 'robber' ? 'speech' : 'music',
            enriched,
            next,
          )
        ).blob();
        assertGenerationScope();
        const music =
          audioKind === 'calypso'
            ? await assembleCalypsoSong(voice, enriched.name)
            : voice;
        assertGenerationScope();
        setAudio(music);
      }
      let result: Blob;
      let details = enriched;
      if (kind === 'tartan') {
        details = {
          ...enriched,
          colorA: next.colors[0],
          colorB: next.colors[1],
          colorC: next.colors[2],
        };
        const weave = await (await request('tartan', details, next)).blob();
        assertGenerationScope();
        result = await tartanImage(weave);
      } else {
        setLoading('painting');
        result = await (await request('art', enriched, next)).blob();
      }
      assertGenerationScope();
      setDesign(next);
      setInput(details);
      setImage(result);
      setFormat(kind === 'kaavad' ? 'kaavad-v1' : undefined);
      go('result');
      void completion.play(details.country);
    } catch (e) {
      if (!isGenerationScope()) return;
      if (e instanceof Error && e.message === 'moderation') {
        setArtBlocked(true);
        setError(null);
        return;
      }
      setError(
        e instanceof Error &&
          [
            'missing',
            'limit',
            'quota',
            'authorization',
            'generation',
            'timeout',
          ].includes(e.message)
          ? (e.message as keyof Messages)
          : 'failed',
      );
    } finally {
      if (isGenerationScope()) {
        setLoading(null);
        void visitSession(true)
          .then((value) => {
            if (isGenerationScope()) setAllowance(value);
          })
          .catch(() => {});
      }
    }
  };
  const retryArt = async () => {
    if (!isGenerationScope() || !design || artBlocked || (audioKind && !audio))
      return;
    setError(null);
    setLoading('painting');
    completion.prepare(input.country);
    try {
      if (kind === 'tartan') {
        const details = {
          ...input,
          colorA: design.colors[0],
          colorB: design.colors[1],
          colorC: design.colors[2],
        };
        const weave = await (await request('tartan', details, design)).blob();
        assertGenerationScope();
        const blob = await tartanImage(weave);
        assertGenerationScope();
        setImage(blob);
        setInput(details);
      } else {
        const blob = await (await request('art', input, design)).blob();
        assertGenerationScope();
        setImage(blob);
      }
      void completion.play(input.country);
      setFormat(kind === 'kaavad' ? 'kaavad-v1' : undefined);
      setSavedId(null);
      setSharedId(null);
    } catch (e) {
      if (!isGenerationScope()) return;
      if (e instanceof Error && e.message === 'moderation') {
        setArtBlocked(true);
        setError(null);
        return;
      }
      setError(
        e instanceof Error &&
          [
            'missing',
            'limit',
            'quota',
            'authorization',
            'generation',
            'timeout',
          ].includes(e.message)
          ? (e.message as keyof Messages)
          : 'failed',
      );
    } finally {
      if (isGenerationScope()) {
        setLoading(null);
        void visitSession(true)
          .then((value) => {
            if (isGenerationScope()) setAllowance(value);
          })
          .catch(() => {});
      }
    }
  };
  const makeMusic = async () => {
    if (!isGenerationScope() || !design || !audioKind) return;
    setSharedId(null);
    setError(null);
    completion.prepare(input.country);
    try {
      setLoading('composing');
      const voice = await (
        await request(
          audioKind === 'robber' ? 'speech' : 'music',
          input,
          design,
        )
      ).blob();
      assertGenerationScope();
      const music =
        audioKind === 'calypso'
          ? await assembleCalypsoSong(voice, input.name)
          : voice;
      assertGenerationScope();
      setAudio(music);
      if (!image) {
        setLoading('painting');
        const cover = await (await request('art', input, design)).blob();
        assertGenerationScope();
        setImage(cover);
      }
      void completion.play(input.country);
      setSavedId(null);
    } catch (e) {
      if (!isGenerationScope()) return;
      setError(
        e instanceof Error &&
          [
            'missing',
            'limit',
            'quota',
            'authorization',
            'generation',
            'timeout',
          ].includes(e.message)
          ? (e.message as keyof Messages)
          : 'failed',
      );
    } finally {
      if (isGenerationScope()) {
        setLoading(null);
        void visitSession(true)
          .then((value) => {
            if (isGenerationScope()) setAllowance(value);
          })
          .catch(() => {});
      }
    }
  };
  const ensureCompletedGiftSaved = async () => {
    assertGenerationScope();
    if (!design || !completeMedia) throw new Error('incompleteGift');
    const item = !createdSaver.current.current()
      ? await createdSaver.current.save({
          input,
          design,
          image: image || undefined,
          audio: audio || undefined,
          format,
          daruma: darumaProgress,
          darumaOriginalImage,
          sharedId: sharedId || undefined,
          encounterId: encounterId || undefined,
          giverProfile: safeSenderProfile(generationProfile.current),
          giverSocials: safeSocialLinks(generationProfile.current.socials),
        })
      : await createdSaver.current.ensureSaved();
    assertGenerationScope();
    if (!item) throw new Error('incompleteGift');
    return item;
  };
  const share = async () => {
    const revision = generationRevision.current;
    try {
      const item = await ensureCompletedGiftSaved();
      if (!isGenerationScope() || revision !== generationRevision.current)
        return;
      setSavedId(item.id);
      setShowGiftLink(true);
    } catch {
      if (isGenerationScope() && revision === generationRevision.current)
        setError('storage');
    }
  };
  useEffect(() => {
    if (
      !isGenerationScope() ||
      view !== 'result' ||
      loading ||
      !design ||
      !hasGiftMedia({
        country: input.country,
        giftType: input.giftType,
        design,
        image: !!image,
        audio: !!audio,
      })
    )
      return;
    const revision = generationRevision.current;
    void createdSaver.current
      .save({
        input,
        design,
        image: image || undefined,
        audio: audio || undefined,
        format,
        daruma: darumaProgress,
        darumaOriginalImage,
        sharedId: sharedId || undefined,
        encounterId: encounterId || undefined,
        giverProfile: safeSenderProfile(generationProfile.current),
        giverSocials: safeSocialLinks(generationProfile.current.socials),
      })
      .then((item) => {
        if (!isGenerationScope() || revision !== generationRevision.current)
          return;
        draftActive.current = false;
        draftStore.current?.clear();
        setSavedId(item.id);
        setSaved((list) => [item, ...list.filter((old) => old.id !== item.id)]);
      })
      .catch(() => {
        if (isGenerationScope() && revision === generationRevision.current)
          setError('storage');
      });
  }, [
    view,
    loading,
    design,
    image,
    audio,
    input,
    format,
    darumaProgress,
    darumaOriginalImage,
    sharedId,
    encounterId,
  ]);
  const startNewGift = () => {
    generationRevision.current += 1;
    createdSaver.current.reset();
    setDarumaProgress(undefined);
    setDarumaOriginalImage(undefined);
    draftPhotoRevision.current += 1;
    draftStore.current?.clear();
    draftActive.current = true;
    setDraftReady(true);
    setInput({
      ...initial,
      country: profile.country,
      giftType: resolveGiftType(profile.country, undefined),
      giver: profile.name,
      giverLikes: profile.likes || '',
      meetingPlace: lastMeetingPlace(),
      language: locale,
    });
    setPhoto(null);
    setEncounterId(null);
    setDesign(null);
    setImage(null);
    setAudio(null);
    setFormat(undefined);
    setSavedId(null);
    setSharedId(null);
    setArtBlocked(false);
    history.replaceState(null, '', '/?lang=' + locale);
    go('country');
  };
  const chooseGift = (giftType: GiftType) => {
    const country = creationCulture(profile);
    if (!country || !isCreationGiftType(country, giftType)) return;
    draftPhotoRevision.current += 1;
    draftStore.current?.clear();
    draftActive.current = true;
    setDraftReady(true);
    generationRevision.current += 1;
    createdSaver.current.reset();
    setDarumaProgress(undefined);
    setDarumaOriginalImage(undefined);
    setProfile((current) => ({ ...current, country }));
    setInput((current) => ({
      ...current,
      country,
      giftType,
      giver: profile.name,
      giverLikes: profile.likes || '',
    }));
    setDesign(null);
    setImage(null);
    setAudio(null);
    setSavedId(null);
    setSharedId(null);
    history.replaceState(
      null,
      '',
      '/?culture=' + country + '&gift=' + giftType + '&lang=' + locale,
    );
    go('culture');
  };
  const anotherGift = async (next: GiftType) => {
    const country = creationCulture(profile);
    if (
      loading ||
      switchingGift ||
      !isGenerationScope() ||
      !country ||
      next === kind ||
      !isCreationGiftType(country, next)
    )
      return;
    const revision = generationRevision.current;
    setSwitchingGift(true);
    try {
      const item = await ensureCompletedGiftSaved();
      if (!isGenerationScope() || revision !== generationRevision.current)
        return;
      setSaved((list) => [item, ...list.filter((old) => old.id !== item.id)]);
      chooseGift(next);
    } catch {
      if (isGenerationScope() && revision === generationRevision.current)
        setError('storage');
    } finally {
      if (isGenerationScope()) setSwitchingGift(false);
    }
  };
  const renderedRevision = generationRevision.current;
  const completeDaruma = async (completed: Blob, pupil: DarumaPupil) => {
    assertGenerationScope();
    if (
      generationRevision.current !== renderedRevision ||
      kind !== 'daruma' ||
      !design ||
      !image
    )
      throw new Error('changed');
    const previous = createdSaver.current.current();
    const progress: DarumaProgress = {
      status: 'fulfilled',
      pupil,
      fulfilledAt: Date.now(),
    };
    const original = darumaOriginalImage || image;
    const item = await createdSaver.current.save({
      input,
      design,
      image: completed,
      audio: audio || undefined,
      format,
      encounterId: encounterId || undefined,
      daruma: progress,
      darumaOriginalImage: original,
      giverProfile:
        previous?.giverProfile ?? safeSenderProfile(generationProfile.current),
      giverSocials:
        previous?.giverSocials ??
        safeSocialLinks(generationProfile.current.socials),
    });
    assertGenerationScope();
    if (generationRevision.current !== renderedRevision) return;
    setImage(completed);
    setDarumaProgress(progress);
    setDarumaOriginalImage(original);
    setSharedId(null);
    setSavedId(item.id);
    setSaved((list) => [item, ...list.filter((old) => old.id !== item.id)]);
  };
  const themeCountry =
    view === 'profile' || view === 'saved' || view === 'country'
      ? allowedCulture || 'neutral'
      : input.country;
  return (
    <main
      className={'culture-shell global-flow culture-' + themeCountry}
      data-view={view}
      aria-busy={!!loading}
    >
      <div className="creation-header">
        <header className="topbar">
          <button
            className="brand"
            aria-label="musubi"
            onClick={() => go('country')}
            disabled={!!loading}
          >
            <MusubiMark />
            <span>musubi</span>
          </button>
          <HeaderActions
            locale={locale}
            onChange={changeLanguage}
            current={view === 'saved' ? 'sent' : undefined}
            disabled={!!loading}
            onSettings={() => setShowConnection(true)}
            onProfile={openProfile}
            onHome={() => go('country')}
            navigation={view === 'saved' ? 'sent' : 'create'}
          />
        </header>
        {view !== 'saved' && view !== 'profile' && (
          <CreationProgress
            locale={locale}
            step={
              view === 'country'
                ? 1
                : view === 'culture'
                  ? 2
                  : view === 'result' || loading
                    ? 4
                    : 3
            }
            generating={!!loading}
            complete={view === 'result' && completeMedia && !loading}
          />
        )}
      </div>
      {view === 'country' && (
        <section className="country-screen">
          <h1 className="sr-only">{ui.choose}</h1>
          {!allowedCulture && (
            <div className="form-card coming-soon">
              <p>
                {
                  {
                    ja: 'あなたの国の文化は、今後対応予定です。',
                    en: 'Gifts from your country are coming soon.',
                    es: 'Los regalos de tu país estarán disponibles próximamente.',
                    pt: 'Os presentes do seu país estarão disponíveis em breve.',
                    hi: 'आपके देश की संस्कृति के उपहार जल्द उपलब्ध होंगे।',
                  }[locale]
                }
              </p>
              <section
                className="supported-countries"
                aria-labelledby="supported-countries-heading"
              >
                <h2 id="supported-countries-heading">
                  {ui.supportedCountries}
                </h2>
                <ul>
                  {Object.entries(creationCountries).map(([code, country]) => (
                    <li key={code}>
                      <CountryFlag code={code} />
                      <span>{culture(locale, country).country}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <button type="button" className="ghost" onClick={openProfile}>
                {t.profile}
              </button>
            </div>
          )}
          <div className="country-choices" aria-label={t.giftCountry}>
            {(allowedCulture
              ? creationGiftTypesByCountry[allowedCulture]
              : []
            ).map((giftType) => {
              const gift = getGift(giftType, locale);
              return (
                <article
                  className={'country-choice gift-choice choice-' + giftType}
                  key={giftType}
                >
                  <button
                    type="button"
                    className="country-create-link"
                    onClick={() => chooseGift(giftType)}
                    aria-label={gift.name + ' · ' + ft.choose}
                  >
                    <div className="sample-cover-button">
                      <GiftPickerVisual
                        giftType={giftType}
                        locale={locale}
                        className="country-card-visual"
                      />
                    </div>
                    <div className="country-select-button">
                      <div className="country-choice-copy">
                        <h2>{gift.name}</h2>
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {view === 'culture' && (
        <CultureStep
          key={kind + locale}
          giftType={kind}
          country={input.country}
          locale={locale}
          onBack={() => go('country')}
          onContinue={() => go('make')}
        />
      )}
      {view === 'profile' && (
        <section className="profile-screen streamlined">
          <h1>{t.profile}</h1>
          <ProfileEditor
            value={profileDraft}
            onChange={setProfileDraft}
            locale={locale}
            onCancel={() => go(profileReturn)}
            onSave={continueProfile}
          />
        </section>
      )}
      {view === 'make' && (
        <section className="make-screen streamlined">
          <div className="minimum-make-heading back-title-row">
            <button
              className="back"
              aria-label={ui.back}
              onClick={() => go('culture')}
              disabled={!!loading}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <h1 id="gift-input-heading" tabIndex={-1}>
              {selected.name}
            </h1>
          </div>
          {artBlocked && (
            <p className="inline-error" role="alert">
              {mt.blocked}
            </p>
          )}
          <div className="form-layout">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <fieldset
                disabled={!!loading}
                className="form-card recipient-essential gift-input-form"
              >
                <RecipientQuestionGuide
                  key={kind}
                  locale={locale}
                  language={questionLanguage || locale}
                  onLanguageChange={setQuestionLanguage}
                  disabled={!!loading}
                />
                <div className="recipient-identity">
                  <div className="recipient-name-fields">
                    <div
                      className="recipient-question-scope"
                      data-recipient-question="name"
                    >
                      <NameVoiceField
                        label={t.theirName}
                        value={input.name}
                        onChange={(v) => patch('name', v)}
                        placeholder={ui.nameHint}
                        required
                        locale={locale}
                        spokenLanguage={input.spokenLanguage}
                        onSpokenLanguageChange={(v) =>
                          patch('spokenLanguage', v)
                        }
                        onBusy={setNameVoiceBusy}
                        disabled={!!loading}
                      />
                    </div>
                  </div>
                </div>
                <div className="gift-input-details">
                  {inputFields.likes && (
                    <Field
                      question="likes"
                      label={t.theirLikes}
                      value={input.likes}
                      onChange={(v) => patch('likes', v)}
                      optional
                      hint={ui.likesHint}
                      t={t}
                    />
                  )}
                  {inputFields.place && (
                    <Field
                      question="place"
                      label={t.place}
                      value={input.meetingPlace || ''}
                      onChange={(v) => patch('meetingPlace', v)}
                      optional
                      hint={ui.placeHint}
                      t={t}
                    />
                  )}
                  {inputFields.wish && (
                    <Field
                      question="goal"
                      label={t.wish}
                      value={input.wish}
                      onChange={(v) => patch('wish', v)}
                      optional
                      hint={ui.wishHint}
                      t={t}
                    />
                  )}
                </div>
                {inputFields.photo && (
                  <div
                    className="recipient-question-scope"
                    data-recipient-question="photo"
                  >
                    <PhotoPicker
                      photo={photo}
                      onChange={(next) => {
                        draftPhotoRevision.current += 1;
                        setPhoto(next);
                        setUsePhoto(true);
                      }}
                      onBusy={setPhotoBusy}
                      locale={locale}
                      disabled={!!loading}
                    />
                  </div>
                )}
                {inputFields.scotland && (
                  <div
                    className="recipient-question-scope"
                    data-recipient-question="scotland"
                  >
                    <ScotlandFields
                      value={input.scottishConnection || {}}
                      onChange={(scottishConnection) =>
                        setInput((v) => ({ ...v, scottishConnection }))
                      }
                      locale={locale}
                    />
                  </div>
                )}
                <div className="gift-input-actions">
                  <button
                    className="primary full"
                    type="submit"
                    disabled={
                      !draftReady ||
                      !!loading ||
                      allowance?.remaining === 0 ||
                      (kind === 'robber' && (allowance?.remaining ?? 2) < 2) ||
                      photoBusy ||
                      nameVoiceBusy ||
                      !input.name.trim()
                    }
                  >
                    {loading ? t[loading] : t.create}
                  </button>
                </div>
              </fieldset>
              {kind === 'robber' && (allowance?.remaining ?? 2) < 2 && (
                <output className="connection-hint">
                  {ui.insufficientCredits}
                </output>
              )}
              {services &&
                (!services.openai ||
                  (kind === 'calypso' && !services.music)) && (
                  <output className="connection-hint">
                    {kind === 'calypso' && !services.music
                      ? st.musicUnavailable
                      : st.unavailable}
                  </output>
                )}
            </form>
          </div>
        </section>
      )}
      {view === 'result' && design && (
        <section className="result-screen gift-focused culture-first-result result-compact">
          <div className="result-head">
            <div>
              <h1>{selected.name}</h1>
            </div>
          </div>
          <div className="result-layout culture-first-layout">
            <div
              className={
                'creation-artwork' +
                (!loading && completeMedia ? ' gift-creation-ready' : '')
              }
            >
              {!loading && completeMedia && <GiftCreationAnimation />}
              {art || song || design.music ? (
                <CulturalGiftArtwork
                  country={input.country}
                  giftType={input.giftType}
                  design={design}
                  name={input.name}
                  locale={locale}
                  art={art}
                  audio={song}
                  format={format}
                  daruma={darumaProgress}
                  onDarumaComplete={completeDaruma}
                  disabled={!!loading}
                />
              ) : (
                <output className="art-pending">
                  {loading ? (
                    <span
                      className="creation-loading-spinner"
                      aria-hidden="true"
                    />
                  ) : (
                    <Sparkles size={32} aria-hidden="true" />
                  )}
                  <p>
                    {loading
                      ? t[loading]
                      : artBlocked
                        ? mt.blocked
                        : ct.artPending}
                  </p>
                </output>
              )}
              {!loading && (!completeMedia || !image) && (
                <div className="creation-media-recovery">
                  {artBlocked ? (
                    <button className="primary" onClick={() => go('make')}>
                      {mt.edit}
                    </button>
                  ) : (
                    <>
                      {audioKind && !audio ? (
                        <button
                          className="primary"
                          disabled={
                            allowance?.remaining === 0 ||
                            (kind === 'robber' &&
                              (allowance?.remaining ?? 2) < 2)
                          }
                          onClick={() => void makeMusic()}
                        >
                          {ui.retryAudio}
                        </button>
                      ) : (
                        !image && (
                          <button
                            className="primary"
                            disabled={allowance?.remaining === 0}
                            onClick={() => void retryArt()}
                          >
                            {ct.retryArt}
                          </button>
                        )
                      )}
                      <button className="ghost" onClick={() => go('make')}>
                        {t.edit}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <aside className="gift-cultural-aside">
              <div className="gift-handoff">
                <GiftCulture
                  compactSummary
                  name={input.name}
                  place={input.meetingPlace}
                  giftType={input.giftType}
                  country={input.country}
                  locale={locale}
                  giftLanguage={input.language || locale}
                  design={design}
                >
                  {kind === 'tartan' && (
                    <ScotlandStory
                      connection={design.scottishConnection}
                      name={input.name}
                      giver={input.giver}
                      colors={design.colors}
                      locale={locale}
                    />
                  )}
                </GiftCulture>
                <div className="result-primary-actions">
                  <button
                    className="primary full"
                    onClick={() => void share()}
                    disabled={!!loading || switchingGift || !completeMedia}
                  >
                    <Gift size={19} />
                    {collectionDetailCopy[locale].share}
                  </button>
                </div>
                {audio && (
                  <div className="gift-secondary-actions">
                    {audio && (
                      <button
                        className="text-action"
                        onClick={() =>
                          download(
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

                <section className="same-recipient-gifts">
                  <h2>{sameRecipientCopy[locale]}</h2>
                  <div>
                    {(allowedCulture
                      ? creationGiftTypesByCountry[allowedCulture]
                      : []
                    )
                      .filter((next) => next !== kind)
                      .map((next) => (
                        <button
                          key={next}
                          className="ghost"
                          disabled={
                            !!loading || switchingGift || !completeMedia
                          }
                          onClick={() => void anotherGift(next)}
                        >
                          {getGift(next, locale).name}
                        </button>
                      ))}
                  </div>
                </section>
              </div>
            </aside>
          </div>
        </section>
      )}
      {view === 'saved' && (
        <CreatedGiftCollection
          locale={locale}
          saved={saved}
          onDeleted={() =>
            void readGifts()
              .then(setSaved)
              .catch(() => setError('storage'))
          }
          onNew={startNewGift}
        />
      )}
      {loading && (
        <output className="sr-only" aria-live="polite">
          {t[loading]}
        </output>
      )}
      {error && (
        <div className="error feedback" role="alert">
          {t[error]}
          {(error === 'missing' ||
            error === 'authorization' ||
            error === 'limit') && (
            <button onClick={() => setShowConnection(true)}>
              {t.connection}
            </button>
          )}
        </div>
      )}
      {notice && <output className="feedback">{t[notice]}</output>}
      {cloudMessage && (
        <output className="cloud-feedback" aria-live="polite">
          {cloudMessage}
          <button className="text-action" onClick={() => setCloudMessage('')}>
            {kt.close}
          </button>
        </output>
      )}
      {showGiftLink && design && (
        <GiftLinkDialog
          key={sharedId || 'new'}
          open
          onClose={() => setShowGiftLink(false)}
          locale={locale}
          input={input}
          design={design}
          image={image}
          audio={audio}
          format={format}
          daruma={darumaProgress}
          encounterId={encounterId}
          sharedId={sharedId}
          giftIdentity={savedId || undefined}
          giverProfile={
            savedId
              ? saved.find((item) => item.id === savedId)?.giverProfile
              : safeSenderProfile(profile)
          }
          giverSocials={
            savedId
              ? saved.find((item) => item.id === savedId)?.giverSocials || []
              : safeSocialLinks(profile.socials)
          }
          onCreated={(linkId, giverSocials, giverProfile) => {
            setSharedId(linkId);
            const current = createdSaver.current.current();
            if (current)
              void createdSaver.current
                .save({
                  ...current,
                  sharedId: linkId,
                  giverSocials,
                  giverProfile,
                })
                .then((item) =>
                  setSaved((list) => [
                    item,
                    ...list.filter((old) => old.id !== item.id),
                  ]),
                )
                .catch(() => setError('storage'));
          }}
        />
      )}

      <Dialog open={showConnection} onOpenChange={setShowConnection}>
        <DialogContent showCloseButton={false} className="ai-dialog">
          <DialogTitle>{t.connection}</DialogTitle>
          <DialogDescription className="sr-only">
            {t.connection}
          </DialogDescription>
          <div className="gift-language">
            <span>{t.language}</span>
            <LanguagePicker
              value={locale}
              onChange={changeLanguage}
              label={t.language}
            />
          </div>
          <button
            className="ghost full"
            aria-pressed={completion.enabled}
            onClick={completion.toggle}
          >
            {completion.enabled ? at.soundOn : at.soundOff}
          </button>
          <button
            className="ghost full"
            onClick={() => {
              setShowConnection(false);
              openProfile();
            }}
          >
            {t.profile}
          </button>
          <button
            className="primary full"
            onClick={() => setShowConnection(false)}
          >
            {t.done}
          </button>
        </DialogContent>
      </Dialog>
    </main>
  );
}
