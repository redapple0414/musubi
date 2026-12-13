import {
  collectionFetch,
  collectionKey,
  checked,
  idPattern,
} from './keepsakes';

/** Remove only this browser's private received copy, never the shared source. */
export async function removeReceivedGift(id: string): Promise<void> {
  if (!idPattern.test(id)) throw new Error('invalidGift');
  const owner = collectionKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await collectionFetch('/api/received/' + id, {
      method: 'DELETE',
      signal: controller.signal,
    });
    if (collectionKey() !== owner) throw new Error('collectionChanged');
    // A retry after an interrupted response may find the copy already removed.
    if (response.status !== 404) await checked(response);
  } finally {
    clearTimeout(timer);
  }
}
