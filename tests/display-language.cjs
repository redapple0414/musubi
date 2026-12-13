/* oxlint-disable typescript/no-require-imports -- Isolated browser language preferences without a browser, network or provider calls. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const LANGUAGE = 'musubi-language';
const locales = ['en', 'ja', 'es', 'pt', 'hi'];

function harness(options = {}) {
  const values = new Map(
    options.stored === undefined ? [] : [[LANGUAGE, options.stored]],
  );
  const writes = [],
    cached = [],
    events = [],
    navigation = [];
  let address = new URL(
    'https://musubi.example' +
      (options.path || '/') +
      (options.search || '') +
      (options.hash || ''),
  );
  const historyState = { route: 'preserved' };
  let navigatorReads = 0;
  const storage = {
    getItem(key) {
      if (options.blockedRead) throw new Error('Storage is blocked');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (options.blockedWrite) throw new Error('Storage is blocked');
      writes.push({ key, value });
      values.set(key, value);
    },
  };
  const getStorage = () => {
    if (options.blockedStorageGetter)
      throw new Error('Storage access is blocked');
    return storage;
  };
  const window = {
    history: {
      state: historyState,
      replaceState(state, _title, url) {
        if (options.blockedHistory) throw new Error('History unavailable');
        navigation.push({ state, url: url.href });
        address = new URL(url);
        options.search = address.search;
      },
    },
    dispatchEvent(event) {
      events.push(event);
      return true;
    },
  };
  Object.defineProperty(window, 'location', {
    get() {
      if (options.blockedLocation) throw new Error('URL access is unavailable');
      if (typeof options.search === 'string') address.search = options.search;
      return { search: address.search, href: address.href };
    },
  });
  Object.defineProperty(window, 'localStorage', { get: getStorage });
  const browser = {};
  Object.defineProperty(browser, 'language', {
    get() {
      navigatorReads++;
      return 'ja-JP';
    },
  });
  Object.defineProperty(browser, 'languages', {
    get() {
      navigatorReads++;
      return ['ja-JP', 'en-US'];
    },
  });
  const document = { documentElement: { lang: 'en' } };
  const environment = {
    URL,
    URLSearchParams,
    CustomEvent,
    document,
    Intl,
    navigator: browser,
  };
  if (!options.server) environment.window = window;
  Object.defineProperty(environment, 'localStorage', { get: getStorage });
  const context = vm.createContext(environment),
    cache = new Map();
  function load(relative) {
    let file = path.resolve(root, relative);
    if (!path.extname(file)) file += '.ts';
    if (file.endsWith('.json'))
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    if (file.endsWith('/keepsakes.ts'))
      return { collectionKey: () => 'language-test-owner' };
    if (file.endsWith('/profile-client.ts'))
      return { cacheProfile: (profile) => cached.push(profile) };
    if (cache.has(file)) return cache.get(file).exports;
    const unit = { exports: {} };
    cache.set(file, unit);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    vm.runInContext(
      '(function(require,module,exports){' + code + '\n})',
      context,
      { filename: file },
    )(
      (name) => load(path.resolve(path.dirname(file), name)),
      unit,
      unit.exports,
    );
    return unit.exports;
  }
  return {
    api: load('lib/display-language.ts'),
    context,
    load,
    values,
    writes,
    cached,
    events,
    navigation,
    historyState,
    document,
    navigatorReads: () => navigatorReads,
  };
}

void test('all five explicit languages take priority over every stored language', () => {
  const h = harness();
  for (const requested of locales)
    for (const stored of locales)
      assert.equal(
        h.api.selectDisplayLocale(requested, stored),
        requested,
        requested + '/' + stored,
      );
});
void test('all five stored choices are retained when the query is absent or invalid', () => {
  const h = harness();
  for (const stored of locales)
    for (const requested of [
      undefined,
      null,
      '',
      'de',
      'EN',
      'en-US',
      ' ja ',
      '__proto__',
      'constructor',
      123,
      {},
      ['ja'],
    ])
      assert.equal(h.api.selectDisplayLocale(requested, stored), stored);
});
void test('missing and invalid preferences select English without coercing arbitrary values', () => {
  const h = harness();
  for (const invalid of [
    undefined,
    null,
    '',
    'de',
    'EN',
    'en-US',
    ' ja ',
    '__proto__',
    'constructor',
    'toString',
    123,
    {},
    ['ja'],
  ])
    assert.equal(h.api.selectDisplayLocale(invalid, invalid), 'en');
});
void test('a first visit from a Japanese browser displays English and does not read navigator or save a default', () => {
  const h = harness();
  assert.equal(h.api.initialDisplayLocale(), 'en');
  assert.equal(h.navigatorReads(), 0);
  assert.equal(h.writes.length, 0);
  assert.equal(h.values.has(LANGUAGE), false);
});
void test('server rendering has the same English default', () => {
  const h = harness({ server: true });
  assert.equal(h.api.initialDisplayLocale(), 'en');
  assert.equal(h.navigatorReads(), 0);
  assert.equal(h.writes.length, 0);
});
void test('initial page language accepts all five explicit query choices before stored preferences', () => {
  for (const locale of locales) {
    const h = harness({ search: '?gift=kanji&lang=' + locale, stored: 'pt' });
    assert.equal(h.api.initialDisplayLocale(), locale);
    assert.equal(h.writes.length, 0);
  }
});
void test('invalid query language preserves a returning visitor’s supported choice', () => {
  for (const locale of locales) {
    const h = harness({ search: '?lang=de', stored: locale });
    assert.equal(h.api.initialDisplayLocale(), locale);
    assert.equal(h.writes.length, 0);
  }
});
void test('a readable URL still determines language when localStorage access or reading is blocked', () => {
  for (const blocked of [
    { blockedStorageGetter: true },
    { blockedRead: true },
  ]) {
    const h = harness({ ...blocked, search: '?lang=es' });
    assert.equal(h.api.initialDisplayLocale(), 'es');
    assert.equal(h.writes.length, 0);
  }
});
void test('a stored language still works when reading the URL fails, and total unavailability uses English', () => {
  const returning = harness({ blockedLocation: true, stored: 'hi' });
  assert.equal(returning.api.initialDisplayLocale(), 'hi');
  const blocked = harness({
    blockedLocation: true,
    blockedStorageGetter: true,
  });
  assert.equal(blocked.api.initialDisplayLocale(), 'en');
  assert.equal(blocked.navigatorReads(), 0);
});
void test('the initial English display does not become an explicit preference that blocks recipient-country inference', () => {
  const h = harness();
  assert.equal(h.api.initialDisplayLocale(), 'en');
  const recipient = h.load('lib/recipient-onboarding.ts');
  const initialPreference = recipient.initialRecipientLanguage();
  assert.equal(initialPreference, undefined);
  assert.equal(h.writes.length, 0);
  const result = recipient.rememberRecipientProfile(
    { name: 'María', homeCountry: 'MX' },
    initialPreference,
  );
  assert.equal(result.locale, 'es');
  assert.equal(result.first, true);
  assert.equal(h.values.get(LANGUAGE), 'es');
});
void test('explicit recipient language remains preferred, and an unknown recipient country falls back to English', () => {
  const h = harness({ search: '?lang=ja', stored: 'pt' });
  const recipient = h.load('lib/recipient-onboarding.ts');
  assert.equal(h.api.initialDisplayLocale(), 'ja');
  const preferred = recipient.initialRecipientLanguage();
  assert.equal(preferred, 'ja');
  assert.equal(
    recipient.rememberRecipientProfile(
      { name: 'María', homeCountry: 'MX' },
      preferred,
    ).locale,
    'ja',
  );
  const unknown = harness();
  const country = unknown.load('lib/country-language.ts');
  assert.equal(country.countryLanguage(undefined), 'en');
  assert.equal(country.countryLanguage('unknown country'), 'en');
});

// Execute the real asynchronous encounter hydration callback, not a copy of its language rule.
function encounterHydration(h) {
  const file = path.join(root, 'app/page.tsx'),
    text = fs.readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const callbacks = [];
  function inspect(node) {
    if (
      ts.isArrowFunction(node) &&
      node.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
      )
    ) {
      const source = node.getText(tree);
      if (
        source.includes("await collectionFetch('/api/encounters'") &&
        source.includes('setInput({')
      )
        callbacks.push(source);
    }
    ts.forEachChild(node, inspect);
  }
  inspect(tree);
  assert.equal(
    callbacks.length,
    1,
    'One actual encounter hydration callback must be exercised.',
  );
  const state = { input: null, errors: [] };
  Object.assign(h.context, {
    initialDisplayLocale: h.api.initialDisplayLocale,
    active: true,
    AbortController,
    collectionKey: () => 'language-test-owner',
    encounterNavigation: { current: 0 },
    encounterRequest: { current: null },
    draftPhotoRevision: { current: 0 },
    cachedProfile: () => ({ name: 'Giver', country: 'japan' }),
    hydratedProfile: undefined,
    isLocale: h.load('lib/i18n.ts').isLocale,
    encounter: 'a'.repeat(32),
    collectionFetch: async () => ({
      json: async () => ({
        encounters: [
          {
            id: 'a'.repeat(32),
            name: 'Alex',
            country: 'MX',
            place: 'Kyoto',
            likes: 'sea',
            photo: false,
          },
        ],
      }),
    }),
    checked: (value) => value,
    initial: { language: 'en' },
    creationCulture: () => 'japan',
    resolveGiftType: () => 'kanji',
    setInput: (value) => {
      state.input = value;
    },
    setPhoto: () => {},
    setEncounterId: () => {},
    setUsePhoto: () => {},
    draftActive: { current: false },
    setView: () => {},
    setCloudMessage: (value) => {
      state.errors.push(value);
    },
    keepsakeMessages: { en: { cloudError: 'cloudError' } },
  });
  Object.defineProperty(h.context, 'location', {
    configurable: true,
    get: () => h.context.window.location,
  });
  const code = ts.transpileModule(
    'globalThis.hydrateEncounter = ' + callbacks[0],
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  vm.runInContext(code, h.context, { filename: file });
  return { state, run: () => h.context.hydrateEncounter() };
}
void test('encounter creation preserves all explicit query languages over stored choices', async () => {
  for (const locale of locales) {
    const h = harness({
      search: '?encounter=' + 'a'.repeat(32) + '&lang=' + locale,
      stored: locale === 'ja' ? 'pt' : 'ja',
    });
    const flow = encounterHydration(h);
    await flow.run();
    assert.deepEqual(flow.state.errors, []);
    assert.equal(flow.state.input.language, locale);
    assert.equal(h.writes.length, 0);
  }
});
void test('encounter creation uses a stored choice when unspecified and English only when no choice exists', async () => {
  for (const stored of [...locales, undefined]) {
    const h = harness({ stored, search: '?encounter=' + 'a'.repeat(32) }),
      flow = encounterHydration(h);
    await flow.run();
    assert.deepEqual(flow.state.errors, []);
    assert.equal(flow.state.input.language, stored || 'en');
    assert.equal(h.writes.length, 0);
  }
});
void test('a manual query choice made while encounter data loads wins when hydration finishes', async () => {
  const options = {
      search: '?encounter=' + 'a'.repeat(32) + '&lang=es',
      stored: 'ja',
    },
    h = harness(options),
    flow = encounterHydration(h);
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  h.context.collectionFetch = async () => {
    await pending;
    return {
      json: async () => ({
        encounters: [{ id: 'a'.repeat(32), name: 'Alex', photo: false }],
      }),
    };
  };
  const running = flow.run();
  options.search = '?encounter=' + 'a'.repeat(32) + '&lang=hi';
  release();
  await running;
  assert.deepEqual(flow.state.errors, []);
  assert.equal(flow.state.input.language, 'hi');
});
void test('both feedback Home links retain the active query language without persisting a default preference', () => {
  const file = path.join(root, 'components/feedback-form.tsx'),
    text = fs.readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    ),
    targets = [];
  function inspect(node) {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      node.tagName.getText(tree) === 'NativeLink'
    ) {
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
      const className = attrs.find(
        (attr) => attr.name.getText(tree) === 'className',
      )?.initializer;
      if (
        className &&
        ts.isStringLiteral(className) &&
        ['brand', 'back', 'feedback-back'].includes(className.text)
      ) {
        const href = attrs.find(
          (attr) => attr.name.getText(tree) === 'href',
        )?.initializer;
        assert.ok(href);
        targets.push(
          ts.isStringLiteral(href)
            ? JSON.stringify(href.text)
            : href.expression.getText(tree),
        );
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(tree);
  assert.equal(targets.length, 2);
  for (const locale of locales)
    for (const target of targets) {
      const href = vm.runInNewContext(target, { locale });
      const h = harness({
        search: new URL(href, 'https://musubi.test').search,
      });
      assert.equal(h.api.initialDisplayLocale(), locale);
      assert.equal(h.writes.length, 0);
    }
});

void test('an explicit display language updates browser preference and URL while preserving route, gift parameters, hash, and history state', () => {
  for (const locale of locales) {
    const h = harness({
      path: '/gift/' + 'a'.repeat(32),
      search: '?lang=ja&gift=kanji&encounter=contact',
      hash: '#artwork',
    });
    h.api.setDisplayLocale(locale);
    assert.equal(h.values.get(LANGUAGE), locale);
    assert.equal(h.api.initialDisplayLocale(), locale);
    assert.equal(h.navigation.length, 1);
    const url = new URL(h.navigation[0].url);
    assert.equal(url.pathname, '/gift/' + 'a'.repeat(32));
    assert.equal(url.searchParams.get('gift'), 'kanji');
    assert.equal(url.searchParams.get('encounter'), 'contact');
    assert.equal(url.searchParams.get('lang'), locale);
    assert.equal(url.hash, '#artwork');
    assert.equal(h.navigation[0].state, h.historyState);
    assert.equal(h.events.length, 1);
    assert.equal(h.events[0].type, h.api.DISPLAY_LANGUAGE_UPDATED);
    assert.equal(h.events[0].detail, locale);
    assert.equal(h.document.documentElement.lang, locale);
    assert.equal(
      h.cached.length,
      0,
      'a display language is not a server-profile write',
    );
  }
});

void test('explicit selection still updates live UI when browser preference storage or URL navigation is blocked', () => {
  for (const options of [
    { blockedWrite: true },
    { blockedStorageGetter: true },
    { blockedLocation: true },
    { blockedHistory: true },
  ]) {
    const h = harness(options);
    assert.doesNotThrow(() => h.api.setDisplayLocale('pt'));
    assert.equal(h.events[0].detail, 'pt');
    assert.equal(h.document.documentElement.lang, 'pt');
    if (!options.blockedWrite && !options.blockedStorageGetter)
      assert.equal(h.values.get(LANGUAGE), 'pt');
    if (!options.blockedLocation && !options.blockedHistory)
      assert.equal(new URL(h.navigation[0].url).searchParams.get('lang'), 'pt');
  }
});

void test('invalid or server-side display selections do not persist or publish a default', () => {
  const h = harness();
  for (const value of [
    undefined,
    null,
    '',
    'de',
    'EN',
    'en-US',
    '__proto__',
    {},
    ['ja'],
  ])
    h.api.setDisplayLocale(value);
  assert.equal(h.writes.length, 0);
  assert.equal(h.navigation.length, 0);
  assert.equal(h.events.length, 0);
  const server = harness({ server: true });
  assert.doesNotThrow(() => server.api.setDisplayLocale('ja'));
  assert.equal(server.writes.length, 0);
  assert.equal(server.events.length, 0);
});
