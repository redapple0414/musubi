import type { SavedGift } from './gifts';
import { hasGiftMedia } from './gift-media';

export type CompletedGiftSnapshot = Omit<SavedGift, 'id' | 'created'>;

/** One logical gift reserves its id before any asynchronous storage write. */
export function createCreatedGiftSaver(
  write: (gift: SavedGift) => Promise<void>,
  makeId = () => crypto.randomUUID(),
  now = () => Date.now(),
) {
  let current: SavedGift | undefined;
  let tail: Promise<unknown> = Promise.resolve();
  let attempt:
    | {
        item: SavedGift;
        result: Promise<SavedGift>;
        status: 'pending' | 'saved' | 'failed';
      }
    | undefined;

  function save(snapshot: CompletedGiftSnapshot): Promise<SavedGift> {
    if (
      !hasGiftMedia({
        ...snapshot.input,
        design: snapshot.design,
        image: !!snapshot.image,
        audio: !!snapshot.audio,
      })
    )
      return Promise.reject(new Error('incompleteGift'));
    const item: SavedGift = {
      ...snapshot,
      id: current?.id || makeId(),
      created: current?.created ?? now(),
    };
    current = item;
    const result = tail
      .catch(() => {})
      .then(async () => {
        await write(item);
        return item;
      });
    const operation = {
      item,
      result,
      status: 'pending' as 'pending' | 'saved' | 'failed',
    };
    attempt = operation;
    tail = result.then(
      () => {
        operation.status = 'saved';
      },
      () => {
        operation.status = 'failed';
      },
    );
    return result;
  }

  return {
    current: () => current,
    reset() {
      current = undefined;
      attempt = undefined;
    },
    save,
    ensureSaved(): Promise<SavedGift | undefined> {
      if (!current) return Promise.resolve(undefined);
      if (attempt?.item === current && attempt.status !== 'failed')
        return attempt.result;
      return save(current);
    },
  };
}
