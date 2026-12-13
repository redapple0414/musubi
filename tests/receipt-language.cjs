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

const { validateInput } = require(path.join(root, 'lib/gifts.ts'));
const { speechLanguages } = require(path.join(root, 'lib/spoken-language.ts'));
const { privateReceiptMetadata } = require(
  path.join(root, 'lib/receipt-language.ts'),
);
function publicGift(id = '1'.repeat(32), spokenLanguage = 'ja-JP') {
  const recipient = {
    name: 'María',
    homeCountry: 'MX',
    likes: 'Music',
    wish: 'New friends',
  };
  const metadata = {
    country: 'japan',
    giftType: 'kanji',
    name: recipient.name,
    giver: 'Sender',
    language: 'en',
    spokenLanguage,
    design: {},
    recipientSpokenLanguage: 'pt-BR',
  };
  sql
    .prepare(
      'INSERT INTO shared_gifts (id,owner,metadata,image,audio,created,recipient_seed) VALUES (?,?,?,?,?,?,?)',
    )
    .run(
      id,
      hash(alice),
      JSON.stringify(metadata),
      null,
      null,
      1,
      JSON.stringify(recipient),
    );
  return id;
}
async function receive(id, token = bob) {
  const response = await received.POST(
    request('received', 'POST', { giftId: id }, token),
  );
  return { response, value: await response.json() };
}
void test('input accepts exactly the 19 explicit speech choices and keeps unset absent', () => {
  const input = {
    country: 'japan',
    giftType: 'kanji',
    name: 'María',
    language: 'en',
  };
  assert.equal(Object.hasOwn(validateInput(input), 'spokenLanguage'), false);
  for (const [language] of speechLanguages)
    assert.equal(
      validateInput({ ...input, spokenLanguage: language }).spokenLanguage,
      language,
    );
  for (const language of ['', null, 'en', 'ja_JP', 'xx-XX', {}, 12])
    assert.throws(() => validateInput({ ...input, spokenLanguage: language }));
});
void test('first receipt keeps a private spoken preference durable through retries and source revocation without adding it to the profile', async () => {
  const id = publicGift();
  const first = await receive(id);
  assert.equal(first.response.status, 201);
  assert.equal(first.value.profileSeeded, true);
  assert.equal(first.value.recipientSpokenLanguage, 'ja-JP');
  assert.equal(first.value.profile.name, 'María');
  assert.equal(first.value.profile.likes, undefined);
  assert.equal(first.value.profile.wish, undefined);
  assert.equal(first.value.profile.homeCountry, 'MX');
  assert.equal(Object.hasOwn(first.value.profile, 'spokenLanguage'), false);
  assert.equal(
    Object.hasOwn(first.value.profile, 'recipientSpokenLanguage'),
    false,
  );
  const stored = JSON.parse(
    sql
      .prepare('SELECT metadata FROM received_gifts WHERE id=?')
      .get(first.value.id).metadata,
  );
  assert.equal(stored.spokenLanguage, 'ja-JP');
  assert.equal(stored.recipientSpokenLanguage, 'ja-JP');
  const repeated = await receive(id);
  assert.equal(repeated.value.profileSeeded, false);
  assert.equal(repeated.value.recipientSpokenLanguage, 'ja-JP');
  const status = await received.GET(
    request('received?giftId=' + id, 'GET', undefined, bob),
  );
  assert.equal((await status.json()).recipientSpokenLanguage, 'ja-JP');
  sql.prepare('DELETE FROM shared_gifts WHERE id=?').run(id);
  assert.equal((await receive(id)).value.recipientSpokenLanguage, 'ja-JP');
});
void test('existing profiles are never initialized from a later gift language, and own links never carry a hint', async () => {
  const existing = {
    name: 'My name',
    homeCountry: 'IN',
    likes: 'My interests',
  };
  const saved = await profile.PUT(request('profile', 'PUT', existing, bob));
  assert.equal(saved.status, 200);
  const id = publicGift();
  const receipt = await receive(id);
  assert.equal(receipt.value.profileSeeded, false);
  assert.equal(receipt.value.profile.name, 'My name');
  assert.equal(receipt.value.profile.likes, 'My interests');
  assert.equal(Object.hasOwn(receipt.value, 'recipientSpokenLanguage'), false);
  const metadata = JSON.parse(
    sql
      .prepare('SELECT metadata FROM received_gifts WHERE id=?')
      .get(receipt.value.id).metadata,
  );
  assert.equal(Object.hasOwn(metadata, 'recipientSpokenLanguage'), false);
  const own = await receive(id, alice);
  assert.equal(own.value.ownGift, true);
  assert.equal(Object.hasOwn(own.value, 'recipientSpokenLanguage'), false);
});
void test('private receipt provenance cannot be supplied by a forwarded snapshot and invalid speech codes do not initialize a language', async () => {
  const id = publicGift('2'.repeat(32), 'xx-XX');
  const receipt = await receive(id);
  assert.equal(receipt.response.status, 201);
  assert.equal(receipt.value.profileSeeded, true);
  assert.equal(Object.hasOwn(receipt.value, 'recipientSpokenLanguage'), false);
  assert.deepEqual(
    privateReceiptMetadata(
      JSON.stringify({
        spokenLanguage: 'es-MX',
        recipientSpokenLanguage: 'ja-JP',
      }),
      false,
    ),
    {
      metadata: JSON.stringify({ spokenLanguage: 'es-MX' }),
      language: undefined,
    },
  );
});
