import { isSpokenLanguage } from './spoken-language';
import { isCountry, type Input } from './gifts';
import { resolveGiftType, isGiftType } from './gift-types';
import { isLocale } from './i18n';
import { cleanScottishConnection } from './scotland';

const DRAFT_KEY = 'musubi-creation-draft-v1';
const SESSION_KEY = 'musubi-creation-session-v1';
export const CREATION_DRAFT_TTL = 24 * 60 * 60 * 1000;

export type DraftStage = 'country' | 'culture' | 'make';
type DraftInput = Pick<
  Input,
  | 'country'
  | 'giftType'
  | 'name'
  | 'likes'
  | 'wish'
  | 'pronunciation'
  | 'spokenLanguage'
  | 'meetingPlace'
  | 'recipientCountry'
  | 'language'
  | 'colorA'
  | 'colorB'
  | 'colorC'
  | 'scottishConnection'
  | 'musicKind'
  | 'birthday'
  | 'timeOfDay'
  | 'dance'
>;
export type CreationDraft = {
  version: 1;
  updatedAt: number;
  stage: DraftStage;
  input: DraftInput;
  usePhoto: boolean;
  encounterId?: string;
  photoKey?: string;
};
type PhotoRecord = {
  id: string;
  photoKey: string;
  photo: Blob;
  updatedAt: number;
};
type PhotoStore = {
  read: (id: string) => Promise<PhotoRecord | undefined>;
  write: (record: PhotoRecord) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseCreationDraft(
  value: unknown,
  now = Date.now(),
): CreationDraft | null {
  if (
    !record(value) ||
    value.version !== 1 ||
    typeof value.updatedAt !== 'number' ||
    !Number.isFinite(value.updatedAt) ||
    value.updatedAt > now ||
    now - value.updatedAt >= CREATION_DRAFT_TTL ||
    !['country', 'culture', 'make'].includes(String(value.stage)) ||
    !record(value.input)
  )
    return null;
  const input = value.input;
  const country = input.country;
  const language = input.language;
  if (
    input.spokenLanguage !== undefined &&
    !isSpokenLanguage(input.spokenLanguage)
  )
    return null;
  if (!isCountry(country) || !isLocale(language)) return null;
  let giftType: Input['giftType'];
  try {
    giftType = resolveGiftType(country, input.giftType);
  } catch {
    return null;
  }
  // Retired creation choices migrate only unfinished input, never saved artwork.
  const migratedLoteria = country === 'mexico' && giftType === 'loteria';
  if (migratedLoteria) giftType = 'calavera';
  let scottishConnection: Input['scottishConnection'];
  if (input.scottishConnection !== undefined) {
    try {
      scottishConnection = cleanScottishConnection(input.scottishConnection);
    } catch {
      return null;
    }
  }
  const color = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
      ? value
      : fallback;
  const limits = {
    name: 60,
    likes: 150,
    wish: 150,
    pronunciation: 80,
    meetingPlace: 150,
    recipientCountry: 100,
  } as const;
  for (const [key, max] of Object.entries(limits)) {
    if (typeof input[key] !== 'string' || input[key].length > max) return null;
  }
  return {
    version: 1,
    updatedAt: value.updatedAt,
    stage: migratedLoteria ? 'culture' : (value.stage as DraftStage),
    input: {
      country,
      giftType,
      language,
      colorA: color(input.colorA, '#276269'),
      colorB: color(input.colorB, '#bf8837'),
      ...(typeof input.colorC === 'string' &&
      /^#[0-9a-f]{6}$/i.test(input.colorC)
        ? { colorC: input.colorC }
        : {}),
      ...(scottishConnection ? { scottishConnection } : {}),
      ...(['steelpan', 'soca', 'calypso', 'rhythm'].includes(
        String(input.musicKind),
      )
        ? { musicKind: input.musicKind as Input['musicKind'] }
        : {}),
      ...(typeof input.birthday === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(input.birthday)
        ? { birthday: input.birthday }
        : {}),
      ...(['morning', 'night'].includes(String(input.timeOfDay))
        ? { timeOfDay: input.timeOfDay as Input['timeOfDay'] }
        : {}),
      ...(['sway', 'jump'].includes(String(input.dance))
        ? { dance: input.dance as Input['dance'] }
        : {}),
      name: input.name as string,
      likes: input.likes as string,
      wish: input.wish as string,
      pronunciation: input.pronunciation as string,
      ...(isSpokenLanguage(input.spokenLanguage)
        ? { spokenLanguage: input.spokenLanguage }
        : {}),
      meetingPlace: input.meetingPlace as string,
      recipientCountry: input.recipientCountry as string,
    },
    usePhoto: value.usePhoto !== false,
    ...(typeof value.encounterId === 'string' &&
    /^[a-f0-9]{32}$/.test(value.encounterId)
      ? { encounterId: value.encounterId }
      : {}),
    ...(typeof value.photoKey === 'string' &&
    /^[a-zA-Z0-9-]{1,80}$/.test(value.photoKey)
      ? { photoKey: value.photoKey }
      : {}),
  };
}

export function shouldRestoreCreationDraft(
  draft: CreationDraft | null,
  route: {
    country?: string | null;
    gift?: string | null;
    encounter?: boolean;
    saved?: boolean;
  },
) {
  const requestedGift = route.gift === 'loteria' ? 'calavera' : route.gift;
  return (
    !!draft &&
    !route.saved &&
    !route.encounter &&
    (!isCountry(route.country) || route.country === draft.input.country) &&
    (!isGiftType(requestedGift) || requestedGift === draft.input.giftType)
  );
}

// Photos stay in a separate database; completed gifts and their schema are untouched.
const browserPhotos: PhotoStore = {
  async read(id) {
    return photoTransaction('readonly', (store) => store.get(id));
  },
  async write(item) {
    await photoTransaction('readwrite', (store) => {
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const current = cursor.result;
        if (!current) return;
        if (Date.now() - current.value.updatedAt >= CREATION_DRAFT_TTL)
          current.delete();
        current.continue();
      };
      return store.put(item);
    });
  },
  async remove(id) {
    await photoTransaction('readwrite', (store) => store.delete(id));
  },
};

