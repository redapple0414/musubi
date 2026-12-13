/* oxlint-disable typescript/no-require-imports -- Browser profile defaults with isolated mocked storage. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const LANGUAGE = 'musubi-language';
function harness(t, blocked = false) {
  const previousWindow = global.window,
    previousStorage = global.localStorage;
  const values = new Map(),
    cached = [];
  const window = { location: { search: '' } };
  global.window = window;
  global.localStorage = {
    getItem: (key) => {
      if (blocked) throw new Error('blocked');
      return values.get(key) ?? null;
    },
    setItem: (key, value) => {
      if (blocked) throw new Error('blocked');
      values.set(key, value);
    },
  };
  t.after(() => {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousStorage === undefined) delete global.localStorage;
    else global.localStorage = previousStorage;
  });
  let owner = 'first-owner';
  const cache = new Map();
  function load(filename) {
    if (filename.endsWith('keepsakes.ts'))
      return { collectionKey: () => owner };
    if (filename.endsWith('profile-client.ts'))
      return {
        cacheProfile: (profile) => cached.push(structuredClone(profile)),
      };
    if (filename.endsWith('i18n.ts'))
      return {
        isLocale: (value) => ['en', 'ja', 'es', 'pt', 'hi'].includes(value),
      };
    if (filename.endsWith('.json'))
      return JSON.parse(fs.readFileSync(filename, 'utf8'));
    if (cache.has(filename)) return cache.get(filename).exports;
    const record = new Module(filename);
    cache.set(filename, record);
    record.require = (name) =>
      load(
        path.resolve(
          path.dirname(filename),
          name.endsWith('.json') ? name : name + '.ts',
        ),
      );
    record._compile(
      ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      filename,
    );
    return record.exports;
  }
  return {
    api: load(path.resolve('lib/recipient-onboarding.ts')),
    values,
    cached,
    window,
    changeOwner: (next) => {
      owner = next;
    },
  };
}
void test('capture the initial preference before a generic mount writes its default', (t) => {
  const h = harness(t);
  const captured = h.api.initialRecipientLanguage();
  assert.equal(captured, undefined);
  h.values.set(LANGUAGE, 'en');
  const result = h.api.rememberRecipientProfile(
    { name: 'María', homeCountry: 'MX' },
    captured,
  );
  assert.deepEqual(result, { locale: 'es', first: true });
  assert.equal(h.values.get(LANGUAGE), 'es');
  assert.equal(h.cached[0].name, 'María');
});
void test('explicit query or returning stored preferences win over the seeded country', (t) => {
  const h = harness(t);
  h.values.set(LANGUAGE, 'pt');
  assert.equal(h.api.initialRecipientLanguage(), 'pt');
  h.window.location.search = '?lang=ja';
  const preferred = h.api.initialRecipientLanguage();
  const profile = { name: 'María', homeCountry: 'MX' };
  assert.equal(h.api.rememberRecipientProfile(profile, preferred).locale, 'ja');
  assert.equal(h.api.rememberRecipientProfile(profile, preferred).first, false);
  assert.equal(h.values.get(LANGUAGE), 'ja');
});
void test('incomplete profiles stay incomplete; a completed save initializes once per owner', (t) => {
  const h = harness(t);
  assert.equal(
    h.api.isRegistrationComplete({ name: ' ', homeCountry: 'MX' }),
    false,
  );
  assert.equal(
    h.api.rememberRecipientProfile({ name: '', homeCountry: 'MX' }).first,
    false,
  );
  assert.equal(h.values.has(LANGUAGE), false);
  assert.equal(
    h.api.rememberRecipientProfile({ name: 'María', homeCountry: 'MX' }).first,
    true,
  );
  assert.equal(
    h.api.rememberRecipientProfile({ name: 'María', homeCountry: 'MX' }).first,
    false,
  );
  h.changeOwner('restored-owner');
  assert.equal(
    h.api.rememberRecipientProfile({ name: 'Yuki', homeCountry: 'JP' }).locale,
    'ja',
  );
  assert.equal(
    h.api.rememberRecipientProfile({ name: 'Yuki', homeCountry: 'JP' }).first,
    false,
  );
});
void test('blocked browser storage still preserves first-visit decisions within the session', (t) => {
  const h = harness(t, true);
  assert.equal(h.api.initialRecipientLanguage(), undefined);
  assert.deepEqual(
    h.api.rememberRecipientProfile({ name: 'Ana', homeCountry: 'BR' }),
    { locale: 'pt', first: true },
  );
  assert.deepEqual(
    h.api.rememberRecipientProfile({ name: 'Ana', homeCountry: 'BR' }),
    { locale: 'pt', first: false },
  );
  assert.equal(h.cached.length, 2);
});

void test('registration enforces the required identity fields for this app', (t) => {
  const h = harness(t);
  assert.equal(h.api.isRegistrationComplete({ name: 'Miki' }), false);
  assert.equal(
    h.api.isRegistrationComplete({ name: 'Miki', homeCountry: 'JP' }),
    true,
  );
  assert.equal(
    h.api.isRegistrationComplete({ name: '', homeCountry: 'JP' }),
    false,
  );
});

void test('explicit spoken language beats country only on first initialization and preserves the canonical likes', (t) => {
  const h = harness(t);
  const profile = { name: 'María', homeCountry: 'MX', likes: 'Music' };
  assert.deepEqual(
    h.api.rememberRecipientProfile(profile, undefined, 'ja-JP'),
    { locale: 'ja', first: true },
  );
  assert.equal(h.values.get(LANGUAGE), 'ja');
  assert.equal(h.cached[0].likes, 'Music');
  assert.deepEqual(
    h.api.rememberRecipientProfile(profile, undefined, 'pt-BR'),
    { locale: 'ja', first: false },
  );
  h.changeOwner('arabic-recipient');
  assert.deepEqual(
    h.api.rememberRecipientProfile(profile, undefined, 'ar-SA'),
    { locale: 'en', first: true },
  );
});
void test('URL/stored preferences win over spoken language, including English', (t) => {
  const h = harness(t);
  h.window.location.search = '?lang=pt';
  assert.equal(
    h.api.rememberRecipientProfile(
      { name: 'A', homeCountry: 'JP' },
      h.api.initialRecipientLanguage(),
      'ja-JP',
    ).locale,
    'pt',
  );
  h.changeOwner('stored-recipient');
  h.window.location.search = '';
  h.values.set(LANGUAGE, 'en');
  assert.equal(
    h.api.rememberRecipientProfile(
      { name: 'A', homeCountry: 'MX' },
      h.api.initialRecipientLanguage(),
      'ja-JP',
    ).locale,
    'en',
  );
});
void test('unavailable browser storage still remembers a spoken choice and ignores later gift hints', (t) => {
  const h = harness(t, true);
  const profile = { name: 'A', homeCountry: 'JP' };
  assert.deepEqual(
    h.api.rememberRecipientProfile(profile, undefined, 'es-MX'),
    { locale: 'es', first: true },
  );
  assert.deepEqual(
    h.api.rememberRecipientProfile(profile, undefined, 'hi-IN'),
    { locale: 'es', first: false },
  );
});

void test('a missing required country does not consume the first spoken-language initialization', (t) => {
  const h = harness(t);
  assert.deepEqual(
    h.api.rememberRecipientProfile({ name: 'A' }, undefined, 'ja-JP'),
    { locale: 'ja', first: false },
  );
  assert.equal(h.values.has(LANGUAGE), false);
  assert.deepEqual(
    h.api.rememberRecipientProfile(
      { name: 'A', homeCountry: 'MX' },
      undefined,
      'ja-JP',
    ),
    { locale: 'ja', first: true },
  );
});
