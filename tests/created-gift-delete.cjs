/* oxlint-disable typescript/no-require-imports -- Isolated created-gift deletion contracts, with in-memory IndexedDB and no user data or network. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function compile(file, imports = {}) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error('Unexpected import: ' + name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return unit.exports;
}
let records,
  metadataRecords,
  requests,
  statuses,
  abortNextWrite,
  closed,
  opened;
global.indexedDB = {
  open(name) {
    opened.push(name);
    const request = {};
    queueMicrotask(() => {
      request.result = {
        close() {
          closed++;
        },
        transaction(storeName, mode) {
          assert.ok(
            storeName === 'gifts' ||
              (Array.isArray(storeName) && storeName.includes('gifts')),
          );
          const data = new Map(records);
          const metadata = new Map(metadataRecords);
          const tx = { error: null };
          let aborted = false;
          tx.objectStore = (name = 'gifts') => ({
            put(value, key) {
              assert.equal(name, 'metadata');
              metadata.set(key, value);
            },
            delete(id) {
              if (name !== 'gifts') return;
              data.delete(id);
              if (abortNextWrite) {
                abortNextWrite = false;
                aborted = true;
                tx.error = new Error('storage failed');
              }
            },
            getAll() {
              const read = {};
              queueMicrotask(() => {
                read.result = [...data.values()];
                read.onsuccess();
                queueMicrotask(() => {
                  if (aborted) tx.onabort();
                  else {
                    if (mode === 'readwrite') {
                      records = data;
                      metadataRecords = metadata;
                    }
                    tx.oncomplete?.();
                  }
                });
              });
              return read;
            },
          });
          return tx;
        },
      };
      request.onsuccess();
    });
    return request;
  },
};
const storage = compile('lib/storage.ts', {
  './keepsakes': {
    collectionKey: () => 'a'.repeat(64),
    browserCollectionKey: () => 'a'.repeat(64),
    isAccountCollection: () => false,
  },
});
const deletion = compile('lib/created-gift-delete.ts', {
  './storage': storage,
  './keepsakes': {
    collectionFetch: async (url, options) => {
      requests.push({ url, options });
      return new Response(null, { status: statuses.shift() || 200 });
    },
  },
});
const { mergeCreatedGifts } = compile('lib/created-gifts.ts');
const { deleteCreatedGift, isCreatedGiftDeleted } = deletion;
function local(id, sharedId) {
  return {
    id,
    sharedId,
    created: 123,
    input: { name: 'Alex' },
    design: { title: 'Alex' },
  };
}
beforeEach(() => {
  records = new Map();
  metadataRecords = new Map();
  requests = [];
  statuses = [];
  opened = [];
  closed = 0;
  abortNextWrite = false;
});
void test('a legacy local-only created gift deletes without cloud access and survives reload as absent', async () => {
  const gift = local('legacy-local'),
    other = local('other');
  records.set(gift.id, gift);
  records.set(other.id, other);
  const target = await deleteCreatedGift({
    id: gift.id,
    created: 123,
    local: gift,
  });
  assert.equal(requests.length, 0);
  assert.deepEqual(
    (await storage.readGifts()).map((item) => item.id),
    ['other'],
  );
  assert.ok(
    isCreatedGiftDeleted({ id: gift.id, created: 123, local: gift }, [target]),
  );
  assert.ok(opened.every((name) => name === 'musubi-gifts-' + 'a'.repeat(64)));
  assert.equal(closed, 2);
  assert.equal(metadataRecords.get('deleted-gift-' + gift.id), true);
});
void test('shared deletion removes every linked local duplicate, preserves unrelated gifts, and filters stale cloud/parent props', async () => {
  const gift = local('first', 'shared-source'),
    duplicate = local('older-copy', 'shared-source'),
    other = local('other', 'other-source');
  for (const value of [gift, duplicate, other]) records.set(value.id, value);
  const cloud = { id: 'shared-source', created: 123 };
  const entry = { id: gift.id, created: 123, local: gift, cloud };
  const target = await deleteCreatedGift(entry);
  assert.deepEqual(requests, [
    { url: '/api/gifts/shared-source', options: { method: 'DELETE' } },
  ]);
  assert.deepEqual(
    (await storage.readGifts()).map((item) => item.id),
    ['other'],
  );
  assert.deepEqual(
    mergeCreatedGifts([gift, duplicate, other], [cloud])
      .filter((item) => !isCreatedGiftDeleted(item, [target]))
      .map((item) => item.id),
    ['other'],
  );
});
void test('cloud-only deletion removes linked device records even if they were not loaded into the gallery', async () => {
  records.set('unloaded', local('unloaded', 'cloud-source'));
  records.set('other', local('other', 'other-source'));
  await deleteCreatedGift({
    id: 'cloud-source',
    created: 123,
    cloud: { id: 'cloud-source', created: 123 },
  });
  assert.equal(requests.length, 1);
  assert.deepEqual(
    (await storage.readGifts()).map((item) => item.id),
    ['other'],
  );
});
void test('authentication, ownership and server errors leave local created records available for a retry', async () => {
  const gift = local('first', 'shared-source');
  records.set(gift.id, gift);
  for (const status of [401, 403, 500]) {
    statuses.push(status);
    await assert.rejects(
      deleteCreatedGift({ id: gift.id, created: 123, local: gift }),
      /deleteGift/,
    );
    assert.ok(records.has(gift.id));
  }
  assert.equal(opened.length, 0);
});
void test('local transaction failure is atomic; retry after successful source deletion accepts404 and finishes cleanup', async () => {
  const gift = local('first', 'shared-source'),
    duplicate = local('duplicate', 'shared-source');
  records.set(gift.id, gift);
  records.set(duplicate.id, duplicate);
  abortNextWrite = true;
  await assert.rejects(
    deleteCreatedGift({ id: gift.id, created: 123, local: gift }),
    /storage failed/,
  );
  assert.equal(records.size, 2);
  assert.equal(
    metadataRecords.size,
    0,
    'failed removal must not commit its tombstones separately',
  );
  assert.equal(closed, 1);
  statuses.push(404);
  await deleteCreatedGift({ id: gift.id, created: 123, local: gift });
  assert.equal(records.size, 0);
  assert.equal(requests.length, 2);
  assert.equal(closed, 2);
});
void test('missing deletion targets are rejected before storage or network access', async () => {
  await assert.rejects(
    deleteCreatedGift({ id: 'unknown', created: 123 }),
    /invalidGift/,
  );
  await assert.rejects(storage.removeCreatedGiftRecords({}), /invalidGift/);
  assert.equal(requests.length, 0);
  assert.equal(opened.length, 0);
});
void test('five-language removal confirmation explains the disabled link and preserved recipient copies', () => {
  const { createdGiftCopy } = compile('lib/created-gift-copy.ts');
  const copyEvidence = {
    en: /recipients will remain/,
    ja: /相手が保存した贈り物は残ります/,
    es: /se conservarán/,
    pt: /serão mantidas/,
    hi: /प्रतियाँ बनी रहेंगी/,
  };
  const linkEvidence = {
    en: /shared link will stop working/,
    ja: /共有リンクも使えなくなります/,
    es: /enlace compartido dejará de funcionar/,
    pt: /link compartilhado deixará de funcionar/,
    hi: /साझा लिंक काम करना बंद कर देगा/,
  };
  for (const [locale, evidence] of Object.entries(copyEvidence)) {
    const copy = createdGiftCopy[locale];
    assert.match(copy.confirmDelete, evidence);
    assert.match(copy.confirmDelete, linkEvidence[locale]);
    for (const key of [
      'menu',
      'delete',
      'confirmRemoval',
      'cancel',
      'deleting',
      'deleteError',
    ])
      assert.ok(copy[key].trim());
  }
});
