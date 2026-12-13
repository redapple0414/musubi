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
const received = require(path.join(root, 'app/api/received/route.ts'));
const alice = 'a'.repeat(64),
  bob = 'b'.repeat(64);
const hash = (value) => createHash('sha256').update(value).digest('hex');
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

const history = require(
  path.join(root, 'app/api/encounters/[id]/gifts/route.ts'),
);
const { encounterCreatedGifts } = require(
  path.join(root, 'lib/encounter-gifts.ts'),
);
const carol = 'c'.repeat(64);
const encounterId = '1'.repeat(32),
  otherEncounter = '2'.repeat(32),
  manualEncounter = '3'.repeat(32);
function gift(id, ownerToken, encounter = null, name = 'Sam') {
  const metadata = {
    country: 'japan',
    giftType: 'kanji',
    name,
    giver: 'Sam',
    design: { title: 'Gift ' + id.slice(0, 1), artPrompt: 'PRIVATE_PROMPT' },
    notes: 'PRIVATE_NOTE',
    recipientSpokenLanguage: 'PRIVATE_HINT',
  };
  sql
    .prepare(
      'INSERT INTO shared_gifts (id,owner,encounter,metadata,image,audio,created,recipient_seed) VALUES (?,?,?,?,?,?,?,?)',
    )
    .run(
      id,
      hash(ownerToken),
      encounter,
      JSON.stringify(metadata),
      null,
      null,
      10,
      JSON.stringify({ name, homeCountry: 'MX' }),
    );
  return id;
}
function connection(peer, person, id) {
  const owners = [hash(alice), hash(peer)].sort((a, b) => a.localeCompare(b));
  sql
    .prepare(
      'INSERT INTO profile_connections (id,owner_a,owner_b,place,created,updated) VALUES (?,?,?,?,?,?)',
    )
    .run(id, ...owners, 'Shared place', 1, 1);
  sql
    .prepare(
      'INSERT INTO encounters (id,owner,name,country,place,likes,notes,photo,connection_id,created) VALUES (?,?,?,?,?,?,?,?,?,?)',
    )
    .run(
      person,
      hash(alice),
      'Sam',
      'MX',
      'Private place',
      '',
      'PRIVATE_PERSON_NOTE',
      null,
      id,
      1,
    );
}
function receipt(id, source, peer, persisted = true) {
  sql
    .prepare(
      'INSERT INTO received_gifts (id,owner,source,sender_owner,metadata,image,audio,created) VALUES (?,?,?,?,?,?,?,?)',
    )
    .run(
      id,
      hash(alice),
      source,
      persisted ? hash(peer) : null,
      JSON.stringify({
        country: 'japan',
        giftType: 'kanji',
        name: 'Me',
        giver: 'Sam',
        design: { title: 'Received gift' },
        privateSeed: 'PRIVATE_RECIPIENT',
      }),
      null,
      null,
      20,
    );
}
async function get(person = encounterId, token = alice) {
  const response = await history.GET(
    request('encounters/' + person + '/gifts', 'GET', undefined, token),
    { params: Promise.resolve({ id: person }) },
  );
  return { response, value: await response.json() };
}
void test('person gift history is authenticated and uses the owned encounter and stable peer, never matching names', async () => {
  connection(bob, encounterId, 'a'.repeat(32));
  connection(carol, otherEncounter, 'b'.repeat(32));
  sql
    .prepare(
      'INSERT INTO encounters (id,owner,name,country,place,likes,notes,created) VALUES (?,?,?,?,?,?,?,?)',
    )
    .run(manualEncounter, hash(alice), 'Sam', '', '', '', '', 1);
  const first = gift('4'.repeat(32), alice, encounterId),
    other = gift('5'.repeat(32), alice, otherEncounter);
  gift('6'.repeat(32), carol, encounterId);
  const source = gift('7'.repeat(32), bob),
    legacy = gift('8'.repeat(32), bob),
    sameNameOther = gift('9'.repeat(32), carol);
  receipt('a'.repeat(32), source, bob);
  receipt('b'.repeat(32), legacy, bob, false);
  receipt('c'.repeat(32), sameNameOther, carol);
  receipt('d'.repeat(32), 'e'.repeat(32), bob, false);
  const result = await get();
  assert.equal(result.response.status, 200);
  assert.equal(
    result.response.headers.get('Cache-Control'),
    'private, no-store',
  );
  assert.deepEqual(
    result.value.created.map((item) => item.id),
    [first],
  );
  assert.deepEqual(result.value.received.map((item) => item.id).sort(), [
    'a'.repeat(32),
    'b'.repeat(32),
  ]);
  const serialized = JSON.stringify(result.value);
  for (const secret of [
    hash(alice),
    hash(bob),
    hash(carol),
    'PRIVATE_',
    'peer_owner',
    'sender_owner',
    'connection_id',
    other,
  ])
    assert.equal(serialized.includes(secret), false, secret);
  assert.equal((await get(encounterId, carol)).response.status, 404);
  assert.equal((await get(encounterId, null)).response.status, 401);
  assert.equal((await get('f'.repeat(32))).response.status, 404);
  assert.deepEqual((await get(manualEncounter)).value.received, []);
  sql.prepare('DELETE FROM shared_gifts WHERE id=?').run(source);
  assert.ok(
    (await get()).value.received.some((item) => item.id === 'a'.repeat(32)),
    'new private copies retain their proven sender after source revocation',
  );
});
void test('local created gifts use encounter IDs, keep unshared artwork, deduplicate shared IDs and never infer a same-name association', () => {
  const image = new Blob(['image'], { type: 'image/png' });
  const local = (id, encounterId, sharedId, created) => ({
    id,
    encounterId,
    sharedId,
    created,
    input: { country: 'japan', giftType: 'kanji', name: 'Sam' },
    design: { title: 'A personal gift' },
    image,
  });
  const owned = [
    {
      id: '4'.repeat(32),
      encounter: encounterId,
      title: 'Cloud',
      country: 'japan',
      created: 1,
      image: true,
    },
    {
      id: '5'.repeat(32),
      encounter: otherEncounter,
      title: 'Same name',
      country: 'japan',
      created: 9,
      image: true,
    },
  ];
  const result = encounterCreatedGifts(
    encounterId,
    [
      local('local-1', encounterId, '4'.repeat(32), 4),
      local('duplicate', encounterId, '4'.repeat(32), 2),
      local('unshared', encounterId, undefined, 6),
      local('wrong-person', otherEncounter, undefined, 8),
    ],
    owned,
  );
  assert.deepEqual(
    result.map((item) => item.id),
    ['unshared', 'local-1'],
  );
  assert.equal(result[0].localImage, image);
  assert.equal(result[1].sharedId, '4'.repeat(32));
  const legacy = encounterCreatedGifts(
    encounterId,
    [local('missing-old-encounter', undefined, '4'.repeat(32), 4)],
    owned,
  );
  assert.deepEqual(
    legacy.map((item) => item.id),
    ['missing-old-encounter'],
  );
  assert.deepEqual(encounterCreatedGifts('invalid', [], owned), []);
});

