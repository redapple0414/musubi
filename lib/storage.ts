import type { CreatedGiftDeletionTarget } from './created-gift-delete';
import type { SavedGift } from './gifts';
import {
  browserCollectionKey,
  collectionKey,
  isAccountCollection,
} from './keepsakes';
export const PRIVATE_SYNC_UPDATED = 'musubi-private-sync-updated';
function checkGiftRemoval(
  tx: IDBTransaction,
  gift: Pick<SavedGift, 'id' | 'sharedId'>,
  done: (removed: boolean) => void,
) {
  const metadata = tx.objectStore('metadata');
  const request = metadata.get('deleted-gift-' + gift.id);
  request.onsuccess = () => {
    if (request.result || !gift.sharedId) {
      done(!!request.result);
      return;
    }
    const shared = metadata.get('deleted-share-' + gift.sharedId);
    shared.onsuccess = () => done(!!shared.result);
  };
}
function database(scope = collectionKey()): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('musubi-gifts-' + scope, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('gifts', { keyPath: 'id' });
      r.result.createObjectStore('sync', { keyPath: 'id' });
      r.result.createObjectStore('metadata');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function saveGift(
  gift: SavedGift,
  options: { restored?: boolean } = {},
) {
  const identity = collectionKey();
  const sync = isAccountCollection() && !options.restored;
  const db = await database(identity);
  try {
    if (identity !== collectionKey()) throw new Error('Collection changed');
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['gifts', 'sync', 'metadata'], 'readwrite');
      let removed = false;
      checkGiftRemoval(tx, gift, (deleted) => {
        removed = deleted;
        if (removed) return;
        tx.objectStore('gifts').put(gift);
        if (sync)
          tx.objectStore('sync').put({
            id: gift.id,
            revision: crypto.randomUUID(),
          });
      });
      tx.oncomplete = () =>
        removed ? reject(new Error('removedGift')) : resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  if (sync)
    void synchronizePrivateGifts().catch(() => {
      window.dispatchEvent(
        new CustomEvent(PRIVATE_SYNC_UPDATED, { detail: 'error' }),
      );
    });
}
async function readStoredGifts(scope: string): Promise<SavedGift[]> {
  const db = await database(scope);
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction('gifts').objectStore('gifts').getAll();
      req.onsuccess = () =>
        resolve(
          (req.result as SavedGift[]).sort((a, b) => b.created - a.created),
        );
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
export async function readGifts(): Promise<SavedGift[]> {
  const identity = collectionKey();
  const gifts = await readStoredGifts(identity);
  if (identity !== collectionKey()) throw new Error('Collection changed');
  return gifts;
}

/** Adopt old browser-only records once, without making another account's data visible. */
export async function prepareBrowserGifts() {
  const scope = browserCollectionKey();
  const legacy = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('musubi-gifts', 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('gifts'))
        request.result.createObjectStore('gifts', { keyPath: 'id' });
      if (!request.result.objectStoreNames.contains('metadata'))
        request.result.createObjectStore('metadata');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  let records: SavedGift[] = [];
  try {
    records = await new Promise<SavedGift[]>((resolve, reject) => {
      const tx = legacy.transaction(['gifts', 'metadata'], 'readwrite');
      const metadata = tx.objectStore('metadata');
      const owner = metadata.get('owner');
      owner.onsuccess = () => {
        if (owner.result && owner.result !== scope) return;
        metadata.put(scope, 'owner');
        const all = tx.objectStore('gifts').getAll();
        all.onsuccess = () => {
          records = all.result as SavedGift[];
        };
      };
      tx.oncomplete = () => resolve(records);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    legacy.close();
  }
  const db = await database(scope);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['gifts', 'metadata'], 'readwrite');
      const metadata = tx.objectStore('metadata');
      const done = metadata.get('legacy-imported');
      done.onsuccess = () => {
        if (done.result) return;
        const store = tx.objectStore('gifts');
        for (const record of records) {
          const existing = store.get(record.id);
          existing.onsuccess = () => {
            if (!existing.result)
              checkGiftRemoval(tx, record, (removed) => {
                if (!removed) store.put(record);
              });
          };
        }
        metadata.put(true, 'legacy-imported');
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function importBrowserGifts() {
  const identity = collectionKey(),
    browser = browserCollectionKey();
  if (!isAccountCollection()) throw new Error('Account connection required');
  await prepareBrowserGifts();
  if (identity !== collectionKey() || browser !== browserCollectionKey())
    throw new Error('Collection changed');
  const imported = await readStoredGifts(browser);
  if (identity !== collectionKey()) throw new Error('Collection changed');
  const db = await database(identity);
  try {
    const done = await new Promise<unknown>((resolve, reject) => {
      const request = db
        .transaction('metadata')
        .objectStore('metadata')
        .get('browser-imported-' + browser);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (done) return;
  } finally {
    db.close();
  }
  const existing = new Set((await readGifts()).map((gift) => gift.id));
  for (const gift of imported) {
    if (identity !== collectionKey()) throw new Error('Collection changed');
    if (!existing.has(gift.id))
      try {
        await saveGift(gift, { restored: true });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'removedGift')
          throw error;
      }
  }
  if (identity !== collectionKey()) throw new Error('Collection changed');
  const current = await database(identity);
  try {
    if (identity !== collectionKey()) throw new Error('Collection changed');
    await new Promise<void>((resolve, reject) => {
      const tx = current.transaction('metadata', 'readwrite');
      tx.objectStore('metadata').put(true, 'browser-imported-' + browser);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    current.close();
  }
}

let syncTail: Promise<void> = Promise.resolve();
export function synchronizePrivateGifts(): Promise<void> {
  const identity = collectionKey();
  if (!isAccountCollection()) return Promise.resolve();
  const operation = syncTail
    .catch(() => {})
    .then(async () => {
      if (identity !== collectionKey()) throw new Error('Collection changed');
      window.dispatchEvent(
        new CustomEvent(PRIVATE_SYNC_UPDATED, { detail: 'syncing' }),
      );
      const api = await import('./created-backup-client');
      if (identity !== collectionKey()) throw new Error('Collection changed');
      const db = await database(identity);
      let pending: { id: string; revision: string }[];
      try {
        pending = await new Promise((resolve, reject) => {
          const req = db.transaction('sync').objectStore('sync').getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      } finally {
        db.close();
      }
      const local = await readGifts();
      for (const item of pending) {
        if (identity !== collectionKey()) throw new Error('Collection changed');
        const gift = local.find((gift) => gift.id === item.id);
        if (gift) await api.backupCreatedGift(gift);
        if (identity !== collectionKey()) throw new Error('Collection changed');
        const current = await database(identity);
        try {
          if (identity !== collectionKey())
            throw new Error('Collection changed');
          await new Promise<void>((resolve, reject) => {
            const tx = current.transaction('sync', 'readwrite');
            const store = tx.objectStore('sync');
            const request = store.get(item.id);
            request.onsuccess = () => {
              if (request.result?.revision === item.revision)
                store.delete(item.id);
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          });
        } finally {
          current.close();
        }
      }
      if (identity !== collectionKey()) throw new Error('Collection changed');
      const restored = await api.syncCreatedGifts(local);
      if (identity !== collectionKey()) throw new Error('Collection changed');
      const current = await database(identity);
      try {
        if (identity !== collectionKey()) throw new Error('Collection changed');
        await new Promise<void>((resolve, reject) => {
          const tx = current.transaction(
            ['gifts', 'sync', 'metadata'],
            'readwrite',
          );
          const gifts = tx.objectStore('gifts'),
            dirty = tx.objectStore('sync'),
            metadata = tx.objectStore('metadata');
          const ids = new Set(restored.map((gift) => gift.id));
          for (const gift of restored) {
            const pending = dirty.get(gift.id);
            pending.onsuccess = () => {
              if (!pending.result)
                checkGiftRemoval(tx, gift, (removed) => {
                  if (!removed) gifts.put(gift);
                });
            };
          }
          for (const gift of local)
            if (!ids.has(gift.id)) {
              const pending = dirty.get(gift.id);
              pending.onsuccess = () => {
                if (!pending.result) {
                  gifts.delete(gift.id);
                  metadata.put(true, 'deleted-gift-' + gift.id);
                }
              };
            }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        current.close();
      }
      window.dispatchEvent(
        new CustomEvent(PRIVATE_SYNC_UPDATED, { detail: 'synced' }),
      );
    });
  syncTail = operation;
  return operation;
}
export async function removeGift(id: string) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('gifts', 'readwrite');
      tx.objectStore('gifts').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Remove every duplicate of this created gift in one local transaction. */
export async function removeCreatedGiftRecords(
  target: CreatedGiftDeletionTarget,
) {
  if (!target.localId && !target.sharedId) throw new Error('invalidGift');
  const identity = collectionKey(),
    connected = isAccountCollection();
  const operation = syncTail
    .catch(() => {})
    .then(async () => {
      if (identity !== collectionKey()) throw new Error('Collection changed');
      if (connected) {
        const { removeCreatedGiftBackup } =
          await import('./created-backup-client');
        if (identity !== collectionKey()) throw new Error('Collection changed');
        await removeCreatedGiftBackup(target);
      }
      if (identity !== collectionKey()) throw new Error('Collection changed');
      const db = await database(identity);
      try {
        if (identity !== collectionKey()) throw new Error('Collection changed');
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['gifts', 'sync', 'metadata'], 'readwrite');
          const store = tx.objectStore('gifts');
          const metadata = tx.objectStore('metadata');
          if (target.localId)
            metadata.put(true, 'deleted-gift-' + target.localId);
          if (target.sharedId)
            metadata.put(true, 'deleted-share-' + target.sharedId);
          const request = store.getAll();
          request.onsuccess = () => {
            for (const gift of request.result as SavedGift[])
              if (
                (target.localId && gift.id === target.localId) ||
                (target.sharedId && gift.sharedId === target.sharedId)
              ) {
                store.delete(gift.id);
                tx.objectStore('sync').delete(gift.id);
                metadata.put(true, 'deleted-gift-' + gift.id);
              }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    });
  syncTail = operation;
  return operation;
}
