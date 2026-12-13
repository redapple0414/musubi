/* oxlint-disable typescript/no-require-imports -- Execute the actual Home hydration callback with isolated storage and fetches. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  vm = require('node:vm');
const file = path.resolve(__dirname, '../app/page.tsx'),
  text = fs.readFileSync(file, 'utf8'),
  tree = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
let hydrate;
function inspect(node) {
  if (
    ts.isArrowFunction(node) &&
    node.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
  ) {
    const source = node.getText(tree);
    if (
      source.includes("await collectionFetch('/api/encounters'") &&
      source.includes('setInput({')
    )
      hydrate = source;
  }
  ts.forEachChild(node, inspect);
}
inspect(tree);
assert.ok(hydrate);
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
function harness(options = {}) {
  const id = 'a'.repeat(32),
    state = { input: null, photos: [], view: null, errors: [] },
    record = {
      id,
      name: 'Recipient',
      country: 'MX',
      place: 'Exchange event',
      likes: 'Sea',
      wish: 'Study abroad',
      photo: true,
    };
  let own = 'original';
  const context = {
    active: true,
    AbortController,
    URLSearchParams,
    encounter: id,
    collectionKey: () => own,
    encounterNavigation: { current: 0 },
    encounterRequest: { current: null },
    draftPhotoRevision: { current: 0 },
    location: { search: '?encounter=' + id + '&lang=es' },
    initialDisplayLocale: () => 'es',
    initial: { country: 'japan', name: '' },
    creationCulture: () => 'japan',
    resolveGiftType: () => 'kanji',
    cachedProfile: () => ({ name: 'Giver', country: 'japan' }),
    hydratedProfile: undefined,
    localStorage: { getItem: () => 'ja' },
    isLocale: (value) => ['en', 'ja', 'es', 'pt', 'hi'].includes(value),
    drafts: { clear: () => {} },
    draftActive: { current: false },
    savedRoute: false,
    checked: (response) => {
      if (!response.ok) throw new Error('not found');
      return response;
    },
    collectionFetch:
      options.fetch ||
      (async (url) =>
        url === '/api/encounters'
          ? Response.json({ encounters: [record] })
          : new Response('missing', { status: 404 })),
    setInput: (value) => {
      state.input = value;
    },
    setPhoto: (value) => {
      state.photos.push(value);
    },
    setEncounterId: (value) => {
      state.encounter = value;
    },
    setUsePhoto: () => {},
    setView: (value) => {
      state.view = value;
    },
    setCloudMessage: (value) => {
      state.errors.push(value);
    },
    keepsakeMessages: { en: { cloudError: 'error' } },
    exports: {},
  };
  vm.runInNewContext(
    ts.transpileModule('exports.run=' + hydrate, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    context,
    { filename: file },
  );
  return {
    context,
    state,
    record,
    run: () => context.exports.run(),
    setOwner: (value) => {
      own = value;
    },
  };
}
void test('making a gift for a saved person starts at gift selection with canonical recipient prefill even when the optional portrait fails', async () => {
  for (const failure of ['missing', 'network']) {
    const h = harness();
    h.context.collectionFetch = async (url) => {
      if (url === '/api/encounters')
        return Response.json({ encounters: [h.record] });
      if (failure === 'network') throw new Error('offline');
      return new Response('missing', { status: 404 });
    };
    await h.run();
    assert.equal(h.state.view, 'country');
    assert.equal(h.state.input.name, 'Recipient');
    assert.equal(h.state.input.wish, 'Study abroad');
    assert.equal(h.state.input.likes, 'Sea');
    assert.equal(h.state.input.meetingPlace, 'Exchange event');
    assert.equal(h.state.input.recipientCountry, 'MX');
    assert.equal(h.state.input.language, 'es');
    assert.equal(h.state.encounter, h.record.id);
    assert.equal(h.state.photos.at(-1), null);
    assert.deepEqual(h.state.errors, []);
  }
});
void test('recipient text is ready while its photo loads, and late photo responses cannot overwrite a new view or photo', async () => {
  for (const change of ['view', 'photo', 'owner']) {
    let resolve;
    const h = harness();
    h.context.collectionFetch = async (url) =>
      url === '/api/encounters'
        ? Response.json({ encounters: [h.record] })
        : new Promise((done) => {
            resolve = done;
          });
    const running = h.run();
    await flush();
    assert.equal(h.state.input?.name, 'Recipient');
    assert.equal(h.state.encounter, h.record.id);
    if (change === 'view') {
      h.context.encounterNavigation.current++;
      h.context.encounterRequest.current.abort();
    } else if (change === 'photo') h.context.draftPhotoRevision.current++;
    else h.setOwner('another');
    resolve(new Response(new Blob(['old portrait'], { type: 'image/png' })));
    await running;
    assert.equal(h.state.photos.at(-1), null);
    assert.deepEqual(h.state.errors, []);
  }
});
void test('a different collection, encounter URL or navigation invalidates pending prefill before it changes input', async () => {
  for (const change of ['owner', 'url', 'navigation', 'unmount']) {
    let resolve;
    const h = harness();
    h.context.collectionFetch = async () =>
      new Promise((done) => {
        resolve = done;
      });
    const running = h.run();
    await flush();
    if (change === 'owner') h.setOwner('another');
    else if (change === 'url')
      h.context.location.search = '?encounter=' + 'b'.repeat(32);
    else if (change === 'navigation') h.context.encounterNavigation.current++;
    else h.context.active = false;
    resolve(Response.json({ encounters: [h.record] }));
    await running;
    assert.equal(h.state.input, null);
    assert.deepEqual(h.state.photos, []);
    assert.deepEqual(h.state.errors, []);
  }
});