void test('a verified first receipt attaches its created contact durably, including idempotent legacy reopen, without overwriting a chosen encounter', async () => {
  const source = gift('4'.repeat(32), alice);
  const saved = await received.POST(
    request('received', 'POST', { giftId: source }, bob),
  );
  assert.equal(saved.status, 201);
  const person = sql
    .prepare('SELECT id FROM encounters WHERE owner=?')
    .get(hash(alice));
  assert.ok(person);
  assert.equal(
    sql.prepare('SELECT encounter FROM shared_gifts WHERE id=?').get(source)
      .encounter,
    person.id,
  );
  assert.deepEqual(
    (await get(person.id)).value.created.map((item) => item.id),
    [source],
  );
  sql
    .prepare('DELETE FROM received_gifts WHERE owner=? AND source=?')
    .run(hash(bob), source);
  assert.deepEqual(
    (await get(person.id)).value.created.map((item) => item.id),
    [source],
    'their private deletion cannot remove my created history',
  );
  const reopened = await received.POST(
    request('received', 'POST', { giftId: source }, bob),
  );
  assert.equal(reopened.status, 201);
  sql.prepare('UPDATE shared_gifts SET encounter=NULL WHERE id=?').run(source);
  const retry = await received.POST(
    request('received', 'POST', { giftId: source }, bob),
  );
  assert.equal(retry.status, 200);
  assert.equal(
    sql.prepare('SELECT encounter FROM shared_gifts WHERE id=?').get(source)
      .encounter,
    person.id,
  );
  sql
    .prepare(
      'INSERT INTO encounters (id,owner,name,country,place,likes,notes,created) VALUES (?,?,?,?,?,?,?,?)',
    )
    .run(manualEncounter, hash(alice), 'Chosen person', '', '', '', '', 1);
  const chosen = gift('5'.repeat(32), alice, manualEncounter);
  await received.POST(request('received', 'POST', { giftId: chosen }, bob));
  assert.equal(
    sql.prepare('SELECT encounter FROM shared_gifts WHERE id=?').get(chosen)
      .encounter,
    manualEncounter,
  );
});
