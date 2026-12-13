/* oxlint-disable typescript/no-require-imports -- Real browser collection and storage modules run with an isolated asynchronous IDB adapter, without new dependencies or network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { webcrypto } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const browser = 'a'.repeat(64),
  accountA = '1'.repeat(64),
  accountB = '2'.repeat(64);
const clone = (value) => structuredClone(value);
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
async function settle() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await settle();
  }
  assert.fail('Expected asynchronous operation did not start');
}
function fakeIDB() {
  const databases = new Map();
  let closeHook;
  const openHolds = [];
  function database(name, record) {
    let lastStores;
    return {
      get objectStoreNames() {
        return { contains: (name) => record.stores.has(name) };
      },
      createObjectStore(name, options = {}) {
        record.stores.set(name, {
          values: new Map(),
          keyPath: options.keyPath,
        });
        return {};
      },
      transaction(names) {
        lastStores = names;
        let pending = 0,
          finished = false;
        const tx = { error: null };
        const complete = () =>
          queueMicrotask(() => {
            if (!pending && !finished) {
              finished = true;
              tx.oncomplete?.();
            }
          });
        const request = (operation) => {
          const result = {};
          pending++;
          queueMicrotask(() => {
            try {
              result.result = clone(operation());
              result.onsuccess?.();
            } catch (error) {
              result.error = error;
              tx.error = error;
              result.onerror?.();
              tx.onerror?.();
              finished = true;
            } finally {
              pending--;
              complete();
            }
          });
          return result;
        };
        tx.objectStore = (name) => {
          const store = record.stores.get(name);
          if (!store) throw Error('Missing IDB store ' + name);
          return {
            get: (key) => request(() => store.values.get(key)),
            getAll: () => request(() => [...store.values.values()]),
            put: (value, key) =>
              request(() => {
                const id = key ?? value[store.keyPath];
                store.values.set(id, clone(value));
                return id;
              }),
            delete: (key) => request(() => store.values.delete(key)),
            clear: () => request(() => store.values.clear()),
          };
        };
        complete();
        return tx;
      },
      close() {
        closeHook?.({ name, lastStores });
      },
    };
  }
  return {
    databases,
    setCloseHook(callback) {
      closeHook = callback;
    },
    holdNextOpen(name) {
      const opened = deferred();
      const gate = {
        ...deferred(),
        opened: opened.promise,
        markOpened: opened.resolve,
      };
      openHolds.push({ name, gate });
      return gate;
    },
    open(name, version = 1) {
      const request = {};
      queueMicrotask(async () => {
        const at = openHolds.findIndex((hold) => hold.name === name);
        if (at >= 0) {
          const { gate } = openHolds.splice(at, 1)[0];
          gate.markOpened();
          await gate.promise;
        }
        let record = databases.get(name);
        const upgrade = !record || version > record.version;
        if (!record) {
          record = { version, stores: new Map() };
          databases.set(name, record);
        }
        if (version < record.version) {
          request.error = Error('VersionError');
          request.onerror?.();
          return;
        }
        record.version = version;
        request.result = database(name, record);
        if (upgrade) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}
function harness() {
  const idb = fakeIDB(),
    local = new Map([['musubi-collection-key', browser]]),
    events = [],
    requests = [],
    calls = [],
    remote = new Map();
  let fetchHandler = async () => Response.json({ ok: true }),
    backupHook,
    syncHook,
    removeHook;
  const cache = new Map();
  const environment = {
    Headers,
    Response,
    Request,
    Blob,
    FormData,
    FileReader: class {},
    DOMException,
    CustomEvent,
    crypto: webcrypto,
    structuredClone,
    queueMicrotask,
    localStorage: {
      getItem: (key) => local.get(key) ?? null,
      setItem: (key, value) => local.set(key, value),
      removeItem: (key) => local.delete(key),
    },
    indexedDB: idb,
    window: { dispatchEvent: (event) => events.push(event) },
    fetch: async (url, init) => {
      requests.push({ url, init });
      return fetchHandler(url, init);
    },
  };
  const context = vm.createContext(environment);
  const remoteStore = (scope) => {
    if (!remote.has(scope)) remote.set(scope, new Map());
    return remote.get(scope);
  };
  function load(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const unit = { exports: {} };
    const code = ts.transpileModule(
      fs.readFileSync(path.join(root, relative), 'utf8'),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      },
    ).outputText;
    const localRequire = (name) => {
      if (name === './created-backup-client')
        return {
          async backupCreatedGift(gift) {
            const scope = keys.collectionKey();
            calls.push({ kind: 'backup', scope, gift: clone(gift) });
            await backupHook?.(gift);
            remoteStore(scope).set(gift.id, clone(gift));
          },
          async syncCreatedGifts(gifts) {
            const scope = keys.collectionKey();
            calls.push({ kind: 'sync', scope, gifts: clone(gifts) });
            if (syncHook) return syncHook(gifts, scope);
            for (const gift of gifts)
              if (!remoteStore(scope).has(gift.id))
                remoteStore(scope).set(gift.id, clone(gift));
            return [...remoteStore(scope).values()].map(clone);
          },
          async removeCreatedGiftBackup(target) {
            const scope = keys.collectionKey();
            calls.push({ kind: 'remove', scope, target: clone(target) });
            for (const [id, gift] of remoteStore(scope))
              if (
                id === target.localId ||
                (target.sharedId && gift.sharedId === target.sharedId)
              )
                remoteStore(scope).delete(id);
            await removeHook?.(target);
          },
        };
      if (name.startsWith('.'))
        return load(
          path.posix.normalize(
            path.posix.join(path.posix.dirname(relative), name + '.ts'),
          ),
        );
      return require(name);
    };
    vm.runInContext(
      '(function(require,module,exports){' + code + '\n})',
      context,
    )(localRequire, unit, unit.exports);
    cache.set(relative, unit.exports);
    return unit.exports;
  }
  const keys = load('lib/keepsakes.ts'),
    storage = load('lib/storage.ts'),
    account = load('lib/account-client.ts');
  return {
    keys,
    storage,
    account,
    idb,
    local,
    events,
    requests,
    calls,
    remoteStore,
    anotherStorage() {
      cache.delete('lib/storage.ts');
      return load('lib/storage.ts');
    },
    fetch(callback) {
      fetchHandler = callback;
    },
    backup(callback) {
      backupHook = callback;
    },
    sync(callback) {
      syncHook = callback;
    },
    remove(callback) {
      removeHook = callback;
    },
    stored(scope, store = 'gifts') {
      return (
        idb.databases.get('musubi-gifts-' + scope)?.stores.get(store)?.values ||
        new Map()
      );
    },
  };
}
function gift(id = 'gift-one', title = 'First gift') {
  return {
    id,
    created: 1,
    input: {
      country: 'japan',
      giftType: 'kanji',
      name: 'Alex',
      language: 'en',
    },
    design: { title, reading: 'Akira' },
    image: new Blob([title], { type: 'image/png' }),
  };
}

void test('collection requests use the original bearer plus public account scope and reject late results from another identity', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  const gate = deferred();
  h.fetch(() => gate.promise);
  const response = h.keys.collectionFetch('/api/received');
  assert.equal(
    h.requests[0].init.headers.get('Authorization'),
    'Bearer ' + browser,
  );
  assert.equal(
    h.requests[0].init.headers.get('X-Musubi-Account-Scope'),
    accountA,
  );
  assert.equal(h.requests[0].init.credentials, 'same-origin');
  h.keys.configureCollectionScope(accountB, true);
  gate.resolve(Response.json({ gifts: ['OLD_PRIVATE_GIFT'] }));
  await assert.rejects(response, /Collection changed/);
  const status = {
    signedIn: true,
    connected: true,
    browserLinked: false,
    browserConflict: false,
    requiresSignIn: false,
    scope: accountB,
  };
  h.fetch(async () => Response.json(status));
  await h.account.accountRequest(true);
  const request = h.requests.at(-1);
  assert.equal(request.init.headers.Authorization, 'Bearer ' + browser);
  assert.equal(request.init.headers['X-Musubi-Account-Scope'], undefined);
  assert.deepEqual(JSON.parse(request.init.body), { action: 'connect' });
});
void test('real IDB save/read/delete stay isolated by account and a pending read cannot return another account’s records', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, false);
  await h.storage.saveGift(gift());
  h.keys.configureCollectionScope(accountB, false);
  assert.equal((await h.storage.readGifts()).length, 0);
  await h.storage.saveGift(gift('same-id', 'B gift'));
  h.keys.configureCollectionScope(accountA, false);
  assert.equal((await h.storage.readGifts())[0].id, 'gift-one');
  const gate = h.idb.holdNextOpen('musubi-gifts-' + accountA),
    pending = h.storage.readGifts();
  h.keys.configureCollectionScope(accountB, false);
  gate.resolve();
  await assert.rejects(pending, /Collection changed/);
  await h.storage.removeGift('same-id');
  assert.equal((await h.storage.readGifts()).length, 0);
  h.keys.configureCollectionScope(accountA, false);
  assert.equal((await h.storage.readGifts())[0].id, 'gift-one');
});
void test('legacy browser gifts stay with their original capability and a once-only account import cannot resurrect a removed gift after failed cloud sync', async () => {
  const h = harness(),
    original = gift();
  h.idb.databases.set('musubi-gifts', {
    version: 1,
    stores: new Map([
      [
        'gifts',
        { keyPath: 'id', values: new Map([[original.id, clone(original)]]) },
      ],
    ]),
  });
  h.keys.configureCollectionScope(browser, false);
  await h.storage.prepareBrowserGifts();
  assert.equal(
    h.stored(browser).get(original.id).design.title,
    original.design.title,
  );
  const otherBrowser = 'b'.repeat(64);
  h.local.set('musubi-collection-key', otherBrowser);
  h.keys.configureCollectionScope(otherBrowser, false);
  await h.storage.prepareBrowserGifts();
  assert.equal(
    h.stored(otherBrowser).size,
    0,
    'another original browser capability cannot adopt existing unscoped legacy data',
  );
  h.local.set('musubi-collection-key', browser);
  h.keys.configureCollectionScope(accountA, true);
  await h.storage.importBrowserGifts();
  assert.equal(
    h.stored(accountA).get(original.id).design.title,
    original.design.title,
  );
  h.sync(async () => {
    throw Error('offline');
  });
  await assert.rejects(h.storage.synchronizePrivateGifts(), /offline/);
  await h.storage.removeGift(original.id);
  await h.storage.importBrowserGifts();
  assert.equal(
    h.stored(accountA).size,
    0,
    'the browser-import marker survives cloud failure and local removal',
  );
  assert.equal(
    h.stored(browser).size,
    1,
    'legacy/source browser data is preserved rather than deleted during adoption',
  );
});
void test('an account switch while preparing legacy import cannot copy the original browser’s art into the replacement account', async () => {
  const h = harness();
  h.keys.configureCollectionScope(browser, false);
  await h.storage.saveGift(gift());
  h.keys.configureCollectionScope(accountA, true);
  const gate = h.idb.holdNextOpen('musubi-gifts');
  const importing = h.storage.importBrowserGifts();
  h.keys.configureCollectionScope(accountB, true);
  gate.resolve();
  await assert.rejects(importing, /Collection changed/);
  assert.equal(h.stored(accountB).size, 0);
});
void test('failed private backup retains its dirty outbox and a later retry synchronizes the actual saved artwork', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  let offline = true;
  h.backup(async () => {
    if (offline) throw Error('offline');
  });
  const original = gift();
  await h.storage.saveGift(original);
  await until(() => h.events.some((event) => event.detail === 'error'));
  assert.equal(h.stored(accountA, 'sync').size, 1);
  assert.equal(h.remoteStore(accountA).size, 0);
  offline = false;
  await h.storage.synchronizePrivateGifts();
  assert.equal(h.stored(accountA, 'sync').size, 0);
  assert.equal(
    await h.remoteStore(accountA).get(original.id).image.text(),
    'First gift',
  );
  assert.equal((await h.storage.readGifts())[0].id, original.id);
});
void test('an edit made while uploading is not overwritten or cleared by an older synchronization revision', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  const gate = deferred();
  let first = true;
  h.backup(async () => {
    if (first) {
      first = false;
      await gate.promise;
    }
  });
  await h.storage.saveGift(gift());
  await until(() => h.calls.some((call) => call.kind === 'backup'));
  await h.storage.saveGift(gift('gift-one', 'Newer gift'));
  gate.resolve();
  await h.storage.synchronizePrivateGifts();
  assert.equal((await h.storage.readGifts())[0].design.title, 'Newer gift');
  assert.equal(
    h.remoteStore(accountA).get('gift-one').design.title,
    'Newer gift',
  );
  assert.equal(h.stored(accountA, 'sync').size, 0);
});
void test('a scope switch after reading local art cannot upload that art into the new account', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  await h.storage.saveGift(gift(), { restored: true });
  let switched = false;
  h.idb.setCloseHook(({ lastStores }) => {
    if (!switched && lastStores === 'gifts') {
      switched = true;
      queueMicrotask(() =>
        queueMicrotask(() => h.keys.configureCollectionScope(accountB, true)),
      );
    }
  });
  await assert.rejects(
    h.storage.synchronizePrivateGifts(),
    /Collection changed/,
  );
  assert.equal(
    h.calls.filter((call) => call.scope === accountB).length,
    0,
    'no old private artwork may enter a new API session',
  );
  assert.equal(h.remoteStore(accountB).size, 0);
});
void test('a deletion keeps its original identity while the remote operation finishes', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  await h.storage.saveGift(gift('same-id', 'A gift'), { restored: true });
  h.remoteStore(accountA).set('same-id', gift('same-id', 'A gift'));
  h.keys.configureCollectionScope(accountB, true);
  await h.storage.saveGift(gift('same-id', 'B gift'), { restored: true });
  h.keys.configureCollectionScope(accountA, true);
  h.remove(async () => {
    queueMicrotask(() => h.keys.configureCollectionScope(accountB, true));
  });
  await assert.rejects(
    h.storage.removeCreatedGiftRecords({ localId: 'same-id' }),
    /Collection changed/,
  );
  assert.equal(h.stored(accountB).get('same-id').design.title, 'B gift');
});
void test('an older restore cannot resurrect a gift deleted while that restore was in flight', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  const original = gift();
  await h.storage.saveGift(original, { restored: true });
  h.remoteStore(accountA).set(original.id, clone(original));
  const gate = deferred();
  h.sync(() => gate.promise);
  const syncing = h.storage.synchronizePrivateGifts();
  await until(() => h.calls.some((call) => call.kind === 'sync'));
  const deleting = h.storage.removeCreatedGiftRecords({ localId: original.id });
  await settle();
  gate.resolve([original]);
  await Promise.all([syncing, deleting]);
  assert.equal(
    (await h.storage.readGifts()).length,
    0,
    'the final local state must respect the completed removal',
  );
  assert.equal(h.remoteStore(accountA).size, 0);
});

void test('a second tab’s downloaded old snapshot cannot restore art after deletion commits in another storage instance', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  const original = gift(),
    secondTab = h.anotherStorage();
  await h.storage.saveGift(original, { restored: true });
  h.remoteStore(accountA).set(original.id, clone(original));
  let restoreGate;
  h.sync(async () => {
    restoreGate = h.idb.holdNextOpen('musubi-gifts-' + accountA);
    return [clone(original)];
  });
  const restoring = secondTab.synchronizePrivateGifts();
  await until(() => !!restoreGate);
  await restoreGate.opened;
  await h.storage.removeCreatedGiftRecords({ localId: original.id });
  assert.equal(h.stored(accountA).size, 0);
  assert.equal(
    h.stored(accountA, 'metadata').get('deleted-gift-' + original.id),
    true,
  );
  restoreGate.resolve();
  await restoring;
  assert.equal((await secondTab.readGifts()).length, 0);
  assert.equal(h.remoteStore(accountA).size, 0);
  assert.equal(h.stored(accountA, 'sync').size, 0);
  await assert.rejects(secondTab.saveGift(original), /removedGift/);
  await assert.rejects(
    secondTab.saveGift(original, { restored: true }),
    /removedGift/,
  );
  assert.equal(h.stored(accountA, 'sync').size, 0);
  assert.equal(
    h.stored(accountA, 'metadata').get('deleted-gift-' + original.id),
    true,
  );
});

void test('a complete cloud result omitting a clean known gift persists its removal against later save and restore', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, true);
  const original = gift();
  await h.storage.saveGift(original, { restored: true });
  h.sync(async () => []);
  await h.storage.synchronizePrivateGifts();
  assert.equal(h.stored(accountA).size, 0);
  assert.equal(
    h.stored(accountA, 'metadata').get('deleted-gift-' + original.id),
    true,
  );
  await assert.rejects(h.storage.saveGift(original), /removedGift/);
  h.sync(async () => [original]);
  await h.anotherStorage().synchronizePrivateGifts();
  assert.equal(h.stored(accountA).size, 0);
});

void test('shared-only removal also rejects an unloaded duplicate without affecting another account’s same gift id', async () => {
  const h = harness();
  h.keys.configureCollectionScope(accountA, false);
  const original = { ...gift(), sharedId: 'shared-one' };
  await h.storage.removeCreatedGiftRecords({ sharedId: original.sharedId });
  await assert.rejects(h.anotherStorage().saveGift(original), /removedGift/);
  assert.equal(h.stored(accountA).size, 0);
  h.keys.configureCollectionScope(accountB, false);
  await h.storage.saveGift(original);
  assert.equal((await h.storage.readGifts())[0].id, original.id);
});

void test('legacy adoption and browser import skip durably removed gifts and still finish importing other gifts', async () => {
  const h = harness(),
    original = gift(),
    other = gift('other-gift');
  h.idb.databases.set('musubi-gifts', {
    version: 1,
    stores: new Map([
      [
        'gifts',
        {
          keyPath: 'id',
          values: new Map([
            [original.id, clone(original)],
            [other.id, clone(other)],
          ]),
        },
      ],
    ]),
  });
  h.keys.configureCollectionScope(browser, false);
  await h.storage.removeCreatedGiftRecords({ localId: original.id });
  await h.storage.prepareBrowserGifts();
  assert.deepEqual(
    (await h.storage.readGifts()).map((gift) => gift.id),
    ['other-gift'],
  );
  h.keys.configureCollectionScope(accountA, true);
  await h.storage.removeCreatedGiftRecords({ localId: other.id });
  await h.storage.importBrowserGifts();
  assert.equal(h.stored(accountA).size, 0);
  assert.equal(
    h.stored(accountA, 'metadata').get('browser-imported-' + browser),
    true,
  );
});
