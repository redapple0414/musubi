/* oxlint-disable typescript/no-require-imports -- Real private backup routes and client are exercised against SQLite/R2 fixtures. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = process.cwd();
const environment = {};
const originalLoad = Module._load;
Module._load = function (request, parent, main) {
  if (request === 'cloudflare:workers') return { env: environment };
  return originalLoad.call(
    this,
    request.startsWith('@/') ? path.join(root, request.slice(2)) : request,
    parent,
    main,
  );
};
// oxlint-disable-next-line typescript/no-deprecated -- Test-only loader retains the actual production implementation.
require.extensions['.ts'] = function (unit, filename) {
  unit._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
};
const backups = require(path.join(root, 'app/api/created-backups/route.ts'));
const media = require(path.join(root, 'app/api/created-backups/[id]/route.ts'));
const client = require(path.join(root, 'lib/created-backup-client.ts'));
const { digest, accountScope } = require(path.join(root, 'lib/cloud-store.ts'));
const { configureCollectionScope } = require(
  path.join(root, 'lib/keepsakes.ts'),
);
const { giftTypesByCountry } = require(path.join(root, 'lib/gift-types.ts'));
let database, objects, stores, token, requests, intercept;
const alice = 'a'.repeat(64),
  bob = 'b'.repeat(64);
const id = '12345678-1234-4234-8234-123456789012';
const otherId = '22345678-1234-4234-8234-123456789012';
const png = new Blob(
  [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5])],
  { type: 'image/png' },
);
const mp3 = new Blob(['ID3testaudio'], { type: 'audio/mpeg' });
function statement(query, values = []) {
  return {
    bind(...next) {
      return statement(query, next);
    },
    async first() {
      return database.prepare(query).get(...values) || null;
    },
    async all() {
      return { results: database.prepare(query).all(...values) };
    },
    async run() {
      return { success: true, meta: database.prepare(query).run(...values) };
    },
  };
}
beforeEach(async () => {
  database?.close();
  database = new DatabaseSync(':memory:');
  for (const migration of fs
    .readdirSync('drizzle')
    .filter((file) => file.endsWith('.sql'))
    .sort())
    database.exec(fs.readFileSync(path.join('drizzle', migration), 'utf8'));
  environment.DB = { prepare: (query) => statement(query) };
  for (const [browser, native] of [
    [alice, 'native-alice'],
    [bob, 'native-bob'],
  ]) {
    const own = await digest(browser),
      hash = await digest('musubi:chatgpt-account:' + native);
    database
      .prepare(
        'INSERT INTO account_collections(account_hash,canonical_owner) VALUES(?,?)',
      )
      .run(hash, own);
    database
      .prepare(
        'INSERT INTO account_members(browser_owner,account_hash,canonical_owner) VALUES(?,?,?)',
      )
      .run(own, hash, own);
  }
  objects = new Map();
  environment.GIFTS = {
    async put(key, body, options) {
      objects.set(key, {
        body: new Uint8Array(await body.arrayBuffer()),
        httpMetadata: options?.httpMetadata,
      });
    },
    async get(key) {
      return objects.get(key) || null;
    },
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys])
        objects.delete(key);
    },
  };
  stores = new Map([['musubi-collection-key', alice]]);
  global.localStorage = {
    getItem: (key) => stores.get(key) || null,
    setItem: (key, value) => stores.set(key, value),
  };
  token = alice;
  configureCollectionScope(
    await accountScope(await digest('musubi:chatgpt-account:native-alice')),
    true,
  );
  requests = [];
  intercept = undefined;
  global.fetch = async (url, init = {}) => {
    requests.push({ url, init });
    if (intercept) await intercept(url, init);
    const headers = new Headers(init.headers);
    headers.set('oai-authenticated-user-id', 'native-alice');
    const request = new Request('https://musubi.test' + url, {
      ...init,
      headers,
    });
    const method = init.method || 'GET';
    const pathname = new URL(request.url).pathname;
    if (pathname === '/api/created-backups') return backups[method](request);
    const match = pathname.match(/^\/api\/created-backups\/([^/]+)$/);
    if (match)
      return media.GET(request, {
        params: Promise.resolve({ id: decodeURIComponent(match[1]) }),
      });
    throw new Error('Unexpected request ' + url);
  };
});
function gift(extra = {}) {
  return {
    id,
    created: 1792700000000,
    input: {
      country: 'japan',
      giftType: 'kanji',
      name: 'Alex',
      giver: 'Aki',
      likes: 'Cat',
      giverLikes: 'Music',
      wish: '',
      pronunciation: 'Alex',
      colorA: '#123456',
      colorB: '#654321',
      language: 'en',
      meetingPlace: 'Private meeting',
    },
    design: {
      title: 'Artwork',
      subtitle: '',
      recipientStory: '',
      giverStory: '',
      artPrompt: 'Private art direction',
      kanji: '明莉',
      reading: 'Akari',
      meaning: 'Brightness',
      nickname: '',
      lyrics: '',
      colors: ['#123456', '#654321', '#abcdef'],
    },
    image: png,
    sharedId: 'c'.repeat(32),
    encounterId: 'd'.repeat(32),
    ...extra,
  };
}
function request(method = 'GET', payload, browser = token, headers = {}) {
  return new Request('https://musubi.test/api/created-backups', {
    method,
    headers: {
      ...(browser
        ? {
            Authorization: 'Bearer ' + browser,
            'oai-authenticated-user-id':
              browser === bob ? 'native-bob' : 'native-alice',
          }
        : {}),
      Origin: 'https://musubi.test',
      ...headers,
    },
    ...(method !== 'GET'
      ? {
          body: payload instanceof FormData ? payload : JSON.stringify(payload),
        }
      : {}),
  });
}
function form(saved) {
  const { image, audio, darumaOriginalImage, ...metadata } = saved;
  const data = new FormData();
  data.set('gift', JSON.stringify(metadata));
  if (image) data.set('image', image, 'gift.png');
  if (audio) data.set('audio', audio, 'gift.mp3');
  if (darumaOriginalImage)
    data.set('darumaOriginalImage', darumaOriginalImage, 'original.png');
  return data;
}
async function upload(saved = gift(), browser = token) {
  return backups.POST(request('POST', form(saved), browser));
}
async function getMedia(
  localId = id,
  browser = token,
  kind = 'image',
  headers = {},
) {
  return media.GET(
    new Request(
      'https://musubi.test/api/created-backups/' + localId + '?media=' + kind,
      {
        headers: {
          ...(browser
            ? {
                Authorization: 'Bearer ' + browser,
                'oai-authenticated-user-id':
                  browser === bob ? 'native-bob' : 'native-alice',
              }
            : {}),
          ...headers,
        },
      },
    ),
    { params: Promise.resolve({ id: localId }) },
  );
}
test('private backup preserves local identity/input/prompt without making a public gift', async () => {
  assert.equal((await upload()).status, 201);
  const listed = await (await backups.GET(request())).json();
  assert.equal(listed.gifts.length, 1);
  assert.equal(listed.gifts[0].id, id);
  assert.equal(listed.gifts[0].created, gift().created);
  assert.equal(listed.gifts[0].input.meetingPlace, 'Private meeting');
  assert.equal(listed.gifts[0].design.artPrompt, 'Private art direction');
  assert.equal(listed.gifts[0].sharedId, 'c'.repeat(32));
  assert.equal(listed.gifts[0].encounterId, 'd'.repeat(32));
  assert.equal(
    database.prepare('SELECT count(*) AS n FROM shared_gifts').get().n,
    0,
  );
  const response = await getMedia();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(
    new Uint8Array(await response.arrayBuffer()),
    new Uint8Array(await png.arrayBuffer()),
  );
  assert.equal((await getMedia(id, bob)).status, 404);
  assert.equal((await getMedia(id, '')).status, 401);
  assert.equal((await backups.GET(request('GET', undefined, ''))).status, 401);
});
test('all 24 historical gift kinds preserve their private design and required media', async () => {
  let serial = 1;
  for (const [country, kinds] of Object.entries(giftTypesByCountry))
    for (const kind of kinds) {
      const saved = gift({
        id: String(serial++).padStart(8, '0') + '-1234-4234-8234-123456789012',
      });
      saved.input.country = country;
      saved.input.giftType = kind;
      if (kind === 'calypso' || kind === 'robber') saved.audio = mp3;
      if (kind === 'kaavad') saved.format = 'kaavad-v1';
      const response = await upload(saved);
      assert.equal(
        response.status,
        201,
        country + '/' + kind + ': ' + (await response.text()),
      );
    }
  assert.equal(
    database.prepare('SELECT count(*) AS n FROM private_created_gifts').get().n,
    24,
  );
});
test('duplicate retry is idempotent and replacing art removes superseded R2 media', async () => {
  assert.equal((await upload()).status, 201);
  const keys = [...objects.keys()];
  assert.equal((await upload()).status, 200);
  assert.deepEqual([...objects.keys()], keys);
  assert.equal(
    database.prepare('SELECT revision FROM private_created_gifts').get()
      .revision,
    1,
  );
  const next = gift({
    image: new Blob([new Uint8Array(await png.arrayBuffer()), 'new-image'], {
      type: 'image/png',
    }),
  });
  assert.equal((await upload(next)).status, 200);
  assert.equal(objects.size, 1);
  assert.notEqual([...objects.keys()][0], keys[0]);
});
test('concurrent identical uploads commit one revision without orphaned R2 objects', async () => {
  const put = environment.GIFTS.put;
  let arrivals = 0,
    release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  environment.GIFTS.put = async (...args) => {
    await put(...args);
    if (++arrivals === 2) release();
    await barrier;
  };
  const results = await Promise.all([upload(), upload()]);
  assert.deepEqual(
    results.map((response) => response.status).sort((a, b) => a - b),
    [200, 201],
  );
  assert.equal(objects.size, 1);
  assert.equal(
    database.prepare('SELECT revision FROM private_created_gifts').get()
      .revision,
    1,
  );
});
test('concurrent different edits reject one stale write and remove its uncommitted media', async () => {
  const put = environment.GIFTS.put;
  let arrivals = 0,
    release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  environment.GIFTS.put = async (...args) => {
    await put(...args);
    if (++arrivals === 2) release();
    await barrier;
  };
  const alternative = gift();
  alternative.design.meaning = 'Concurrent other edit';
  const results = await Promise.all([upload(), upload(alternative)]);
  assert.deepEqual(
    results.map((response) => response.status).sort((a, b) => a - b),
    [201, 409],
  );
  assert.equal(objects.size, 1);
});
test('fulfilled Daruma includes original artwork and remains reversible after restore', async () => {
  const saved = gift({
    daruma: {
      status: 'fulfilled',
      pupil: { x: 0.5, y: 0.5, r: 0.05 },
      fulfilledAt: 1792700001000,
    },
    darumaOriginalImage: png,
  });
  saved.input.giftType = 'daruma';
  assert.equal((await upload(saved)).status, 201);
  const restored = await client.syncCreatedGifts([]);
  assert.deepEqual(restored[0].daruma, saved.daruma);
  assert.deepEqual(
    new Uint8Array(await restored[0].darumaOriginalImage.arrayBuffer()),
    new Uint8Array(await png.arrayBuffer()),
  );
  assert.equal(
    (await upload({ ...saved, darumaOriginalImage: undefined })).status,
    400,
  );
});
test('removed private gift is a tombstone and cannot be restored by stale local data', async () => {
  await upload();
  assert.equal(
    (await backups.DELETE(request('DELETE', { localId: id }))).status,
    200,
  );
  assert.equal(objects.size, 0);
  assert.equal((await getMedia()).status, 404);
  assert.equal((await upload()).status, 410);
  assert.equal(
    database.prepare('SELECT deleted FROM private_created_gifts').get().deleted,
    1,
  );
  const restored = await client.syncCreatedGifts([gift()]);
  assert.deepEqual(restored, []);
  assert.equal(
    requests.filter((item) => item.init.method === 'POST').length,
    0,
  );
  await assert.doesNotReject(client.backupCreatedGift(gift()));
  assert.equal(objects.size, 0);
});
test('deletion before a first upload also prevents a retry resurrecting the work', async () => {
  assert.equal(
    (await backups.DELETE(request('DELETE', { localId: id }))).status,
    200,
  );
  assert.equal((await upload()).status, 410);
  assert.equal(objects.size, 0);
});
test('private deletion by shared ID leaves public gifts and other accounts untouched', async () => {
  await upload();
  await upload(gift({ id: otherId }), bob);
  assert.equal(
    (await backups.DELETE(request('DELETE', { sharedId: 'c'.repeat(32) })))
      .status,
    200,
  );
  assert.equal((await getMedia(otherId, bob)).status, 200);
  assert.equal(
    database
      .prepare('SELECT deleted FROM private_created_gifts WHERE client_id=?')
      .get(otherId).deleted,
    0,
  );
});
test('account aliases can restore backups while unrelated accounts cannot read them', async () => {
  await upload();
  const canonical = await digest(alice),
    alias = await digest(bob);
  const hash = await digest('musubi:chatgpt-account:native-alice');
  database
    .prepare('DELETE FROM account_members WHERE browser_owner=?')
    .run(alias);
  database
    .prepare('DELETE FROM account_collections WHERE canonical_owner=?')
    .run(alias);
  database
    .prepare(
      'INSERT INTO account_members(browser_owner,account_hash,canonical_owner) VALUES(?,?,?)',
    )
    .run(alias, hash, canonical);
  const headers = {
    'oai-authenticated-user-id': 'native-alice',
    'x-musubi-account-scope': await accountScope(hash),
  };
  assert.equal((await getMedia(id, bob, 'image', headers)).status, 200);
  assert.equal(
    (await getMedia(id, bob, 'image', { 'oai-authenticated-user-id': '' }))
      .status,
    401,
  );
  assert.equal(
    (
      await getMedia(id, bob, 'image', {
        'oai-authenticated-user-id': 'different-account',
      })
    ).status,
    409,
  );
  const listed = await (
    await backups.GET(request('GET', undefined, bob, headers))
  ).json();
  assert.equal(listed.gifts[0].id, id);
});
test('startup sync lists first, uploads only absent IDs, and keeps newer remote state', async () => {
  const newer = gift();
  newer.design.meaning = 'Remote newest meaning';
  await upload(newer);
  const restored = await client.syncCreatedGifts([
    gift(),
    gift({ id: otherId }),
  ]);
  assert.equal(requests[0].url, '/api/created-backups');
  assert.equal(requests[0].init.method, undefined);
  assert.equal(
    requests.filter((item) => item.init.method === 'POST').length,
    1,
  );
  assert.equal(
    restored.find((item) => item.id === id).design.meaning,
    'Remote newest meaning',
  );
  assert.equal(restored.length, 2);
});
test('explicit save backup can update a remote gift without touching local storage', async () => {
  await client.backupCreatedGift(gift());
  const updated = gift();
  updated.design.meaning = 'Explicit new edit';
  await client.backupCreatedGift(updated);
  const list = await (await backups.GET(request())).json();
  assert.equal(list.gifts[0].design.meaning, 'Explicit new edit');
});
test('unchanged restored media is reused across navigation while a new revision redownloads', async () => {
  await upload();
  const restored = await client.syncCreatedGifts([]);
  requests.length = 0;
  const cached = await client.syncCreatedGifts(restored);
  assert.equal(requests.length, 1);
  assert.equal(cached[0].image, restored[0].image);
  const updated = gift({
    image: new Blob([new Uint8Array(await png.arrayBuffer()), 'edited'], {
      type: 'image/png',
    }),
  });
  await client.backupCreatedGift(updated);
  requests.length = 0;
  const changed = await client.syncCreatedGifts(cached);
  assert.equal(requests.length, 2);
  assert.notEqual(changed[0].image, cached[0].image);
  assert.deepEqual(
    new Uint8Array(await changed[0].image.arrayBuffer()),
    new Uint8Array(await updated.image.arrayBuffer()),
  );
});
test('all private backup routes require a signed-in connected native account', async () => {
  assert.equal(
    (
      await backups.POST(
        request('POST', form(gift()), alice, {
          'oai-authenticated-user-id': '',
        }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await backups.POST(
        request('POST', form(gift()), 'e'.repeat(64), {
          'oai-authenticated-user-id': 'not-connected',
        }),
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await backups.GET(
        request('GET', undefined, alice, { 'oai-authenticated-user-id': '' }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await backups.DELETE(
        request('DELETE', { localId: id }, alice, {
          'oai-authenticated-user-id': '',
        }),
      )
    ).status,
    401,
  );
  assert.equal(objects.size, 0);
});
test('a complete 200-work import has its own quota and does not consume generation/public limits', async () => {
  const originalLimit = await digest(
    'local:' + Math.floor(Date.now() / 86400000),
  );
  database
    .prepare('INSERT INTO upload_limits(id,count,expires) VALUES(?,100,?)')
    .run(originalLimit, Date.now() + 86400000);
  for (let serial = 1; serial <= 200; serial++) {
    const saved = gift({
      id: String(serial).padStart(8, '0') + '-1234-4234-8234-123456789012',
    });
    const response = await upload(saved);
    assert.equal(response.status, 201, serial + ': ' + (await response.text()));
  }
  assert.equal(
    database
      .prepare('SELECT count FROM upload_limits WHERE id=?')
      .get(originalLimit).count,
    100,
  );
  assert.equal(
    database.prepare('SELECT count(*) AS n FROM private_created_gifts').get().n,
    200,
  );
  assert.equal(
    (await upload(gift({ id: '99999999-1234-4234-8234-123456789012' }))).status,
    429,
  );
});
test('failed upload cleanup and failed delete retry leave no orphaned private media', async () => {
  const prepare = environment.DB.prepare;
  environment.DB.prepare = (query) => {
    if (query.startsWith('INSERT INTO private_created_gifts')) {
      return {
        bind() {
          return this;
        },
        async first() {
          throw new Error('simulated database outage');
        },
      };
    }
    return prepare(query);
  };
  assert.equal((await upload()).status, 500);
  assert.equal(objects.size, 0);
  environment.DB.prepare = prepare;
  await upload();
  const remove = environment.GIFTS.delete;
  environment.GIFTS.delete = async () => {
    throw new Error('simulated R2 outage');
  };
  assert.equal(
    (await backups.DELETE(request('DELETE', { localId: id }))).status,
    500,
  );
  assert.equal((await getMedia()).status, 404);
  environment.GIFTS.delete = remove;
  assert.equal(
    (await backups.DELETE(request('DELETE', { localId: id }))).status,
    200,
  );
  assert.equal(objects.size, 0);
});
test('account change or abort rejects a full sync before returning another account data', async () => {
  await upload();
  intercept = async () => {
    configureCollectionScope('f'.repeat(64), true);
  };
  await assert.rejects(client.syncCreatedGifts([]), { name: 'AbortError' });
  assert.equal(requests.length, 1);
  configureCollectionScope(
    await accountScope(await digest('musubi:chatgpt-account:native-alice')),
    true,
  );
  intercept = undefined;
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    client.backupCreatedGift(gift(), { signal: controller.signal }),
    { name: 'AbortError' },
  );
  assert.equal(requests.length, 1);
});
test('malformed IDs/media/metadata are rejected before R2 or public data writes', async () => {
  assert.equal((await upload(gift({ id: '../escape' }))).status, 400);
  assert.equal(
    (
      await upload(
        gift({ image: new Blob(['not png'], { type: 'image/png' }) }),
      )
    ).status,
    400,
  );
  assert.equal(
    (await upload(gift({ input: { ...gift().input, country: 'other' } })))
      .status,
    400,
  );
  const saved = gift();
  saved.design.privatePhoto = 'data:image/jpeg;base64,do-not-store';
  saved.privateContact = 'do-not-store';
  assert.equal((await upload(saved)).status, 201);
  const metadata = database
    .prepare('SELECT metadata FROM private_created_gifts')
    .get().metadata;
  assert.equal(metadata.includes('do-not-store'), false);
  assert.equal(objects.size, 1);
});
