/* oxlint-disable typescript/no-require-imports -- Real D1 transaction semantics and isolated R2 test bindings. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = process.cwd(),
  environment = {};
const load = Module._load;
Module._load = function (request, parent, main) {
  if (request === 'cloudflare:workers') return { env: environment };
  return load.call(
    this,
    request.startsWith('@/') ? path.join(root, request.slice(2)) : request,
    parent,
    main,
  );
};
// oxlint-disable-next-line typescript/no-deprecated -- The test loads the actual TypeScript route implementation.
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
const receipts = require(path.join(root, 'app/api/received/route.ts'));
const saved = require(path.join(root, 'app/api/received/[id]/route.ts'));
const publicGift = require(path.join(root, 'app/api/gifts/[id]/route.ts'));
const { collectionDetailCopy } = require(
  path.join(root, 'lib/collection-detail-copy.ts'),
);
const sender = 'a'.repeat(64),
  bob = 'b'.repeat(64),
  carol = 'c'.repeat(64),
  dave = 'd'.repeat(64);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const source = '1'.repeat(32),
  imageKey = 'gifts/source/image';
let db, media;
const context = (id) => ({ params: Promise.resolve({ id }) });
function statement(query, values = []) {
  return {
    bind(...args) {
      return statement(query, args);
    },
    execute() {
      return { success: true, meta: db.prepare(query).run(...values) };
    },
    async run() {
      return this.execute();
    },
    async first() {
      return db.prepare(query).get(...values) || null;
    },
    async all() {
      return { results: db.prepare(query).all(...values) };
    },
  };
}
beforeEach(() => {
  db?.close();
  db = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync('drizzle')
    .filter((item) => item.endsWith('.sql'))
    .sort())
    db.exec(fs.readFileSync(path.join('drizzle', file), 'utf8'));
  environment.DB = {
    prepare: (query) => statement(query),
    async batch(items) {
      db.exec('BEGIN');
      try {
        const results = items.map((item) => item.execute());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  media = new Map([
    [
      imageKey,
      {
        body: new Uint8Array([137, 80, 78, 71]),
        httpMetadata: { contentType: 'image/png' },
      },
    ],
  ]);
  environment.GIFTS = {
    async get(key) {
      return media.get(key) || null;
    },
    async put(key, body, options) {
      media.set(key, { body, httpMetadata: options?.httpMetadata });
    },
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) media.delete(key);
    },
  };
  db.prepare(
    'INSERT INTO shared_gifts(id,owner,metadata,image,created,recipient_seed) VALUES(?,?,?,?,?,?)',
  ).run(
    source,
    hash(sender),
    JSON.stringify({
      country: 'japan',
      giftType: 'kanji',
      name: 'Recipient',
      giver: 'Sender',
      design: {
        title: 'A gift',
        kanji: '明莉',
        reading: 'Akari',
        meaning: 'Brightness',
      },
      language: 'ja',
    }),
    imageKey,
    100,
    JSON.stringify({ name: 'Recipient', homeCountry: 'JP' }),
  );
});
function request(browser = bob, method = 'POST', options = {}) {
  return new Request(
    'https://musubi.test/api/received' + (options.query || ''),
    {
      method,
      headers: {
        Origin: 'https://musubi.test',
        ...(browser ? { Authorization: 'Bearer ' + browser } : {}),
        ...(options.uid ? { 'oai-authenticated-user-id': options.uid } : {}),
        ...options.headers,
      },
      ...(method === 'POST'
        ? { body: JSON.stringify({ giftId: source, ...options.body }) }
        : {}),
    },
  );
}
function count(table) {
  return db.prepare('SELECT count(*) AS n FROM ' + table).get().n;
}
function seedCopy(browser, id, created) {
  const gift = db
    .prepare('SELECT metadata FROM shared_gifts WHERE id=?')
    .get(source);
  db.prepare(
    'INSERT INTO received_gifts(id,owner,source,sender_owner,metadata,created) VALUES(?,?,?,?,?,?)',
  ).run(id, hash(browser), source, hash(sender), gift.metadata, created);
}
void test('GET status and public art never claim; first explicit receipt succeeds and a second person gets a clear error', async () => {
  const status = await receipts.GET(
    request(bob, 'GET', { query: '?giftId=' + source }),
  );
  assert.deepEqual(await status.json(), { canReceive: true, profile: null });
  const publicResponse = await publicGift.GET(
    new Request('https://musubi.test/api/gifts/' + source + '?media=image'),
    context(source),
  );
  assert.equal(publicResponse.status, 200);
  assert.equal(count('gift_claims'), 0);
  assert.equal(count('profiles'), 0);
  assert.equal(count('received_gifts'), 0);
  const first = await receipts.POST(request());
  assert.equal(first.status, 201);
  const body = await first.json();
  const before = {
    profiles: count('profiles'),
    encounters: count('encounters'),
    connections: count('profile_connections'),
    media: media.size,
  };
  const second = await receipts.POST(request(carol));
  assert.equal(second.status, 409);
  assert.equal((await second.json()).code, 'giftAlreadyReceived');
  assert.deepEqual(
    {
      profiles: count('profiles'),
      encounters: count('encounters'),
      connections: count('profile_connections'),
      media: media.size,
    },
    before,
  );
  assert.equal(count('received_gifts'), 1);
  assert.equal(count('gift_claims'), 1);
  assert.equal(
    (await receipts.POST(request()).then((response) => response.json())).id,
    body.id,
  );
  assert.equal(
    (await receipts.GET(request(carol, 'GET', { query: '?giftId=' + source })))
      .status,
    409,
  );
  assert.equal(
    collectionDetailCopy.ja.alreadyReceived,
    'この贈り物は受け取り済みです。',
  );
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi'])
    assert.ok(collectionDetailCopy[locale].alreadyReceived);
});
void test('two simultaneous recipients get one atomic winner, one private copy, and no losing profile or R2 objects', async () => {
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
  const results = await Promise.all([
    receipts.POST(request(bob)),
    receipts.POST(request(carol)),
  ]);
  assert.deepEqual(
    results.map((response) => response.status).sort((a, b) => a - b),
    [201, 409],
  );
  assert.equal(count('received_gifts'), 1);
  assert.equal(count('gift_claims'), 1);
  assert.equal(media.size, 2, 'one original and one committed private image');
  const winner = db.prepare('SELECT owner FROM received_gifts').get().owner;
  assert.equal(
    db.prepare('SELECT recipient_owner FROM gift_claims').get().recipient_owner,
    winner,
  );
  const loser = winner === hash(bob) ? hash(carol) : hash(bob);
  assert.equal(
    db.prepare('SELECT owner FROM profiles WHERE owner=?').get(loser),
    undefined,
  );
  assert.equal(count('profile_connections'), 1);
});
void test('parallel retries from the same person reuse their receipt and clean duplicate copied media', async () => {
  const results = await Promise.all([
    receipts.POST(request()),
    receipts.POST(request()),
  ]);
  assert.deepEqual(
    results.map((response) => response.status).sort((a, b) => a - b),
    [200, 201],
  );
  const values = await Promise.all(results.map((response) => response.json()));
  assert.equal(values[0].id, values[1].id);
  assert.equal(count('received_gifts'), 1);
  assert.equal(media.size, 2);
});
void test('same account on a different browser can retry a claim made before account connection', async () => {
  const first = await (await receipts.POST(request())).json();
  const account = hash('musubi:chatgpt-account:one-account'),
    canonical = hash(carol);
  db.prepare(
    'INSERT INTO account_collections(account_hash,canonical_owner) VALUES(?,?)',
  ).run(account, canonical);
  for (const browser of [bob, carol])
    db.prepare(
      'INSERT INTO account_members(browser_owner,account_hash,canonical_owner) VALUES(?,?,?)',
    ).run(hash(browser), account, canonical);
  const retried = await receipts.POST(
    request(carol, 'POST', { uid: 'one-account' }),
  );
  assert.equal(retried.status, 200);
  assert.equal((await retried.json()).id, first.id);
  const status = await receipts.GET(
    request(carol, 'GET', { uid: 'one-account', query: '?giftId=' + source }),
  );
  assert.equal((await status.json()).id, first.id);
  assert.equal(
    (
      await saved.GET(
        request(carol, 'GET', { uid: 'one-account' }),
        context(first.id),
      )
    ).status,
    200,
  );
  assert.equal(count('received_gifts'), 1);
  assert.equal((await receipts.POST(request(dave))).status, 409);
});
void test('historical multiple receipts are retained; the earliest recipient blocks new third-person acceptance', async () => {
  const first = '2'.repeat(32),
    second = '3'.repeat(32);
  seedCopy(carol, second, 20);
  seedCopy(bob, first, 10);
  const result = await receipts.POST(request(dave));
  assert.equal(result.status, 409);
  assert.equal(
    db.prepare('SELECT recipient_owner FROM gift_claims').get().recipient_owner,
    hash(bob),
  );
  assert.equal(
    (await receipts.POST(request(bob)).then((response) => response.json())).id,
    first,
  );
  assert.equal(
    (await receipts.POST(request(carol)).then((response) => response.json()))
      .id,
    second,
  );
  assert.equal(
    (await saved.GET(request(carol, 'GET'), context(second))).status,
    200,
  );
  assert.equal(count('received_gifts'), 2);
});
void test('a sender, including their linked browser, never claims their own gift', async () => {
  const own = await receipts.POST(request(sender));
  assert.equal((await own.json()).ownGift, true);
  assert.equal(count('gift_claims'), 0);
  assert.equal(count('received_gifts'), 0);
  assert.equal(count('profiles'), 0);
  const account = hash('musubi:chatgpt-account:sender-account');
  db.prepare(
    'INSERT INTO account_collections(account_hash,canonical_owner) VALUES(?,?)',
  ).run(account, hash(sender));
  for (const browser of [sender, dave])
    db.prepare(
      'INSERT INTO account_members(browser_owner,account_hash,canonical_owner) VALUES(?,?,?)',
    ).run(hash(browser), account, hash(sender));
  assert.equal(
    (
      await receipts
        .POST(request(dave, 'POST', { uid: 'sender-account' }))
        .then((response) => response.json())
    ).ownGift,
    true,
  );
  assert.equal(count('gift_claims'), 0);
});
void test('a historical self-copy is retained without reserving the only recipient slot', async () => {
  const old = '2'.repeat(32);
  seedCopy(sender, old, 1);
  assert.equal(
    (await receipts.POST(request(sender)).then((response) => response.json()))
      .id,
    old,
  );
  assert.equal(count('gift_claims'), 0);
  assert.equal((await receipts.POST(request(bob))).status, 201);
  assert.equal(
    db.prepare('SELECT recipient_owner FROM gift_claims').get().recipient_owner,
    hash(bob),
  );
  assert.equal(count('received_gifts'), 2);
});
void test('failed media copying cleans partial files and leaves the gift available to another intended recipient', async () => {
  db.prepare('UPDATE shared_gifts SET audio=? WHERE id=?').run(
    'missing-audio',
    source,
  );
  assert.equal((await receipts.POST(request())).status, 404);
  assert.equal(count('gift_claims'), 0);
  assert.equal(count('received_gifts'), 0);
  assert.equal(count('profiles'), 0);
  assert.equal(media.size, 1);
  media.set('missing-audio', {
    body: new Uint8Array([1, 2, 3]),
    httpMetadata: { contentType: 'audio/mpeg' },
  });
  assert.equal((await receipts.POST(request(carol))).status, 201);
  assert.equal(
    db.prepare('SELECT recipient_owner FROM gift_claims').get().recipient_owner,
    hash(carol),
  );
});
void test('a media write that fails after storing is cleaned without reserving the recipient', async () => {
  const put = environment.GIFTS.put;
  environment.GIFTS.put = async (...args) => {
    await put(...args);
    throw new Error('simulated ambiguous media failure');
  };
  assert.equal((await receipts.POST(request())).status, 500);
  assert.equal(count('gift_claims'), 0);
  assert.equal(count('received_gifts'), 0);
  assert.equal(media.size, 1);
  environment.GIFTS.put = put;
  assert.equal((await receipts.POST(request(carol))).status, 201);
});
void test('a failing receipt insert rolls its atomic claim back and deletes copied media', async () => {
  const prepare = environment.DB.prepare;
  environment.DB.prepare = (query) => {
    if (query.startsWith('INSERT INTO received_gifts'))
      return {
        bind() {
          return this;
        },
        execute() {
          throw new Error('simulated insert failure');
        },
      };
    return prepare(query);
  };
  assert.equal((await receipts.POST(request())).status, 500);
  assert.equal(count('gift_claims'), 0);
  assert.equal(count('received_gifts'), 0);
  assert.equal(count('profiles'), 0);
  assert.equal(media.size, 1);
  environment.DB.prepare = prepare;
  assert.equal((await receipts.POST(request(carol))).status, 201);
});
void test('profile linking failure keeps an already accepted copy usable and can be retried safely', async () => {
  const prepare = environment.DB.prepare;
  environment.DB.prepare = (query) => {
    if (query.startsWith('INSERT INTO profile_connections'))
      return {
        bind() {
          return this;
        },
        async run() {
          throw new Error('simulated profile connection failure');
        },
      };
    return prepare(query);
  };
  assert.equal((await receipts.POST(request())).status, 500);
  assert.equal(count('received_gifts'), 1);
  assert.equal(count('gift_claims'), 1);
  assert.equal(media.size, 2);
  environment.DB.prepare = prepare;
  const retried = await receipts.POST(request());
  assert.equal(retried.status, 200);
  const value = await retried.json();
  assert.equal(
    (await saved.GET(request(bob, 'GET'), context(value.id))).status,
    200,
  );
  assert.equal((await receipts.POST(request(carol))).status, 409);
});
void test('removing a private copy does not release its claim to a different person', async () => {
  const first = await (await receipts.POST(request())).json();
  assert.equal(
    (await saved.DELETE(request(bob, 'DELETE'), context(first.id))).status,
    200,
  );
  assert.equal(count('received_gifts'), 0);
  assert.equal(count('gift_claims'), 1);
  assert.equal((await receipts.POST(request(carol))).status, 409);
  assert.equal((await receipts.POST(request(bob))).status, 201);
});
