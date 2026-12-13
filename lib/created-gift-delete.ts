import type { CreatedGiftEntry } from './created-gifts';
import { collectionFetch } from './keepsakes';
import { removeCreatedGiftRecords } from './storage';

export type CreatedGiftDeletionTarget = {
  localId?: string;
  sharedId?: string;
};

/** Source deletion never calls a recipient collection or profile endpoint. */
export async function deleteCreatedGift(
  entry: CreatedGiftEntry,
  dependencies = {
    deleteShared: (id: string) =>
      collectionFetch('/api/gifts/' + encodeURIComponent(id), {
        method: 'DELETE',
      }),
    deleteLocal: removeCreatedGiftRecords,
  },
): Promise<CreatedGiftDeletionTarget> {
  const target = {
    localId: entry.local?.id,
    sharedId: entry.cloud?.id || entry.local?.sharedId,
  };
  if (!target.localId && !target.sharedId) throw new Error('invalidGift');
  if (target.sharedId) {
    const response = await dependencies.deleteShared(target.sharedId);
    // A previous attempt may have deleted the source before local storage failed.
    if (!response.ok && response.status !== 404) throw new Error('deleteGift');
  }
  await dependencies.deleteLocal(target);
  return target;
}

/** Filters stale component props and duplicate records after a successful delete. */
export function isCreatedGiftDeleted(
  entry: CreatedGiftEntry,
  targets: CreatedGiftDeletionTarget[],
) {
  return targets.some(
    (target) =>
      (target.localId && entry.local?.id === target.localId) ||
      (target.sharedId &&
        (entry.local?.sharedId === target.sharedId ||
          entry.cloud?.id === target.sharedId)),
  );
}