async function photoTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new Error('Draft storage unavailable'));
    }, 2000);
    const request = indexedDB.open('musubi-creation-drafts', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('photos', { keyPath: 'id' });
    request.onsuccess = () => {
      clearTimeout(timer);
      if (expired) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
    request.onblocked = () => {
      clearTimeout(timer);
      expired = true;
      reject(new Error('Draft storage unavailable'));
    };
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('photos', mode);
      const request = operation(tx.objectStore('photos'));
      const timer = setTimeout(() => {
        tx.abort();
        reject(new Error('Draft storage unavailable'));
      }, 2000);
      tx.oncomplete = () => {
        clearTimeout(timer);
        resolve(request.result);
      };
      tx.onerror = () => {
        clearTimeout(timer);
        reject(tx.error);
      };
      tx.onabort = () => {
        clearTimeout(timer);
        reject(tx.error);
      };
    });
  } finally {
    db.close();
  }
}

export function createCreationDraftStore(
  storage: DraftStorage | undefined = typeof window === 'undefined'
    ? undefined
    : (() => {
        try {
          return window.sessionStorage;
        } catch {
          return undefined;
        }
      })(),
  photos: PhotoStore = browserPhotos,
  now = () => Date.now(),
  makeId = () => crypto.randomUUID(),
  identity?: { scope: string; adoptLegacy?: boolean },
) {
  const draftKey = identity ? DRAFT_KEY + '-' + identity.scope : DRAFT_KEY;
  const sessionKey = identity
    ? SESSION_KEY + '-' + identity.scope
    : SESSION_KEY;
  if (identity?.adoptLegacy) {
    try {
      if (!storage?.getItem(draftKey)) {
        const old = storage?.getItem(DRAFT_KEY);
        const oldSession = storage?.getItem(SESSION_KEY);
        if (old) storage?.setItem(draftKey, old);
        if (oldSession) storage?.setItem(sessionKey, oldSession);
        storage?.removeItem(DRAFT_KEY);
        storage?.removeItem(SESSION_KEY);
      }
    } catch {
      /* Draft storage is optional. */
    }
  }
  let session = '';
  let lastPhoto: Blob | null = null;
  let lastPhotoKey: string | undefined;
  let revision = 0;
  let tail = Promise.resolve();
  const enqueue = (operation: () => Promise<unknown>) => {
    tail = tail.then(operation).then(
      () => {},
      () => {},
    );
  };
  try {
    const previous = storage?.getItem(sessionKey);
    session =
      previous && /^[a-zA-Z0-9-]{1,80}$/.test(previous) ? previous : makeId();
    storage?.setItem(sessionKey, session);
  } catch {
    storage = undefined;
  }

  function clear() {
    revision++;
    try {
      storage?.removeItem(draftKey);
    } catch {
      /* Drafts are best-effort. */
    }
    lastPhoto = null;
    lastPhotoKey = undefined;
    if (storage) enqueue(() => photos.remove(session));
  }

  return {
    read(): CreationDraft | null {
      try {
        const raw = storage?.getItem(draftKey);
        if (!raw) return null;
        const draft =
          raw.length <= 10_000
            ? parseCreationDraft(JSON.parse(raw), now())
            : null;
        if (!draft) clear();
        return draft;
      } catch {
        clear();
        return null;
      }
    },
    async readPhoto(draft: CreationDraft): Promise<Blob | null> {
      if (!storage || !draft.photoKey) return null;
      const currentRevision = revision;
      try {
        const item = await photos.read(session);
        if (
          revision !== currentRevision ||
          !item ||
          item.photoKey !== draft.photoKey ||
          now() - item.updatedAt >= CREATION_DRAFT_TTL ||
          !(item.photo instanceof Blob) ||
          item.photo.size > 1_000_000 ||
          !['image/jpeg', 'image/png', 'image/webp'].includes(item.photo.type)
        )
          return null;
        lastPhoto = item.photo;
        lastPhotoKey = item.photoKey;
        return item.photo;
      } catch {
        return null;
      }
    },
    save(
      input: Input,
      stage: DraftStage,
      photo: Blob | null,
      usePhoto: boolean,
      encounterId?: string | null,
    ) {
      if (!storage) return;
      if (
        !photo &&
        ![
          input.name,
          input.likes,
          input.wish,
          input.pronunciation,
          input.spokenLanguage,
          input.meetingPlace,
          input.recipientCountry,
          input.scottishConnection?.surname,
          input.scottishConnection?.clan,
          input.scottishConnection?.region,
          input.birthday,
        ].some((value) => value?.trim())
      ) {
        clear();
        return;
      }
      const changedPhoto = photo !== lastPhoto;
      const photoKey = photo
        ? changedPhoto
          ? makeId()
          : lastPhotoKey
        : undefined;
      const draft = parseCreationDraft(
        {
          version: 1,
          updatedAt: now(),
          stage,
          usePhoto,
          encounterId,
          photoKey,
          input: {
            country: input.country,
            giftType: input.giftType,
            language: input.language,
            colorA: input.colorA,
            colorB: input.colorB,
            colorC: input.colorC,
            scottishConnection: input.scottishConnection,
            musicKind: input.musicKind,
            birthday: input.birthday,
            timeOfDay: input.timeOfDay,
            dance: input.dance,
            name: input.name,
            likes: input.likes,
            wish: input.wish,
            pronunciation: input.pronunciation,
            spokenLanguage: input.spokenLanguage,
            meetingPlace: input.meetingPlace || '',
            recipientCountry: input.recipientCountry || '',
          },
        },
        now(),
      );
      if (!draft) return;
      try {
        storage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        return;
      }
      lastPhoto = photo;
      lastPhotoKey = photoKey;
      if (changedPhoto) {
        if (photo && photoKey)
          enqueue(() =>
            photos.write({ id: session, photoKey, photo, updatedAt: now() }),
          );
        else enqueue(() => photos.remove(session));
      }
    },
    clear,
    settled: () => tail,
  };
}
