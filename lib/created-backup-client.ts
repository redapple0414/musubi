import type { SavedGift } from './gifts';
import type { CreatedGiftDeletionTarget } from './created-gift-delete';
import { collectionFetch, collectionKey } from './keepsakes';
import { hasGiftMedia } from './gift-media';

type BackupDescriptor = Omit<
  SavedGift,
  'image' | 'audio' | 'darumaOriginalImage'
> & {
  image: boolean;
  audio: boolean;
  darumaOriginalImage: boolean;
  deleted: boolean;
  revision: number;
  fingerprint: string;
  updated: number;
};
type SyncOptions = { signal?: AbortSignal };

function session(options: SyncOptions) {
  const identity = collectionKey();
  const assertCurrent = () => {
    if (options.signal?.aborted || collectionKey() !== identity)
      throw new DOMException('Collection changed.', 'AbortError');
  };
  return {
    assertCurrent,
    async request(path: string, init: RequestInit = {}) {
      assertCurrent();
      let response: Response;
      try {
        response = await collectionFetch(path, {
          ...init,
          signal: options.signal,
        });
      } catch (error) {
        assertCurrent();
        throw error;
      }
      assertCurrent();
      if (!response.ok) {
        if (response.status === 409) {
          const failure = (await response.json().catch(() => ({}))) as {
            code?: unknown;
          };
          assertCurrent();
          if (failure?.code === 'backupConflict')
            throw new Error('backupConflict');
        }
        throw new Error(response.status === 410 ? 'removedGift' : 'cloudError');
      }
      return response;
    },
  };
}

function giftForm(gift: SavedGift) {
  if (
    !hasGiftMedia({
      ...gift.input,
      design: gift.design,
      image: !!gift.image,
      audio: !!gift.audio,
    })
  )
    throw new Error('incompleteGift');
  const { image, audio, darumaOriginalImage, ...metadata } = gift;
  const form = new FormData();
  form.set('gift', JSON.stringify(metadata));
  if (image)
    form.set(
      'image',
      image,
      image.type === 'image/jpeg' ? 'gift.jpg' : 'gift.png',
    );
  if (audio)
    form.set(
      'audio',
      audio,
      audio.type === 'audio/wav' ? 'gift.wav' : 'gift.mp3',
    );
  if (darumaOriginalImage)
    form.set(
      'darumaOriginalImage',
      darumaOriginalImage,
      darumaOriginalImage.type === 'image/jpeg'
        ? 'original.jpg'
        : 'original.png',
    );
  return form;
}

/** Explicit saves may replace an older private backup; startup sync never does. */
export async function backupCreatedGift(
  gift: SavedGift,
  options: SyncOptions = {},
): Promise<void> {
  const current = session(options);
  try {
    await current.request('/api/created-backups', {
      method: 'POST',
      body: giftForm(gift),
    });
  } catch (error) {
    // A stale offline outbox must not block every other gift after its deletion.
    if (!(error instanceof Error) || error.message !== 'removedGift')
      throw error;
  }
  current.assertCurrent();
}

/**
 * Call only after account connection. No IndexedDB writes happen here, allowing
 * the caller to commit the complete result into its captured account scope.
 */
export async function syncCreatedGifts(
  gifts: SavedGift[],
  options: SyncOptions = {},
): Promise<SavedGift[]> {
  const current = session(options);
  const list = async () => {
    const response = await current.request('/api/created-backups');
    const value = (await response.json()) as { gifts?: BackupDescriptor[] };
    current.assertCurrent();
    if (!Array.isArray(value.gifts) || value.gifts.length > 2000)
      throw new Error('cloudError');
    return value.gifts;
  };
  let remote = await list();
  const known = new Set(remote.map((gift) => gift.id));
  let uploaded = false;
  for (const gift of gifts) {
    current.assertCurrent();
    if (known.has(gift.id)) continue;
    // A deletion in another browser can race the initial list. Its tombstone wins.
    try {
      await current.request('/api/created-backups', {
        method: 'POST',
        body: giftForm(gift),
      });
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !['removedGift', 'backupConflict'].includes(error.message)
      )
        throw error;
    }
    known.add(gift.id);
    uploaded = true;
  }
  if (uploaded) remote = await list();
  const restored: SavedGift[] = [];
  const localById = new Map(gifts.map((gift) => [gift.id, gift]));
  for (const gift of remote) {
    current.assertCurrent();
    if (gift.deleted) continue;
    const {
      image,
      audio,
      darumaOriginalImage,
      deleted: _deleted,
      revision,
      fingerprint,
      updated: _updated,
      ...metadata
    } = gift;
    const local = localById.get(gift.id);
    const unchanged =
      local?.backupRevision === revision &&
      local.backupFingerprint === fingerprint;
    const download = async (kind: string) => {
      const response = await current.request(
        '/api/created-backups/' +
          encodeURIComponent(gift.id) +
          '?media=' +
          kind,
      );
      const blob = await response.blob();
      current.assertCurrent();
      return blob;
    };
    const saved: SavedGift = {
      ...metadata,
      backupRevision: revision,
      backupFingerprint: fingerprint,
      ...(image
        ? {
            image:
              unchanged && local?.image ? local.image : await download('image'),
          }
        : {}),
      ...(audio
        ? {
            audio:
              unchanged && local?.audio ? local.audio : await download('audio'),
          }
        : {}),
      ...(darumaOriginalImage
        ? {
            darumaOriginalImage:
              unchanged && local?.darumaOriginalImage
                ? local.darumaOriginalImage
                : await download('darumaOriginalImage'),
          }
        : {}),
    };
    if (
      !hasGiftMedia({
        ...saved.input,
        design: saved.design,
        image: !!saved.image,
        audio: !!saved.audio,
      })
    )
      throw new Error('cloudError');
    restored.push(saved);
  }
  current.assertCurrent();
  return restored.sort((a, b) => b.created - a.created);
}

/** A private tombstone stops an offline browser from bringing a removed gift back. */
export async function removeCreatedGiftBackup(
  target: CreatedGiftDeletionTarget,
  options: SyncOptions = {},
): Promise<void> {
  const current = session(options);
  await current.request('/api/created-backups', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(target),
  });
  current.assertCurrent();
}
