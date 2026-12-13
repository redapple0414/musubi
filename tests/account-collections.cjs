/* oxlint-disable typescript/no-require-imports -- Real identity and collection routes run against isolated SQLite and in-memory media, never hosted accounts. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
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
// oxlint-disable-next-line typescript/no-deprecated -- Isolated TypeScript route loader.
require.extensions['.ts'] = (unit, file) =>
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const account = require(path.join(root, 'app/api/account/route.ts'));
const profile = require(path.join(root, 'app/api/profile/route.ts'));
const gifts = require(path.join(root, 'app/api/gifts/route.ts'));
const gift = require(path.join(root, 'app/api/gifts/[id]/route.ts'));
const received = require(path.join(root, 'app/api/received/route.ts'));
const saved = require(path.join(root, 'app/api/received/[id]/route.ts'));
const sender = require(
  path.join(root, 'app/api/received/[id]/sender/route.ts'),
);
const people = require(path.join(root, 'app/api/encounters/route.ts'));
const person = require(path.join(root, 'app/api/encounters/[id]/route.ts'));
const history = require(
  path.join(root, 'app/api/encounters/[id]/gifts/route.ts'),
);
const { owner, canonicalOwner, ownerScope } = require(
  path.join(root, 'lib/cloud-store.ts'),
);
const { bindGiftProfiles } = require(path.join(root, 'lib/profile-store.ts'));
const browserA = 'a'.repeat(64),
  browserB = 'b'.repeat(64),
  browserC = 'c'.repeat(64),
  browserD = 'd'.repeat(64);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const ownA = hash(browserA),
  ownB = hash(browserB),
  ownC = hash(browserC);
const context = (id) => ({ params: Promise.resolve({ id }) });
let db, media;
beforeEach(() => {
  db?.close();
  db = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync(path.join(root, 'drizzle'))
    .filter((file) => file.endsWith('.sql'))
    .sort())
    db.exec(fs.readFileSync(path.join(root, 'drizzle', file), 'utf8'));
  const statement = (query, values = []) => ({
    bind(...next) {
      return statement(query, next);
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
  });
  environment.DB = {
    prepare: (query) => statement(query),
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const result = statements.map((statement) => statement.execute());
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  media = new Map();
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
});
function request(
  route,
  token = browserA,
  uid,
  method = 'GET',
  body,
  extra = {},
) {
  return new Request('https://musubi.test/api/' + route, {
    method,
    headers: {
      Origin: 'https://musubi.test',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(uid
        ? {
            'oai-authenticated-user-id': uid,
            'oai-authenticated-user-email': uid + '@example.test',
          }
        : {}),
      ...(body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...extra,
    },
    ...(method === 'GET'
      ? {}
      : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
}
const connect = (token = browserA, uid = 'account-one', extra = {}) =>
  account.POST(
    request('account', token, uid, 'POST', { action: 'connect' }, extra),
  );
const status = async (token = browserA, uid) =>
  (await account.GET(request('account', token, uid))).json();
const read = async (route, api, token = browserA, uid = 'account-one') =>
  (await api.GET(request(route, token, uid))).json();
function seedProfile(own, name, country = 'JP', extra = {}) {
  db.prepare('INSERT INTO profiles(owner,metadata,updated) VALUES(?,?,?)').run(
    own,
    JSON.stringify({ name, homeCountry: country, ...extra }),
    1,
  );
}
function seedGift(id, own, encounter = null) {
  const metadata = {
    name: 'Recipient',
    giver: 'Giver',
    country: 'japan',
    giftType: 'kanji',
    language: 'en',
    design: {
      title: 'A gift',
      kanji: '結',
      reading: 'Yui',
      meaning: 'Friendship',
    },
  };
  db.prepare(
    'INSERT INTO shared_gifts(id,owner,encounter,metadata,image,created) VALUES(?,?,?,?,?,?)',
  ).run(id, own, encounter, JSON.stringify(metadata), 'media/' + id, 1);
  media.set('media/' + id, {
    body: new Uint8Array([1, 2, 3]),
    httpMetadata: { contentType: 'image/png' },
  });
  return metadata;
}
function seedReceived(id, own, source, senderOwner) {
  const metadata = JSON.stringify({
    name: 'Recipient',
    giver: 'Giver',
    country: 'japan',
    giftType: 'kanji',
    language: 'en',
    design: { title: 'Saved' },
  });
  db.prepare(
    'INSERT INTO received_gifts(id,owner,source,sender_owner,metadata,image,created) VALUES(?,?,?,?,?,?,?)',
  ).run(id, own, source, senderOwner, metadata, 'private/' + id, 2);
  media.set('private/' + id, {
    body: new Uint8Array([4, 5, 6]),
    httpMetadata: { contentType: 'image/png' },
  });
}
function seedConnection(id, a, b) {
  const pair = [a, b].sort();
  db.prepare(
    'INSERT INTO profile_connections(id,owner_a,owner_b,place,created,updated) VALUES(?,?,?,?,?,?)',
  ).run(id, ...pair, 'Shared place', 1, 1);
}
function seedPerson(id, own, connection, name = 'Peer', notes = '') {
  db.prepare(
    'INSERT INTO encounters(id,owner,name,country,place,likes,notes,connection_id,created) VALUES(?,?,?,?,?,?,?,?,?)',
  ).run(id, own, name, 'JP', 'Old place', 'Tea', notes, connection, 1);
}

void test('anonymous use stays browser-specific and status reads never create accounts', async () => {
  seedProfile(ownA, 'Anonymous');
  assert.equal(await owner(request('profile')), ownA);
  const first = await status();
  assert.equal(first.signedIn, false);
  assert.equal(first.connected, false);
  assert.equal(first.scope, browserA);
  assert.equal(first.profile.name, 'Anonymous');
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_collections').get().n,
    0,
  );
  assert.deepEqual(JSON.parse(await ownerScope(ownA)), [ownA]);
  assert.equal(await canonicalOwner(ownA), ownA);
  assert.equal((await profile.GET(request('profile', browserB))).status, 200);
  assert.equal(
    (await read('profile', profile, browserB, undefined)).profile,
    null,
  );
  assert.equal((await account.GET(request('account', null))).status, 401);
});
void test('parallel connections choose one canonical collection and a browser capability cannot be claimed by two native accounts', async () => {
  const same = await Promise.all([connect(browserA), connect(browserB)]);
  assert.ok(same.every((response) => response.status === 200));
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_collections').get().n,
    1,
  );
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_members').get().n,
    2,
  );
  assert.equal(await canonicalOwner(ownA), await canonicalOwner(ownB));
  const competing = await Promise.all([
    connect(browserC, 'account-two'),
    connect(browserC, 'account-three'),
  ]);
  assert.deepEqual(
    competing.map((response) => response.status).sort(),
    [200, 409],
  );
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_collections').get().n,
    2,
  );
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_members').get().n,
    3,
  );
});
void test('connect requires native identity, original bearer and explicit same-origin JSON; competing accounts cannot claim a linked browser', async () => {
  assert.equal((await connect(browserA, null)).status, 401);
  assert.equal((await connect(null)).status, 401);
  assert.equal(
    (await connect(browserA, 'account-one', { Origin: 'https://evil.test' }))
      .status,
    403,
  );
  assert.equal(
    (await connect(browserA, 'account-one', { 'Content-Type': 'text/plain' }))
      .status,
    403,
  );
  assert.equal(
    (
      await account.POST(
        request('account', browserA, 'account-one', 'POST', {
          action: 'connect',
          account: 'forged',
        }),
      )
    ).status,
    400,
  );
  assert.equal((await connect()).status, 200);
  assert.equal((await connect()).status, 200);
  assert.equal((await connect(browserA, 'account-two')).status, 409);
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_collections').get().n,
    1,
  );
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM account_members').get().n,
    1,
  );
  const unsigned = await status();
  assert.equal(unsigned.requiresSignIn, true);
  assert.equal(unsigned.profile, null);
  assert.equal(unsigned.localProfile, null);
  assert.equal((await profile.GET(request('profile'))).status, 401);
  assert.equal(
    (await profile.GET(request('profile', browserA, 'account-two'))).status,
    409,
  );
});
void test('a connected native account is recognized on a new browser, stale scope headers reject account switches, and no bearer crosses native accounts', async () => {
  seedProfile(ownA, 'Account one');
  seedProfile(ownC, 'Account two', 'MX');
  await connect();
  await connect(browserC, 'account-two');
  const one = await status(browserA, 'account-one'),
    two = await status(browserC, 'account-two');
  assert.match(one.scope, /^[a-f0-9]{64}$/);
  assert.notEqual(one.scope, browserA);
  assert.notEqual(one.scope, ownA);
  assert.notEqual(one.scope, two.scope);
  for (const internal of [
    ownA,
    browserA,
    'canonical_owner',
    'account_hash',
    'browser_owner',
  ])
    assert.ok(!JSON.stringify(one).includes(internal));
  assert.equal((await status(browserD, 'account-one')).browserLinked, false);
  assert.equal(
    (await read('profile', profile, browserD, 'account-one')).profile.name,
    'Account one',
  );
  assert.equal(
    (
      await profile.GET(
        request('profile', browserA, 'account-two', 'GET', undefined, {
          'X-Musubi-Account-Scope': one.scope,
        }),
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await profile.PUT(
        request(
          'profile',
          browserA,
          'account-two',
          'PUT',
          { name: 'Must not save', homeCountry: 'IN' },
          { 'X-Musubi-Account-Scope': one.scope },
        ),
      )
    ).status,
    409,
  );
  assert.equal(
    (await read('profile', profile, browserA, 'account-two')).profile.name,
    'Account two',
  );
  const conflict = await status(browserA, 'account-two');
  assert.equal(conflict.browserConflict, true);
  assert.equal(conflict.localProfile, null);
  assert.equal((await connect(browserA, 'account-two')).status, 409);
  assert.equal(
    (await read('profile', profile, browserC, 'account-two')).profile.name,
    'Account two',
  );
});
void test('a canonical collection without its own profile uses the same retained alias profile for self and peer views', async () => {
  seedProfile(ownB, 'Retained B profile', 'IN', { likes: 'Drawing' });
  seedProfile(ownC, 'Peer', 'MX');
  const connection = '1'.repeat(32),
    peerRecord = '2'.repeat(32);
  seedConnection(connection, ownA, ownC);
  seedPerson(peerRecord, ownC, connection);
  await connect();
  await connect(browserB);
  assert.equal(
    (await read('profile', profile, browserB)).profile.name,
    'Retained B profile',
  );
  assert.equal(
    (await status(browserB, 'account-one')).profile.name,
    'Retained B profile',
  );
  const peer = (await read('encounters', people, browserC, null)).encounters[0];
  assert.equal(peer.name, 'Retained B profile');
  assert.equal(peer.likes, 'Drawing');
  assert.equal(peer.country, 'IN');
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM profiles WHERE owner=?').get(ownA).n,
    0,
    'reading an alias never mutates or invents a canonical profile',
  );
});
void test('linked browsers retain all original record IDs, duplicate copies, media and connections, and canonical profile edits project to peers', async () => {
  seedProfile(ownA, 'Canonical', 'JP', {
    bio: 'Current bio',
    likes: 'Books',
    socials: [{ service: 'instagram', username: 'canonical' }],
  });
  seedProfile(ownB, 'Original B', 'IN', { bio: 'Old B bio' });
  seedProfile(ownC, 'Peer', 'MX');
  const aPerson = '1'.repeat(32),
    bPerson = '2'.repeat(32),
    cPersonA = '3'.repeat(32),
    cPersonB = '4'.repeat(32),
    connectionA = '5'.repeat(32),
    connectionB = '6'.repeat(32),
    giftA = '7'.repeat(32),
    giftB = '8'.repeat(32),
    source = '9'.repeat(32),
    copyA = '0'.repeat(32),
    copyB = 'a'.repeat(32);
  seedConnection(connectionA, ownA, ownC);
  seedConnection(connectionB, ownB, ownC);
  seedPerson(aPerson, ownA, connectionA, 'Peer', 'PRIVATE A NOTE');
  seedPerson(bPerson, ownB, connectionB, 'Peer', 'PRIVATE B NOTE');
  seedPerson(cPersonA, ownC, connectionA, 'A', 'PEER NOTE A');
  seedPerson(cPersonB, ownC, connectionB, 'B', 'PEER NOTE B');
  seedGift(giftA, ownA, aPerson);
  seedGift(giftB, ownB, bPerson);
  seedGift(source, ownC);
  seedReceived(copyA, ownA, source, ownC);
  seedReceived(copyB, ownB, source, ownC);
  const cCopy = 'b'.repeat(32);
  seedReceived(cCopy, ownC, giftB, ownB);
  await connect();
  await connect(browserB);
  assert.deepEqual(
    new Set(JSON.parse(await ownerScope(ownA))),
    new Set([ownA, ownB]),
  );
  assert.equal(await canonicalOwner(ownB), ownA);
  assert.equal(
    db.prepare('SELECT owner FROM shared_gifts WHERE id=?').get(giftB).owner,
    ownB,
    'no physical owner migration',
  );
  assert.equal((await read('gifts', gifts, browserB)).gifts.length, 2);
  assert.deepEqual(
    new Set(
      (await read('received', received, browserB)).gifts.map(
        (value) => value.id,
      ),
    ),
    new Set([copyA, copyB]),
  );
  for (const id of [copyA, copyB])
    assert.equal(
      (
        await saved.GET(
          request('received/' + id, browserB, 'account-one'),
          context(id),
        )
      ).status,
      200,
    );
  assert.equal(
    (
      await gift.GET(
        request('gifts/' + giftB, undefined, undefined),
        context(giftB),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await gift.GET(
        new Request('https://musubi.test/api/gifts/' + giftB + '?media=image'),
        context(giftB),
      )
    ).status,
    200,
  );
  const contacts = (await read('encounters', people, browserB)).encounters;
  assert.equal(contacts.length, 2);
  assert.deepEqual(
    new Set(contacts.map((value) => value.notes)),
    new Set(['PRIVATE A NOTE', 'PRIVATE B NOTE']),
  );
  const personalHistory = await (
    await history.GET(
      request('encounters/' + bPerson + '/gifts', browserB, 'account-one'),
      context(bPerson),
    )
  ).json();
  assert.equal(personalHistory.created[0].id, giftB);
  assert.equal(personalHistory.received.length, 2);
  const updated = await profile.PUT(
    request('profile', browserB, 'account-one', 'PUT', {
      name: 'Canonical updated',
      homeCountry: 'JP',
      likes: 'Music',
      socials: [],
    }),
  );
  assert.equal(updated.status, 200);
  assert.equal(
    JSON.parse(
      db.prepare('SELECT metadata FROM profiles WHERE owner=?').get(ownB)
        .metadata,
    ).name,
    'Original B',
  );
  const peerContacts = (await read('encounters', people, browserC, null))
    .encounters;
  assert.equal(peerContacts.length, 2);
  assert.ok(
    peerContacts.every(
      (value) => value.name === 'Canonical updated' && value.likes === 'Music',
    ),
  );
  const peerSender = await (
    await sender.GET(
      request('received/' + cCopy + '/sender', browserC),
      context(cCopy),
    )
  ).json();
  assert.equal(peerSender.profile.name, 'Canonical updated');
  assert.deepEqual(peerSender.profile.socials, []);
  const form = new FormData();
  form.set('id', bPerson);
  form.set('notes', 'Edited private B note');
  form.set('place', 'Updated shared B place');
  assert.equal(
    (
      await people.POST(
        request('encounters', browserB, 'account-one', 'POST', form),
      )
    ).status,
    201,
  );
  assert.equal(
    db.prepare('SELECT notes FROM encounters WHERE id=?').get(aPerson).notes,
    'PRIVATE A NOTE',
  );
  assert.equal(
    db
      .prepare('SELECT place FROM profile_connections WHERE id=?')
      .get(connectionB).place,
    'Updated shared B place',
  );
  assert.equal(
    db
      .prepare('SELECT place FROM profile_connections WHERE id=?')
      .get(connectionA).place,
    'Shared place',
  );
  assert.equal(
    (
      await person.DELETE(
        request('encounters/' + bPerson, browserB, 'account-one', 'DELETE'),
        context(bPerson),
      )
    ).status,
    200,
  );
  assert.equal(
    db.prepare('SELECT encounter FROM shared_gifts WHERE id=?').get(giftB)
      .encounter,
    null,
  );
  assert.ok(db.prepare('SELECT id FROM encounters WHERE id=?').get(aPerson));
});
void test('old cross-browser self gifts remain saved while a new own link cannot create another receipt', async () => {
  seedProfile(ownA, 'Person');
  seedProfile(ownB, 'Other browser');
  const source = '1'.repeat(32),
    copy = '2'.repeat(32),
    fresh = '3'.repeat(32);
  seedGift(source, ownA);
  seedGift(fresh, ownB);
  seedReceived(copy, ownB, source, ownA);
  await connect();
  await connect(browserB);
  const reopened = await received.POST(
    request('received', browserB, 'account-one', 'POST', { giftId: source }),
  );
  assert.equal((await reopened.json()).id, copy);
  assert.equal((await read('received', received, browserB)).gifts[0].id, copy);
  const own = await received.POST(
    request('received', browserA, 'account-one', 'POST', { giftId: fresh }),
  );
  assert.equal((await own.json()).ownGift, true);
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM received_gifts').get().n,
    1,
  );
});
void test('new claims use the canonical owner, reuse an old connection, preserve late anonymous writes, and private ID authorization follows group membership', async () => {
  seedProfile(ownA, 'Person');
  seedProfile(ownB, 'Old B');
  seedProfile(ownC, 'Peer', 'MX');
  const connection = '1'.repeat(32),
    oldPerson = '2'.repeat(32),
    peerPerson = '3'.repeat(32),
    source = '4'.repeat(32);
  seedConnection(connection, ownB, ownC);
  seedPerson(oldPerson, ownB, connection);
  seedPerson(peerPerson, ownC, connection);
  const metadata = seedGift(source, ownC);
  await connect();
  await connect(browserB);
  const claimed = await received.POST(
    request('received', browserD, 'account-one', 'POST', { giftId: source }),
  );
  assert.equal(claimed.status, 201);
  const value = await claimed.json();
  assert.equal(
    db.prepare('SELECT owner FROM received_gifts WHERE id=?').get(value.id)
      .owner,
    ownA,
  );
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM profile_connections').get().n,
    1,
  );
  assert.equal(
    db
      .prepare('SELECT count(*) AS n FROM encounters WHERE owner IN (?,?)')
      .get(ownA, ownB).n,
    1,
  );
  const again = await received.POST(
    request('received', browserB, 'account-one', 'POST', { giftId: source }),
  );
  assert.equal((await again.json()).id, value.id);
  const late = '5'.repeat(32);
  seedGift(late, ownB, oldPerson);
  assert.ok(
    (await read('gifts', gifts, browserD)).gifts.some(
      (value) => value.id === late,
    ),
    'old-owner writes that finish after connecting remain visible',
  );
  assert.equal(
    (
      await saved.GET(
        request('received/' + value.id, browserC),
        context(value.id),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await saved.DELETE(
        request('received/' + value.id, browserB, 'account-one', 'DELETE'),
        context(value.id),
      )
    ).status,
    200,
  );
  assert.ok(db.prepare('SELECT id FROM shared_gifts WHERE id=?').get(source));
  assert.equal(metadata.design.meaning, 'Friendship');
});
