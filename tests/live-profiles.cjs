/* oxlint-disable typescript/no-require-imports -- Exercise real routes/auth and migrations against isolated SQLite. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = process.cwd();
const environment = {};
// Keep all production validation/auth code. Only Cloudflare's platform binding is replaced.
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
// oxlint-disable-next-line typescript/no-deprecated -- Test-only TypeScript loader with mocked Cloudflare bindings.
require.extensions['.ts'] = function (module, filename) {
  module._compile(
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
const profile = require(path.join(root, 'app/api/profile/route.ts'));
const received = require(path.join(root, 'app/api/received/route.ts'));
const publicGiftRoute = require(path.join(root, 'app/api/gifts/[id]/route.ts'));
const encounters = require(path.join(root, 'app/api/encounters/route.ts'));
const encounter = require(path.join(root, 'app/api/encounters/[id]/route.ts'));
const giftSender = require(
  path.join(root, 'app/api/received/[id]/sender/route.ts'),
);
const {
  isCompleteOwnProfile,
  normalizeOwnProfile,
  safeOwnProfile,
  REQUIRE_HOME_COUNTRY,
} = require(path.join(root, 'lib/own-profile.ts'));
const { seedOwnProfile } = require(path.join(root, 'lib/profile-store.ts'));
const alice = 'a'.repeat(64),
  bob = 'b'.repeat(64),
  carol = 'c'.repeat(64);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const params = (id) => ({ params: Promise.resolve({ id }) });
let sql;
function statement(query, values = []) {
  return {
    bind(...args) {
      return statement(query, args);
    },
    async first() {
      return sql.prepare(query).get(...values) || null;
    },
    async all() {
      return { results: sql.prepare(query).all(...values) };
    },
    async run() {
      return { success: true, meta: sql.prepare(query).run(...values) };
    },
  };
}
beforeEach(() => {
  if (sql) sql.close();
  sql = new DatabaseSync(':memory:');
  for (const migration of fs
    .readdirSync('drizzle')
    .filter((file) => file.endsWith('.sql'))
    .sort())
    sql.exec(fs.readFileSync(path.join('drizzle', migration), 'utf8'));
  environment.DB = {
    prepare: (query) => statement(query),
    async batch(items) {
      sql.exec('BEGIN');
      try {
        const result = await Promise.all(items.map((item) => item.run()));
        sql.exec('COMMIT');
        return result;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const objects = new Map();
  environment.GIFTS = {
    async put(key, body, options) {
      objects.set(key, { body, httpMetadata: options?.httpMetadata });
    },
    async get(key) {
      return objects.get(key) || null;
    },
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys])
        objects.delete(key);
    },
  };
});
function request(
  route,
  method = 'GET',
  body,
  token = alice,
  extraHeaders = {},
) {
  return new Request('https://musubi.test/api/' + route, {
    method,
    headers: {
      Origin: 'https://musubi.test',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...extraHeaders,
    },
    ...(method === 'GET'
      ? {}
      : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
}
function publicGift(
  sender = alice,
  recipient = {
    name: 'Recipient',
    homeCountry: 'Portugal',
    wish: 'See the sea',
  },
  options = {},
) {
  const id = options.id || '1'.repeat(32);
  const metadata = {
    country: 'japan',
    name: recipient.name,
    giver: 'Sender',
    language: 'ja',
    design: {},
  };
  sql
    .prepare(
      'INSERT INTO shared_gifts (id,owner,encounter,metadata,image,audio,created,recipient_seed,meeting_place) VALUES (?,?,?,?,?,?,?,?,?)',
    )
    .run(
      id,
      hash(sender),
      options.encounter || null,
      JSON.stringify(metadata),
      null,
      null,
      Date.now(),
      JSON.stringify(recipient),
      options.place || 'Kyoto',
    );
  return id;
}
async function receive(id, token = bob, extra = {}) {
  const response = await received.POST(
    request('received', 'POST', { giftId: id, ...extra }, token),
  );
  return { response, value: await response.json() };
}
async function contactList(token) {
  const response = await encounters.GET(
    request('encounters', 'GET', undefined, token),
  );
  assert.equal(response.status, 200);
  return (await response.json()).encounters;
}
async function updateContact(id, token, patch) {
  const data = new FormData();
  data.set('id', id);
  for (const [name, value] of Object.entries(patch)) data.set(name, value);
  return encounters.POST(request('encounters', 'POST', data, token));
}
async function putProfile(token, value, headers) {
  const response = await profile.PUT(
    request('profile', 'PUT', value, token, headers),
  );
  return { response, value: await response.json() };
}
function count(table) {
  return sql.prepare('SELECT count(*) AS n FROM ' + table).get().n;
}

void test('first receipt seeds once; repeated and simultaneous claims keep one saved gift and one pair of contacts', async () => {
  const id = publicGift();
  const first = await receive(id);
  assert.equal(first.response.status, 201);
  assert.equal(first.value.profileSeeded, true);
  assert.deepEqual(first.value.profile, {
    name: 'Recipient',
    homeCountry: 'PT',
    socials: [],
  });
  const repeats = await Promise.all([receive(id), receive(id), receive(id)]);
  for (const result of repeats) {
    assert.equal(result.response.status, 200);
    assert.equal(result.value.id, first.value.id);
    assert.equal(result.value.profileSeeded, false);
    assert.deepEqual(result.value.profile, first.value.profile);
  }
  assert.equal(count('received_gifts'), 1);
  assert.equal(count('profile_connections'), 1);
  assert.equal(count('encounters'), 2);
  const text = JSON.stringify(first.value);
  assert.ok(!text.includes(hash(alice)) && !text.includes(hash(bob)));
  assert.ok(!text.includes('owner'));
});

void test('concurrent first receipt is idempotent and only one response reports seeding', async () => {
  const id = publicGift();
  const claims = await Promise.all([receive(id), receive(id)]);
  assert.ok(claims.every((result) => result.response.ok));
  assert.equal(claims[0].value.id, claims[1].value.id);
  assert.equal(claims.filter((result) => result.value.profileSeeded).length, 1);
  assert.equal(count('received_gifts'), 1);
  assert.equal(count('profile_connections'), 1);
  assert.equal(count('encounters'), 2);
});

void test('existing profiles, including intentionally cleared optional fields, never inherit gift seed data', async () => {
  const saved = await putProfile(bob, {
    name: 'My name',
    homeCountry: 'US',
    bio: '',
    wish: '',
    avatar: '',
    socials: [],
  });
  assert.equal(saved.response.status, 200);
  const id = publicGift();
  const claim = await receive(id);
  assert.equal(claim.value.profileSeeded, false);
  assert.deepEqual(claim.value.profile, saved.value.profile);
  const later = publicGift(
    carol,
    { name: 'Another seed', homeCountry: 'IN', wish: 'Do not inherit' },
    { id: '2'.repeat(32) },
  );
  assert.deepEqual((await receive(later)).value.profile, saved.value.profile);
  assert.equal((await contactList(alice))[0].name, 'My name');
  assert.equal((await contactList(alice))[0].wish, '');
});

void test('own links never seed or create a receipt or contact, and missing capability cannot bind identities', async () => {
  const id = publicGift();
  const own = await receive(id, alice);
  assert.equal(own.value.ownGift, true);
  assert.equal(own.value.profile, null);
  assert.equal(own.value.profileSeeded, false);
  assert.equal(count('profiles'), 0);
  assert.equal(count('received_gifts'), 0);
  assert.equal(count('encounters'), 0);
  assert.equal((await receive('f'.repeat(32))).response.status, 404);
  assert.equal(count('profile_connections'), 0);
});

void test('profile endpoints require the authenticated owner; forged owner identities cannot choose another profile', async () => {
  assert.equal(
    (await profile.GET(request('profile', 'GET', undefined, null))).status,
    401,
  );
  assert.equal(
    (await putProfile(null, { name: 'No access', homeCountry: 'JP' })).response
      .status,
    401,
  );
  assert.equal(
    (
      await putProfile(alice, {
        name: 'Forged',
        homeCountry: 'JP',
        owner: hash(bob),
      })
    ).response.status,
    400,
  );
  assert.equal(count('profiles'), 0);
  const saved = await putProfile(alice, { name: 'Alice', homeCountry: 'JP' });
  assert.equal(saved.response.status, 200);
  assert.equal(
    sql.prepare('SELECT owner FROM profiles').get().owner,
    hash(alice),
  );
  const other = await profile.GET(request('profile', 'GET', undefined, bob));
  assert.deepEqual(await other.json(), { profile: null });
  const id = publicGift();
  const claim = await receive(id, bob, {
    owner: hash(carol),
    peerOwner: hash(carol),
  });
  assert.equal(claim.response.status, 201);
  assert.equal(
    sql
      .prepare('SELECT count(*) AS n FROM profiles WHERE owner=?')
      .get(hash(carol)).n,
    0,
  );
  assert.equal(
    sql.prepare('SELECT owner FROM received_gifts').get().owner,
    hash(bob),
  );
});

void test('profile edits immediately project into the other contact; cleared photo/bio/wish/SNS do not resurrect old values', async () => {
  const id = publicGift();
  await receive(id);
  await putProfile(bob, {
    name: 'Changed',
    homeCountry: 'Mexico',
    bio: 'Hello',
    wish: 'Music',
    socials: [{ service: 'instagram', username: 'changed.music' }],
  });
  const projected = (await contactList(alice))[0];
  assert.equal(projected.linked, true);
  assert.equal(projected.name, 'Changed');
  assert.equal(projected.country, 'MX');
  assert.equal(projected.bio, 'Hello');
  assert.equal(projected.wish, 'Music');
  assert.deepEqual(projected.socials, [
    { service: 'instagram', username: 'changed.music' },
  ]);
  sql
    .prepare('UPDATE encounters SET photo=?,likes=?,wish=? WHERE id=?')
    .run('old/photo', 'old likes', 'old wish', projected.id);
  await putProfile(bob, {
    name: 'Changed',
    homeCountry: 'MX',
    bio: '',
    wish: '',
    avatar: '',
    socials: [],
  });
  const cleared = (await contactList(alice))[0];
  assert.equal(cleared.photo, false);
  assert.equal(cleared.avatar, undefined);
  assert.equal(cleared.bio, undefined);
  assert.equal(cleared.wish, '');
  assert.equal(cleared.likes, '');
  assert.deepEqual(cleared.socials, []);
  assert.equal(
    (
      await encounter.GET(
        request('encounters/' + cleared.id, 'GET', undefined, alice),
        params(cleared.id),
      )
    ).status,
    404,
  );
  const json = JSON.stringify(cleared);
  assert.ok(
    !json.includes('owner') &&
      !json.includes(hash(alice)) &&
      !json.includes(hash(bob)) &&
      !json.includes('connection_id'),
  );
});

void test('two separate owners with the same display name keep distinct profiles, SNS, contacts and shared places', async () => {
  await putProfile(alice, { name: 'Creator', homeCountry: 'JP' });
  await putProfile(bob, {
    name: 'Sam',
    homeCountry: 'MX',
    bio: 'Bob introduction',
    socials: [{ service: 'instagram', username: 'sam.bob' }],
  });
  await putProfile(carol, {
    name: 'Sam',
    homeCountry: 'IN',
    bio: 'Carol introduction',
    socials: [{ service: 'instagram', username: 'sam.carol' }],
  });
  for (const [token, homeCountry, id, place] of [
    [bob, 'MX', '1'.repeat(32), 'Bob place'],
    [carol, 'IN', '2'.repeat(32), 'Carol place'],
  ]) {
    const receipt = await receive(
      publicGift(alice, { name: 'Sam', homeCountry }, { id, place }),
      token,
    );
    assert.equal(receipt.value.profileSeeded, false);
  }
  assert.equal(count('profiles'), 3);
  assert.equal(count('profile_connections'), 2);
  const contacts = await contactList(alice);
  assert.equal(contacts.length, 2);
  assert.ok(contacts.every((person) => person.name === 'Sam'));
  const bobContact = contacts.find((person) => person.country === 'MX');
  const carolContact = contacts.find((person) => person.country === 'IN');
  assert.notEqual(bobContact.id, carolContact.id);
  assert.equal(bobContact.bio, 'Bob introduction');
  assert.equal(carolContact.bio, 'Carol introduction');
  assert.deepEqual(bobContact.socials, [
    { service: 'instagram', username: 'sam.bob' },
  ]);
  assert.deepEqual(carolContact.socials, [
    { service: 'instagram', username: 'sam.carol' },
  ]);
  await putProfile(bob, {
    name: 'Sam',
    homeCountry: 'MX',
    bio: 'Bob updated only',
    socials: [{ service: 'instagram', username: 'sam.bob.updated' }],
  });
  assert.equal(
    (
      await updateContact(bobContact.id, alice, {
        place: 'Only Bob shared place',
        notes: 'PRIVATE NOTE ABOUT BOB',
      })
    ).status,
    201,
  );
  const updated = await contactList(alice);
  const nextBob = updated.find((person) => person.id === bobContact.id);
  const nextCarol = updated.find((person) => person.id === carolContact.id);
  assert.equal(nextBob.bio, 'Bob updated only');
  assert.equal(nextBob.place, 'Only Bob shared place');
  assert.equal(nextBob.notes, 'PRIVATE NOTE ABOUT BOB');
  assert.equal(nextCarol.bio, 'Carol introduction');
  assert.equal(nextCarol.place, 'Carol place');
  assert.equal(nextCarol.notes, '');
  assert.deepEqual(nextBob.socials, [
    { service: 'instagram', username: 'sam.bob.updated' },
  ]);
  assert.deepEqual(nextCarol.socials, [
    { service: 'instagram', username: 'sam.carol' },
  ]);
  for (const [token, sourceId, bio, username] of [
    [bob, '3'.repeat(32), 'Bob updated only', 'sam.bob.updated'],
    [carol, '4'.repeat(32), 'Carol introduction', 'sam.carol'],
  ]) {
    const receipt = await receive(
      publicGift(
        token,
        { name: 'Creator', homeCountry: 'JP' },
        { id: sourceId },
      ),
      alice,
    );
    const response = await giftSender.GET(
      request(
        'received/' + receipt.value.id + '/sender',
        'GET',
        undefined,
        alice,
      ),
      params(receipt.value.id),
    );
    assert.equal(response.status, 200);
    const sender = (await response.json()).profile;
    assert.equal(sender.name, 'Sam');
    assert.equal(sender.bio, bio);
    assert.deepEqual(sender.socials, [{ service: 'instagram', username }]);
  }
  assert.equal((await contactList(alice)).length, 2);
  assert.equal(count('profile_connections'), 2);
  assert.equal(count('profiles'), 3);
});

void test('notes stay private; both participants update the shared place; notes-only writes preserve concurrent place edits', async () => {
  const id = publicGift();
  await receive(id);
  const sender = (await contactList(alice))[0],
    recipient = (await contactList(bob))[0];
  assert.equal(
    (
      await updateContact(sender.id, alice, {
        notes: 'My private memory',
        place: 'Tokyo',
      })
    ).status,
    201,
  );
  const after = (await contactList(bob))[0];
  assert.equal(after.place, 'Tokyo');
  assert.equal(after.notes, '');
  assert.equal(
    (
      await updateContact(recipient.id, bob, {
        notes: 'Their private memory',
        place: 'Osaka',
      })
    ).status,
    201,
  );
  assert.equal(
    (await updateContact(sender.id, alice, { notes: 'Edited privately' }))
      .status,
    201,
  );
  const [a, b] = await Promise.all([contactList(alice), contactList(bob)]);
  assert.equal(a[0].place, 'Osaka');
  assert.equal(b[0].place, 'Osaka');
  assert.equal(a[0].notes, 'Edited privately');
  assert.equal(b[0].notes, 'Their private memory');
  assert.ok(!JSON.stringify(a).includes('Their private memory'));
  assert.ok(!JSON.stringify(b).includes('Edited privately'));
  assert.equal(
    (await updateContact(sender.id, bob, { notes: 'Forged', place: 'Forged' }))
      .status,
    404,
  );
  assert.equal(
    (
      await updateContact(sender.id, alice, {
        name: 'Cannot change peer',
        country: 'IN',
        bio: 'Cannot change bio',
        wish: 'Cannot change wish',
      })
    ).status,
    201,
  );
  assert.equal((await contactList(alice))[0].name, 'Recipient');
  assert.equal((await contactList(alice))[0].place, 'Osaka');
});

void test('conditional migration never overwrites a profile seeded after an earlier empty GET', async () => {
  assert.deepEqual(
    await (await profile.GET(request('profile', 'GET', undefined, bob))).json(),
    { profile: null },
  );
  const id = publicGift();
  const claim = await receive(id);
  const migration = await putProfile(
    bob,
    { name: 'Stale local profile', homeCountry: 'US', bio: 'Stale' },
    { 'If-None-Match': '*' },
  );
  assert.equal(migration.response.status, 200);
  assert.deepEqual(migration.value.profile, claim.value.profile);
  const explicit = await putProfile(bob, {
    name: 'Chosen name',
    homeCountry: 'US',
  });
  assert.equal(explicit.value.profile.name, 'Chosen name');
  const empty = await putProfile(
    carol,
    { name: 'Migrated', homeCountry: 'IN' },
    { 'If-None-Match': '*' },
  );
  assert.equal(empty.value.profile.name, 'Migrated');
});

void test('registration requires name and Intl country, while an incomplete receipt seed remains editable', async () => {
  assert.equal(
    (await putProfile(bob, { name: '  ', homeCountry: 'US' })).response.status,
    400,
  );
  assert.equal(
    (await putProfile(bob, { name: 'Valid' })).response.status,
    REQUIRE_HOME_COUNTRY ? 400 : 200,
  );
  assert.equal(isCompleteOwnProfile({ name: 'Valid' }), !REQUIRE_HOME_COUNTRY);
  assert.equal(
    isCompleteOwnProfile({ name: 'Valid', homeCountry: 'Japan' }),
    true,
  );
  assert.equal(isCompleteOwnProfile({ name: '', homeCountry: 'JP' }), false);
  assert.equal(
    (await putProfile(bob, { name: 'Valid', homeCountry: 'Invented country' }))
      .response.status,
    400,
  );
  const seeded = await seedOwnProfile(hash(carol), {
    name: 'Seeded without country',
  });
  assert.equal(seeded.profile.name, 'Seeded without country');
  assert.equal(isCompleteOwnProfile(seeded.profile), !REQUIRE_HOME_COUNTRY);
  const edited = await putProfile(carol, {
    name: seeded.profile.name,
    homeCountry: 'JP',
  });
  assert.equal(edited.response.status, 200);
});

void test('retry after source revocation keeps the existing saved gift and canonical profile', async () => {
  const id = publicGift();
  const first = await receive(id);
  sql.prepare('DELETE FROM shared_gifts WHERE id=?').run(id);
  const retry = await receive(id);
  assert.equal(retry.response.status, 200);
  assert.equal(retry.value.id, first.value.id);
  assert.deepEqual(retry.value.profile, first.value.profile);
  assert.equal(retry.value.profileSeeded, false);
  assert.equal(count('encounters'), 2);
});

void test('public gift metadata omits private profile seeds, meeting place, and all owner identifiers', async () => {
  const id = publicGift(
    alice,
    { name: 'Recipient', homeCountry: 'PT', wish: 'A private seed wish' },
    { place: 'Private meeting place' },
  );
  const response = await publicGiftRoute.GET(
    request('gifts/' + id, 'GET', undefined, null),
    params(id),
  );
  assert.equal(response.status, 200);
  const value = await response.json();
  const serialized = JSON.stringify(value);
  assert.equal(value.name, 'Recipient');
  for (const privateValue of [
    'A private seed wish',
    'Private meeting place',
    'recipient_seed',
    'meeting_place',
    hash(alice),
    'owner',
  ])
    assert.ok(!serialized.includes(privateValue));
});

void test('profile updates reject unbounded text, arbitrary photo URLs, invalid social links, and cross-origin writes', async () => {
  for (const patch of [
    { name: 'a'.repeat(61) },
    { wish: 'w'.repeat(151) },
    { bio: 'b'.repeat(301) },
    { avatar: 'https://example.test/photo.jpg' },
    { socials: [{ service: 'instagram', username: 'javascript:bad' }] },
  ]) {
    const result = await putProfile(bob, {
      name: 'Valid',
      homeCountry: 'US',
      ...patch,
    });
    assert.equal(result.response.status, 400);
    assert.equal(count('profiles'), 0);
  }
  const blocked = await putProfile(
    bob,
    { name: 'Valid', homeCountry: 'US' },
    { Origin: 'https://other.test' },
  );
  assert.equal(blocked.response.status, 403);
  assert.equal(count('profiles'), 0);
});

void test('optional profile preferences normalize independently from introduction and reject invalid data without damaging other legacy fields', () => {
  const base = { name: 'Alex', homeCountry: 'JP', bio: 'An introduction' };
  for (const likes of [undefined, null, '', '   ']) {
    const normalized = normalizeOwnProfile({ ...base, likes });
    assert.equal(normalized.likes, undefined);
    assert.equal(normalized.bio, base.bio);
  }
  assert.equal(
    normalizeOwnProfile({ ...base, likes: '  Cycling and 海  ' }).likes,
    'Cycling and 海',
  );
  assert.equal(
    normalizeOwnProfile({ ...base, likes: '旅'.repeat(150) }).likes.length,
    150,
  );
  for (const likes of [123, {}, [], 'x'.repeat(151), 'bad\u0000text']) {
    assert.throws(() => normalizeOwnProfile({ ...base, likes }));
    const safe = safeOwnProfile({ ...base, likes });
    assert.equal(safe.name, 'Alex');
    assert.equal(safe.bio, base.bio);
    assert.equal(safe.likes, undefined);
  }
  assert.equal(
    safeOwnProfile(base).likes,
    undefined,
    'self-introduction is never substituted for preferences',
  );
  const legacy = safeOwnProfile({ name: 'Alex', likes: '  Cooking  ' });
  assert.equal(legacy.likes, 'Cooking');
  assert.equal(
    legacy.bio,
    undefined,
    'preferences never become an introduction',
  );
});

void test('gift input preferences never seed a new profile; later personal profile edits still project live and clear independently', async () => {
  const source = publicGift(alice, {
    name: 'Recipient',
    homeCountry: 'PT',
    likes: 'Cycling',
    wish: '',
  });
  const first = await receive(source);
  assert.equal(first.value.profileSeeded, true);
  assert.equal(first.value.profile.likes, undefined);
  assert.equal((await contactList(alice))[0].likes, '');
  assert.equal(first.value.profile.bio, undefined);
  const saved = await putProfile(bob, {
    name: 'Recipient',
    homeCountry: 'PT',
    likes: 'Music',
    bio: 'My introduction',
  });
  assert.equal(saved.response.status, 200);
  let peer = (await contactList(alice))[0];
  assert.equal(peer.likes, 'Music');
  assert.equal(peer.bio, 'My introduction');
  await updateContact(peer.id, alice, {
    likes: 'Forged local preference',
    notes: 'Only my private memo changes',
  });
  peer = (await contactList(alice))[0];
  assert.equal(peer.likes, 'Music');
  assert.equal(peer.notes, 'Only my private memo changes');
  sql
    .prepare('UPDATE encounters SET likes=? WHERE id=?')
    .run('Stale contact preferences', peer.id);
  await putProfile(bob, {
    name: 'Recipient',
    homeCountry: 'PT',
    likes: '',
    bio: 'My introduction',
  });
  const later = publicGift(
    carol,
    { name: 'Other seed', homeCountry: 'IN', likes: 'Do not inherit' },
    { id: '2'.repeat(32) },
  );
  const claim = await receive(later);
  assert.equal(claim.value.profileSeeded, false);
  assert.equal(claim.value.profile.likes, undefined);
  assert.equal(claim.value.profile.bio, 'My introduction');
  assert.equal((await contactList(alice))[0].likes, '');
  assert.equal((await receive(source)).value.profile.likes, undefined);
});

void test('partial legacy recipient seeds leave preferences absent and do not copy the giver introduction', async () => {
  await putProfile(alice, {
    name: 'Sender',
    homeCountry: 'JP',
    bio: 'I like painting',
    likes: 'Coffee',
  });
  const source = publicGift(alice, { name: 'Recipient' });
  const received = await receive(source);
  assert.equal(received.value.profile.name, 'Recipient');
  assert.equal(received.value.profile.likes, undefined);
  assert.equal(received.value.profile.bio, undefined);
  assert.equal(
    isCompleteOwnProfile(received.value.profile),
    !REQUIRE_HOME_COUNTRY,
  );
  assert.equal((await contactList(bob))[0].likes, 'Coffee');
  assert.equal((await contactList(bob))[0].bio, 'I like painting');
});

void test('new gift links seed only recipient name and country while keeping artwork, spoken language and meeting place separate', async () => {
  const giftsRoute = require(path.join(root, 'app/api/gifts/route.ts'));
  const input = {
    country: 'japan',
    name: 'Recipient',
    likes: 'PRIVATE RECIPIENT PREFERENCE',
    spokenLanguage: 'ar-SA',
    meetingPlace: 'Exchange QA',
    giver: 'Sender',
    giverLikes: '',
    wish: '',
    recipientCountry: 'Portugal',
    language: 'en',
  };
  const design = {
    title: 'Recipient',
    subtitle: '',
    recipientStory: '',
    giverStory: '',
    artPrompt: 'Private artwork directions',
    kanji: '亜玲',
    reading: 'あれい',
    meaning: '',
    nickname: '',
    lyrics: '',
    colors: ['#123456', '#654321', '#abcdef'],
  };
  const form = new FormData();
  form.set('gift', JSON.stringify({ input, design }));
  form.set(
    'image',
    new Blob(
      [
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=',
          'base64',
        ),
      ],
      { type: 'image/png' },
    ),
    'art.png',
  );
  const made = await giftsRoute.POST(request('gifts', 'POST', form));
  assert.equal(made.status, 201, await made.clone().text());
  const id = (await made.json()).id;
  const stored = sql
    .prepare('SELECT recipient_seed FROM shared_gifts WHERE id=?')
    .get(id);
  assert.deepEqual(JSON.parse(stored.recipient_seed), {
    name: input.name,
    homeCountry: 'PT',
  });
  const publicResponse = await publicGiftRoute.GET(
    request('gifts/' + id),
    params(id),
  );
  assert.equal(publicResponse.status, 200);
  const publicGift = await publicResponse.json();
  assert.ok(!JSON.stringify(publicGift).includes(input.likes));
  assert.equal(publicGift.spokenLanguage, 'ar-SA');
  assert.equal(publicGift.design.kanji, design.kanji);
  const claim = await receive(id);
  assert.deepEqual(claim.value.profile, {
    name: input.name,
    homeCountry: 'PT',
    socials: [],
  });
  assert.equal(claim.value.recipientSpokenLanguage, 'ar-SA');
  assert.equal((await contactList(alice))[0].place, input.meetingPlace);
  assert.equal((await contactList(bob))[0].place, input.meetingPlace);
});

void test('old links may carry full recipient inputs, but first registration inherits only name and country', async () => {
  const source = publicGift(alice, {
    name: 'Legacy recipient',
    homeCountry: 'Mexico',
    likes: 'Do not register these interests',
    wish: 'Do not register this wish',
    bio: 'Do not register this introduction',
    avatar: 'https://example.test/portrait.jpg',
    socials: [{ service: 'instagram', username: 'do.not.register' }],
    spokenLanguage: 'ja-JP',
  });
  const first = await receive(source);
  assert.equal(first.response.status, 201);
  assert.deepEqual(first.value.profile, {
    name: 'Legacy recipient',
    homeCountry: 'MX',
    socials: [],
  });
  assert.equal(isCompleteOwnProfile(first.value.profile), true);
  const metadata = JSON.parse(
    sql
      .prepare('SELECT metadata FROM received_gifts WHERE id=?')
      .get(first.value.id).metadata,
  );
  assert.equal(metadata.name, 'Legacy recipient');
  assert.equal(metadata.giver, 'Sender');
  const contact = (await contactList(alice))[0];
  assert.equal(contact.name, 'Legacy recipient');
  assert.equal(contact.country, 'MX');
  assert.equal(contact.likes, '');
  assert.equal(contact.wish, '');
  assert.equal(contact.bio, undefined);
  assert.equal(contact.avatar, undefined);
  const own = await putProfile(bob, {
    name: 'My chosen name',
    homeCountry: 'IN',
    likes: 'My interests',
    wish: 'My wish',
    bio: 'My introduction',
    socials: [{ service: 'instagram', username: 'my.profile' }],
  });
  const again = await receive(source);
  assert.equal(again.value.profileSeeded, false);
  assert.deepEqual(again.value.profile, own.value.profile);
});
void test('a legacy gift without a usable country keeps its name and follows this app’s country-registration rule', async () => {
  for (const [index, homeCountry] of [
    undefined,
    '',
    'not a recognized country',
  ].entries()) {
    const source = publicGift(
      alice,
      { name: 'Legacy name', homeCountry, likes: 'Ignored', wish: 'Ignored' },
      { id: String(index + 4).repeat(32) },
    );
    const token = [bob, carol, 'd'.repeat(64)][index];
    const claim = await receive(source, token);
    assert.equal(claim.response.status, 201);
    assert.deepEqual(claim.value.profile, { name: 'Legacy name', socials: [] });
    assert.equal(
      isCompleteOwnProfile(claim.value.profile),
      !REQUIRE_HOME_COUNTRY,
    );
    const unchanged = await receive(source, token);
    assert.equal(unchanged.value.profileSeeded, false);
    assert.deepEqual(unchanged.value.profile, claim.value.profile);
    const missing = await putProfile(token, { name: 'Legacy name' });
    assert.equal(missing.response.status, REQUIRE_HOME_COUNTRY ? 400 : 200);
    const completed = await putProfile(token, {
      name: 'Legacy name',
      homeCountry: 'JP',
    });
    assert.equal(completed.response.status, 200);
    assert.equal(isCompleteOwnProfile(completed.value.profile), true);
    assert.deepEqual(
      (await receive(source, token)).value.profile,
      completed.value.profile,
    );
  }
});
