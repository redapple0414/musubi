/* oxlint-disable typescript/no-require-imports -- Execute the real Home callbacks with isolated browser, storage and provider responses. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const Module = require('node:module');

const pagePath = path.resolve(__dirname, '../app/page.tsx');
const sourceText = fs.readFileSync(pagePath, 'utf8');
const sourceFile = ts.createSourceFile(
  pagePath,
  sourceText,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const callbacks = new Map();
let autoSave, completeMedia, shareDisabled, createSaver;
function inspect(node) {
  if (
    ts.isVariableDeclaration(node) &&
    ts.isIdentifier(node.name) &&
    node.initializer
  ) {
    if (
      [
        'isGenerationScope',
        'assertGenerationScope',
        'request',
        'create',
        'retryArt',
        'makeMusic',
        'ensureCompletedGiftSaved',
        'share',
        'anotherGift',
        'completeDaruma',
      ].includes(node.name.text) &&
      ts.isArrowFunction(node.initializer)
    ) {
      assert.equal(
        callbacks.has(node.name.text),
        false,
        'Exactly one Home callback is expected: ' + node.name.text,
      );
      callbacks.set(node.name.text, node.initializer.getText(sourceFile));
    }
    if (node.name.text === 'completeMedia')
      completeMedia = node.initializer.getText(sourceFile);
    if (
      node.name.text === 'createdSaver' &&
      ts.isCallExpression(node.initializer)
    )
      createSaver = node.initializer.arguments[0].getText(sourceFile);
  }
  if (
    ts.isCallExpression(node) &&
    node.expression.getText(sourceFile) === 'useEffect' &&
    node.arguments[0] &&
    ts.isArrowFunction(node.arguments[0])
  ) {
    const text = node.arguments[0].getText(sourceFile);
    if (
      text.includes('hasGiftMedia(') &&
      text.includes('createdSaver.current')
    ) {
      assert.equal(
        autoSave,
        undefined,
        'Exactly one Home auto-save effect is expected.',
      );
      autoSave = text;
    }
  }
  if (
    ts.isJsxOpeningElement(node) &&
    node.tagName.getText(sourceFile) === 'button'
  ) {
    const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
    if (
      attrs.some(
        (attr) =>
          attr.name.getText(sourceFile) === 'onClick' &&
          attr.initializer?.getText(sourceFile).includes('share()'),
      )
    ) {
      const disabled = attrs.find(
        (attr) => attr.name.getText(sourceFile) === 'disabled',
      );
      assert.ok(
        disabled &&
          ts.isJsxExpression(disabled.initializer) &&
          disabled.initializer.expression,
        'Sharing must have a real disabled expression.',
      );
      shareDisabled = disabled.initializer.expression.getText(sourceFile);
    }
  }
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);
for (const name of [
  'isGenerationScope',
  'assertGenerationScope',
  'request',
  'create',
  'retryArt',
  'makeMusic',
  'ensureCompletedGiftSaved',
  'share',
  'anotherGift',
  'completeDaruma',
])
  assert.ok(callbacks.has(name), 'Missing real callback: ' + name);
assert.ok(
  autoSave && completeMedia && shareDisabled && createSaver,
  'Home must expose auto-save and share media guards.',
);
const callbackSource = ts.transpileModule(
  [...callbacks]
    .map(([name, body]) => `exports.${name} = ${body};`)
    .join('\n') +
    `\nexports.makeSaver = () => (${String(createSaver)});\nexports.autoSave = ${String(autoSave)};\nexports.isComplete = () => (${String(completeMedia)});\nexports.isShareDisabled = () => (${String(shareDisabled)});`,
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

const modules = new Map();
function compile(relative) {
  const file = path.resolve(__dirname, '..', relative);
  if (modules.has(file)) return modules.get(file);
  const unit = new Module(file);
  unit.require = (name) =>
    name.startsWith('.')
      ? compile(
          path.relative(
            path.resolve(__dirname, '..'),
            path.resolve(path.dirname(file), name + '.ts'),
          ),
        )
      : require(name);
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  modules.set(file, unit.exports);
  return unit.exports;
}
const {
  creationGiftTypesByCountry,
  isCreationGiftType,
  resolveGiftType,
  usesGiftPhoto,
  giftAudioKind,
} = compile('lib/gift-types.ts');
const { hasGiftMedia } = compile('lib/gift-media.ts');
const { giftCreationInput } = compile('lib/gift-input-fields.ts');
const { createCreatedGiftSaver } = compile('lib/created-gift-auto-save.ts');
const palette = ['#267d8d', '#dc8840', '#e6d7b0'];
const photoKinds = new Set([
  'ukiyoe',
  'daruma',
  'creature',
  'kaavad',
  'bollywood',
  'alebrije',
  'lucha',
  'loteria',
  'calavera',
  'moko',
  'robber',
]);
const nationality = {
  japan: 'JP',
  scotland: 'GB-SCT',
  india: 'IN',
  mexico: 'MX',
  trinidad: 'TT',
};

function createHarness(country, colors = [], options = {}) {
  const giftType = options.giftType ?? resolveGiftType(country);
  const calls = [],
    written = [],
    artBlobs = [],
    audioBlobs = [],
    tartanBlobs = [];
  const states = {
    design: null,
    image: null,
    audio: null,
    loading: null,
    error: null,
    saved: [],
  };
  const selectedInput = {
    country,
    giftType,
    name: 'Alex',
    likes: 'foxes and the ocean',
    giver: 'Maya',
    giverLikes: 'butterflies',
    wish: 'Keep exploring',
    pronunciation: options.pronunciation ?? '',
    spokenLanguage: options.spokenLanguage,
    meetingPlace: 'Kyoto cafe',
    recipientCountry: 'Canada',
    colorA: palette[0],
    colorB: palette[1],
    colorC: palette[2],
    language: 'ja',
  };
  const readyDesign = {
    title: 'Alex',
    subtitle: 'A gift from Maya',
    recipientStory: 'A colorful ocean creature.',
    giverStory: 'Butterfly wings remember our meeting.',
    artPrompt: 'One imaginative painted creature.',
    kanji: giftType === 'kanji' ? '明良' : '',
    reading: giftType === 'kanji' ? 'Akira' : '',
    meaning: '',
    nickname: giftType === 'calypso' ? 'Ocean Alex' : '',
    lyrics: giftType === 'calypso' ? 'One\nTwo\nThree\nFour\nFive\nSix' : '',
    colors,
  };
  let serial = 0;
  let saver;
  const sandbox = {
    exports: {},
    Error,
    Blob,
    input: selectedInput,
    kind: giftType,
    locale: options.locale || 'ja',
    audioKind: giftAudioKind(giftType),
    profile: {
      name: 'Maya',
      homeCountry: nationality[options.profileCountry ?? country],
      bio: 'Original bio',
      socials: [{ type: 'instagram', username: 'maya' }],
    },
    creationCulture: (profile) =>
      ({
        JP: 'japan',
        'GB-SCT': 'scotland',
        IN: 'india',
        MX: 'mexico',
        TT: 'trinidad',
      })[profile?.homeCountry],
    generationProfile: { current: null },
    generationScope: { current: 'scope-A' },
    currentScope: 'scope-A',
    collectionKey: () => sandbox.currentScope,
    generationRevision: { current: 0 },
    createdSaver: { current: null },
    createCreatedGiftSaver: (write) =>
      createCreatedGiftSaver(
        write,
        () => 'gift-' + ++serial,
        () => 123_000,
      ),
    async saveGift(item) {
      calls.push({ kind: 'storage', item });
      await options.onStorage?.(item);
      if (options.storageError) throw new Error('storage');
      written.push(item);
    },
    draftActive: { current: true },
    draftStore: {
      current: {
        clear() {
          calls.push({ kind: 'draft-clear' });
        },
      },
    },
    design: null,
    image: null,
    audio: null,
    format: undefined,
    darumaProgress: undefined,
    darumaOriginalImage: undefined,
    renderedRevision: 0,
    switchingGift: false,
    sharedId: null,
    encounterId: null,
    view: 'make',
    loading: null,
    artBlocked: false,
    blockedDraft: { current: null },
    photo: options.photo
      ? new Blob(['local-photo-reference'], { type: 'image/jpeg' })
      : null,
    usePhoto: options.usePhoto !== false,
    nameVoiceBusy: options.nameVoiceBusy === true,
    kt: { cloudError: 'cloud-error' },
    resolveGiftType,
    creationGiftTypesByCountry,
    isCreationGiftType,
    usesGiftPhoto,
    giftAudioKind,
    hasGiftMedia,
    giftCreationInput,
    safeSenderProfile: (profile) =>
      profile
        ? {
            name: profile.name,
            bio: profile.bio,
            avatar: profile.avatar,
            wish: profile.wish,
          }
        : undefined,
    safeSocialLinks: (socials) => (socials ? structuredClone(socials) : []),
    completion: {
      prepare(value) {
        calls.push({ kind: 'prepare', country: value });
      },
      async play(value) {
        calls.push({ kind: 'play', country: value });
      },
    },
    async assembleCalypsoSong(voice, name) {
      assert.ok(audioBlobs.includes(voice), 'Mix the actual provider audio.');
      assert.equal(name, selectedInput.name);
      calls.push({ kind: 'assemble-audio', voice, name });
      await options.onAssembly?.();
      if (options.mixFailures?.shift()) throw new Error('generation');
      const mixed = new Blob(['intro-and-vocals-' + audioBlobs.length], {
        type: 'audio/wav',
      });
      audioBlobs.push(mixed);
      return mixed;
    },
    async photoColors(photo) {
      assert.ok(
        options.photo,
        'No photo should be processed without a reference.',
      );
      assert.equal(photo, sandbox.photo);
      calls.push({ kind: 'photo-colors' });
      await options.onPhotoColors?.();
      return [palette[0]];
    },
    async blobData(blob) {
      assert.equal(blob, sandbox.photo);
      calls.push({ kind: 'photo-body' });
      await options.onBlobData?.();
      return 'data:image/jpeg;base64,cGhvdG8=';
    },
    async persistEncounter(details) {
      calls.push({ kind: 'encounter', details });
      await options.onEncounter?.();
      return 'encounter-1';
    },
    async collectionFetch(url, init) {
      assert.equal(init.method, 'POST');
      assert.equal(init.headers['Content-Type'], 'application/json');
      const endpoint = url.slice('/api/'.length),
        body = JSON.parse(init.body);
      calls.push({
        kind: 'request',
        endpoint,
        details: body.input,
        design: body.design,
        body,
      });
      await options.onRequest?.(endpoint);
      const failure = options.failures?.[endpoint]?.shift();
      if (failure || (options.mediaError && endpoint !== 'design'))
        return {
          ok: false,
          status: failure?.status || 502,
          async json() {
            await options.onResponseBody?.(endpoint);
            return { code: failure?.code || options.mediaError };
          },
        };
      if (endpoint === 'design')
        return {
          ok: true,
          async json() {
            await options.onResponseBody?.(endpoint);
            if (options.invalidJSON) throw new SyntaxError('Truncated JSON');
            return { design: options.missingDesign ? null : readyDesign };
          },
        };
      return {
        ok: true,
        async blob() {
          await options.onResponseBody?.(endpoint);
          if (options.failBodies?.[endpoint]?.shift())
            throw new Error('generation');
          if (endpoint === 'music' || endpoint === 'speech') {
            const blob = new Blob([endpoint + '-' + audioBlobs.length], {
              type: 'audio/mpeg',
            });
            audioBlobs.push(blob);
            return blob;
          }
          if (endpoint === 'tartan') {
            const blob = new Blob(['server-tartan'], { type: 'image/svg+xml' });
            tartanBlobs.push(blob);
            return blob;
          }
          const blob = new Blob(['completed-image-' + artBlobs.length], {
            type: 'image/png',
          });
          artBlobs.push(blob);
          return blob;
        },
      };
    },
    async tartanImage(blob) {
      assert.ok(
        tartanBlobs.includes(blob),
        'Rasterize the actual server SVG, rather than another tartan.',
      );
      calls.push({ kind: 'rasterize' });
      await options.onRasterize?.();
      const image = new Blob(['rasterized-server-tartan'], {
        type: 'image/png',
      });
      artBlobs.push(image);
      return image;
    },
    go(view) {
      sandbox.view = states.view = view;
    },
    chooseGift(next) {
      calls.push({ kind: 'choose-gift', giftType: next });
      sandbox.input = { ...sandbox.input, giftType: next };
      sandbox.view = states.view = 'culture';
    },
    async visitSession(refresh) {
      calls.push({ kind: 'visit', refresh });
      await options.onVisit?.(refresh);
      return { remaining: 9, used: 1, limit: 10, period: 'day' };
    },
  };
  for (const name of [
    'ArtBlocked',
    'Error',
    'Notice',
    'SavedId',
    'SharedId',
    'CloudMessage',
    'Design',
    'Image',
    'Audio',
    'Format',
    'DarumaProgress',
    'DarumaOriginalImage',
    'Loading',
    'Input',
    'EncounterId',
    'View',
    'Allowance',
    'Saved',
    'ShowGiftLink',
    'SwitchingGift',
  ]) {
    const key = name[0].toLowerCase() + name.slice(1);
    sandbox['set' + name] = (value) => {
      const next =
        typeof value === 'function'
          ? value(states[key] ?? sandbox[key])
          : value;
      sandbox[key] = states[key] = next;
    };
  }
  Object.defineProperty(sandbox, 'completeMedia', {
    get: () => sandbox.exports.isComplete(),
  });
  vm.runInNewContext(callbackSource, sandbox, {
    filename: pagePath + ':callbacks',
  });
  sandbox.isGenerationScope = sandbox.exports.isGenerationScope;
  sandbox.assertGenerationScope = sandbox.exports.assertGenerationScope;
  sandbox.createdSaver.current = saver = sandbox.exports.makeSaver();
  sandbox.request = sandbox.exports.request;
  sandbox.ensureCompletedGiftSaved = sandbox.exports.ensureCompletedGiftSaved;
  return {
    calls,
    states,
    selectedInput,
    readyDesign,
    sandbox,
    written,
    saver,
    options,
    get image() {
      return artBlobs.at(-1);
    },
    get audio() {
      return audioBlobs.at(-1);
    },
    endpoints() {
      return calls
        .filter((item) => item.kind === 'request')
        .map((item) => item.endpoint);
    },
    async invoke(name = 'create', ...args) {
      await sandbox.exports[name](...args);
      await Promise.resolve();
    },
    async autoSave() {
      sandbox.exports.autoSave();
      await saver.ensureSaved().catch(() => {});
      await Promise.resolve();
    },
  };
}
async function executeCreate(country, colors, options) {
  const result = createHarness(country, colors, options);
  await result.invoke();
  return result;
}
function requests(result) {
  return result.calls.filter((item) => item.kind === 'request');
}
function expectedEndpoints(kind) {
  return kind === 'tartan'
    ? ['design', 'tartan']
    : kind === 'calypso'
      ? ['design', 'music', 'art']
      : kind === 'robber'
        ? ['design', 'speech', 'art']
        : ['design', 'art'];
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

for (const fixture of [
  {
    hook: 'onPhotoColors',
    giftType: 'alebrije',
    country: 'mexico',
    photo: true,
    endpoints: [],
  },
  { hook: 'onEncounter', giftType: 'kanji', country: 'japan', endpoints: [] },
  { hook: 'onVisit', giftType: 'kanji', country: 'japan', endpoints: [] },
  {
    hook: 'onBlobData',
    giftType: 'alebrije',
    country: 'mexico',
    photo: true,
    endpoints: [],
  },
  {
    hook: 'onResponseBody',
    endpoint: 'design',
    giftType: 'kanji',
    country: 'japan',
    endpoints: ['design'],
  },
  {
    hook: 'onResponseBody',
    endpoint: 'music',
    giftType: 'calypso',
    country: 'trinidad',
    endpoints: ['design', 'music'],
  },
  {
    hook: 'onAssembly',
    giftType: 'calypso',
    country: 'trinidad',
    endpoints: ['design', 'music'],
  },
  {
    hook: 'onResponseBody',
    endpoint: 'art',
    giftType: 'kanji',
    country: 'japan',
    endpoints: ['design', 'art'],
  },
  {
    hook: 'onRasterize',
    giftType: 'tartan',
    country: 'scotland',
    endpoints: ['design', 'tartan'],
  },
]) {
  void test(
    'changing account during ' +
      fixture.hook +
      (fixture.endpoint ? ':' + fixture.endpoint : '') +
      ' cannot continue the old generation',
    async () => {
      const entered = deferred(),
        release = deferred();
      const result = createHarness(fixture.country, palette, {
        giftType: fixture.giftType,
        photo: fixture.photo,
        [fixture.hook]: async (endpoint) => {
          if (fixture.endpoint && fixture.endpoint !== endpoint) return;
          entered.resolve();
          await release.promise;
        },
      });
      const pending = result.invoke();
      await entered.promise;
      result.sandbox.currentScope = 'scope-B';
      release.resolve();
      await pending;
      assert.deepEqual(result.endpoints(), fixture.endpoints);
      assert.equal(result.states.image, null);
      assert.equal(result.states.audio, null);
      assert.equal(
        result.states.error,
        null,
        'A cancelled old screen must not report an error for the new account.',
      );
      assert.equal(
        result.calls.some((call) => call.kind === 'play'),
        false,
      );
      assert.equal(
        result.calls.some((call) => call.kind === 'visit' && call.refresh),
        false,
      );
      await result.autoSave();
      assert.equal(result.written.length, 0);
    },
  );
}

void test('callbacks retained by an old Home cannot start a request, save, share or Daruma edit for the new account', async () => {
  const result = await executeCreate('japan', [], { giftType: 'daruma' });
  result.sandbox.currentScope = 'scope-B';
  const count = result.calls.length;
  await assert.rejects(
    result.invoke('request', 'art', result.selectedInput, result.readyDesign),
    /Collection changed/,
  );
  await result.invoke('create');
  await result.invoke('retryArt');
  await result.invoke('makeMusic');
  await result.invoke('share');
  await result.invoke('anotherGift', 'kanji');
  await assert.rejects(
    result.invoke('completeDaruma', new Blob(['two-eyes']), {
      x: 0.3,
      y: 0.4,
      radius: 0.02,
    }),
    /Collection changed/,
  );
  await result.autoSave();
  assert.equal(result.calls.length, count);
  assert.equal(result.written.length, 0);
  assert.equal(result.states.showGiftLink, undefined);
  assert.equal(result.states.error, null);
});

void test('a queued saver write is pinned before saveGift can adopt another account scope', async () => {
  const result = await executeCreate('japan', [], { giftType: 'kanji' });
  const pending = result.invoke('share');
  result.sandbox.currentScope = 'scope-B';
  await pending;
  assert.equal(result.written.length, 0);
  assert.equal(
    result.calls.some((call) => call.kind === 'storage'),
    false,
  );
  assert.equal(result.states.showGiftLink, undefined);
  assert.equal(result.states.error, null);
});

void test('a completed old save does not reopen sharing or navigate another gift after an account switch', async () => {
  const entered = deferred(),
    release = deferred();
  const result = await executeCreate('japan', [], {
    giftType: 'kanji',
    onStorage: async () => {
      entered.resolve();
      await release.promise;
    },
  });
  const pending = result.invoke('anotherGift', 'kamon');
  await entered.promise;
  result.sandbox.currentScope = 'scope-B';
  release.resolve();
  await pending;
  assert.equal(
    result.calls.some((call) => call.kind === 'choose-gift'),
    false,
  );
  assert.equal(result.states.showGiftLink, undefined);
  assert.equal(result.states.saved.length, 0);
});

void test('creating waits for a spoken name before any generation, media or save work', async () => {
  const result = await executeCreate('mexico', [], {
    giftType: 'alebrije',
    nameVoiceBusy: true,
  });
  assert.deepEqual(result.calls, []);
  assert.deepEqual(result.endpoints(), []);
  assert.equal(result.states.design, null);
  assert.equal(result.states.loading, null);
});

void test('new gifts use the interface language and one name input, without sending a hidden legacy pronunciation hint', async () => {
  for (const [country, kinds] of Object.entries(creationGiftTypesByCountry)) {
    for (const giftType of kinds) {
      const result = await executeCreate(country, palette, {
        giftType,
        locale: 'pt',
        pronunciation: 'HIDDEN_LEGACY_PRONUNCIATION',
        spokenLanguage: 'ar-SA',
      });
      assert.equal(result.states.error, null, giftType);
      assert.ok(requests(result).length > 0, giftType);
      for (const request of requests(result)) {
        assert.equal(request.details.language, 'pt', giftType);
        assert.equal(request.details.pronunciation, '', giftType);
        assert.equal(request.details.spokenLanguage, 'ar-SA', giftType);
        assert.equal(request.details.name, result.selectedInput.name, giftType);
      }
      assert.equal(result.states.input.language, 'pt', giftType);
      assert.equal(
        result.selectedInput.language,
        'ja',
        'Original input is not mutated.',
      );
      assert.equal(
        result.selectedInput.pronunciation,
        'HIDDEN_LEGACY_PRONUNCIATION',
      );
      assert.equal(
        result.states.input.pronunciation,
        'HIDDEN_LEGACY_PRONUNCIATION',
        'The saved input/draft is preserved; only creative requests exclude the old hint.',
      );
      if (giftType === 'daruma')
        assert.equal(requests(result)[0].details.wish, 'Keep exploring');
    }
  }
});

void test('image and song retries omit the old pronunciation without erasing the saved recipient input', async () => {
  for (const [country, giftType, failed, retry] of [
    ['japan', 'kanji', 'art', 'retryArt'],
    ['trinidad', 'calypso', 'music', 'makeMusic'],
  ]) {
    const result = await executeCreate(country, [], {
      giftType,
      pronunciation: 'OLD_READING_NOT_A_NEW_INPUT',
      spokenLanguage: 'ar-SA',
      failures: { [failed]: [{ code: 'generation' }] },
    });
    assert.equal(result.states.error, 'generation');
    await result.invoke(retry);
    assert.equal(result.states.error, null);
    for (const request of requests(result)) {
      assert.equal(request.details.pronunciation, '');
      assert.equal(request.details.name, result.selectedInput.name);
      assert.equal(request.details.spokenLanguage, 'ar-SA');
    }
    await result.autoSave();
    assert.equal(
      result.written.at(-1).input.pronunciation,
      'OLD_READING_NOT_A_NEW_INPUT',
    );
  }
});

void test('moderation still compares the original draft when creative requests omit its legacy pronunciation', async () => {
  const result = await executeCreate('japan', [], {
    giftType: 'kanji',
    pronunciation: 'PRESERVED_LEGACY_INPUT',
    failures: { design: [{ status: 400, code: 'moderation' }] },
  });
  assert.equal(result.states.artBlocked, true);
  assert.equal(requests(result)[0].details.pronunciation, '');
  assert.equal(
    result.sandbox.blockedDraft.current.input,
    JSON.stringify(result.sandbox.input),
  );
  const previous = result.endpoints();
  await result.invoke('create');
  assert.deepEqual(
    result.endpoints(),
    previous,
    'The unchanged blocked draft does not trigger another paid request.',
  );
});

for (const [country, kinds] of Object.entries(creationGiftTypesByCountry))
  for (const giftType of kinds) {
    for (const colors of giftType === 'tartan'
      ? [palette]
      : [[], [palette[0]]]) {
      void test(`${country}/${giftType}: ${colors.length} colors reach the correct media and complete format`, async () => {
        const result = await executeCreate(country, colors, { giftType });
        assert.deepEqual(result.endpoints(), expectedEndpoints(giftType));
        assert.equal(result.states.design, result.readyDesign);
        assert.equal(result.states.view, 'result');
        assert.equal(result.states.error, null);
        assert.equal(result.states.loading, null);
        assert.equal(result.states.image, result.image);
        assert.equal(
          result.states.audio,
          ['calypso', 'robber'].includes(giftType) ? result.audio : null,
        );
        assert.equal(
          result.states.format,
          giftType === 'kaavad' ? 'kaavad-v1' : undefined,
          'Only the three-panel Kaavad renderer uses its special format.',
        );
        assert.ok(
          requests(result).every(
            (item) =>
              item.details.country === country &&
              item.details.giftType === giftType,
          ),
        );
        assert.equal(
          result.calls.filter((item) => item.kind === 'play').length,
          1,
        );
        assert.equal(
          result.calls.find((item) => item.kind === 'play').country,
          country,
        );
        assert.ok(
          result.calls.some(
            (item) => item.kind === 'visit' && item.refresh === true,
          ),
        );
        assert.equal(result.sandbox.exports.isComplete(), true);
        assert.equal(result.sandbox.exports.isShareDisabled(), false);
      });
    }
    void test(`${giftType}: a previous photo is only included on allowed design/art requests`, async () => {
      const result = await executeCreate(
        country,
        giftType === 'tartan' ? palette : [],
        { giftType, photo: true },
      );
      const assembled = result.calls.filter(
        (item) => item.kind === 'assemble-audio',
      );
      assert.equal(assembled.length, giftType === 'calypso' ? 1 : 0);
      if (giftType === 'calypso') {
        assert.notEqual(
          result.states.audio,
          assembled[0].voice,
          'The shared song includes the local intro, rather than the provider vocals alone.',
        );
        assert.equal(result.states.audio.type, 'audio/wav');
      }
      const allowed = photoKinds.has(giftType);
      assert.equal(
        result.calls.filter((item) => item.kind === 'photo-colors').length,
        allowed ? 1 : 0,
      );
      const design = requests(result)[0];
      assert.deepEqual(
        design.details.photoColors,
        allowed ? [palette[0]] : undefined,
      );
      for (const item of requests(result)) {
        const withPhoto = allowed && ['design', 'art'].includes(item.endpoint);
        assert.equal(
          Object.hasOwn(item.body, 'photo'),
          withPhoto,
          giftType + '/' + item.endpoint,
        );
        assert.equal(item.body.usePhoto, withPhoto ? true : undefined);
      }
      if (allowed)
        assert.ok(
          result.calls.findIndex((item) => item.kind === 'photo-colors') <
            result.calls.findIndex((item) => item.endpoint === 'design'),
        );
    });
  }

void test('deselecting an available photo never uploads or processes it, including an allowed photo gift', async () => {
  const result = await executeCreate('mexico', [], {
    giftType: 'alebrije',
    photo: true,
    usePhoto: false,
  });
  assert.deepEqual(result.endpoints(), ['design', 'art']);
  assert.equal(
    result.calls.some(
      (item) => item.kind === 'photo-colors' || item.kind === 'photo-body',
    ),
    false,
  );
  assert.ok(
    requests(result).every((item) => !Object.hasOwn(item.body, 'photo')),
  );
});

for (const colors of [[], [palette[0]], palette.slice(0, 2)])
  void test(`tartan: ${colors.length} colors cannot complete a weave`, async () => {
    const result = await executeCreate('scotland', colors, {
      giftType: 'tartan',
    });
    assert.deepEqual(result.endpoints(), ['design']);
    assert.equal(result.states.design, null);
    assert.ok(result.states.error);
    assert.equal(result.states.image, null);
    assert.equal(result.states.loading, null);
    assert.equal(result.calls.filter((item) => item.kind === 'play').length, 0);
    assert.ok(
      result.calls.some(
        (item) => item.kind === 'visit' && item.refresh === true,
      ),
    );
  });
void test('tartan uses the server palette, personal weave marker and actual rasterized SVG', async () => {
  const result = await executeCreate('scotland', palette, {
    giftType: 'tartan',
  });
  const media = requests(result).find((item) => item.endpoint === 'tartan');
  assert.equal(media.details.colorA, palette[0]);
  assert.equal(media.details.colorB, palette[1]);
  assert.equal(media.details.colorC, palette[2]);
  assert.equal(media.details.scottishConnection.weave, 'personal-v2');
  assert.deepEqual(media.design, result.readyDesign);
  assert.equal(
    result.calls.filter((item) => item.kind === 'rasterize').length,
    1,
  );
  assert.equal(result.states.image, result.image);
  assert.equal(result.states.error, null);
});
for (const invalid of ['missingDesign', 'invalidJSON'])
  void test(`invalid description (${invalid}) cannot trigger paid media or completion sound`, async () => {
    const result = await executeCreate('mexico', [], {
      giftType: 'alebrije',
      [invalid]: true,
    });
    assert.deepEqual(result.endpoints(), ['design']);
    assert.ok(result.states.error);
    assert.equal(result.states.design, null);
    assert.equal(result.states.image, null);
    assert.equal(result.states.loading, null);
    assert.equal(result.calls.filter((item) => item.kind === 'play').length, 0);
  });
void test('a media failure retains the exact generated description, releases loading and never plays completion', async () => {
  const result = await executeCreate('mexico', [], {
    giftType: 'alebrije',
    mediaError: 'generation',
  });
  assert.deepEqual(result.endpoints(), ['design', 'art']);
  assert.equal(result.states.design, result.readyDesign);
  assert.equal(result.states.error, 'generation');
  assert.equal(result.states.image, null);
  assert.equal(result.states.loading, null);
  assert.equal(result.calls.filter((item) => item.kind === 'play').length, 0);
  assert.ok(
    result.calls.some((item) => item.kind === 'visit' && item.refresh === true),
  );
});

for (const [giftType, endpoint] of [
  ['calypso', 'music'],
  ['robber', 'speech'],
]) {
  void test(`${giftType}: the paid audio finishes before its cover can start`, async () => {
    let release;
    const waiting = new Promise((resolve) => {
      release = resolve;
    });
    const result = createHarness('trinidad', [], {
      giftType,
      onRequest: (name) => (name === endpoint ? waiting : undefined),
    });
    const creating = result.invoke();
    for (let i = 0; i < 20 && !result.endpoints().includes(endpoint); i++)
      await Promise.resolve();
    assert.deepEqual(result.endpoints(), ['design', endpoint]);
    assert.equal(result.states.image, null);
    assert.equal(result.sandbox.exports.isShareDisabled(), true);
    release();
    await creating;
    assert.deepEqual(result.endpoints(), ['design', endpoint, 'art']);
    assert.equal(result.states.audio, result.audio);
    assert.equal(result.states.image, result.image);
  });
  for (const failure of [
    { status: 502, code: 'generation' },
    { status: 429, code: 'quota' },
    { status: 401, code: 'authorization' },
  ])
    void test(`${giftType}: failed ${failure.code} audio never triggers a cover or storage`, async () => {
      const result = await executeCreate('trinidad', [], {
        giftType,
        failures: { [endpoint]: [failure] },
      });
      assert.deepEqual(result.endpoints(), ['design', endpoint]);
      assert.equal(result.states.design, result.readyDesign);
      assert.equal(result.states.audio, null);
      assert.equal(result.states.image, null);
      assert.equal(result.states.error, failure.code);
      assert.equal(result.states.loading, null);
      assert.equal(result.sandbox.exports.isComplete(), false);
      assert.equal(result.sandbox.exports.isShareDisabled(), true);
      await result.autoSave();
      assert.equal(result.written.length, 0);
      await result.invoke('retryArt');
      assert.deepEqual(
        result.endpoints(),
        ['design', endpoint],
        'Cover retry also waits for audio.',
      );
      assert.equal(
        result.calls.some((item) => item.kind === 'play'),
        false,
      );
    });
  void test(`${giftType}: a failed audio response body also stops the cover and remains retryable`, async () => {
    const result = await executeCreate('trinidad', [], {
      giftType,
      failBodies: { [endpoint]: [true] },
    });
    assert.deepEqual(result.endpoints(), ['design', endpoint]);
    assert.equal(result.states.audio, null);
    assert.equal(result.states.image, null);
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.error, 'generation');
    assert.equal(result.states.loading, null);
    await result.invoke('makeMusic');
    assert.deepEqual(result.endpoints(), ['design', endpoint, endpoint, 'art']);
    assert.equal(result.states.audio, result.audio);
    assert.equal(result.states.image, result.image);
    assert.equal(result.states.error, null);
  });
  void test(`${giftType}: retrying failed audio reuses the description, then creates the cover and saves the captured giver`, async () => {
    const result = await executeCreate('trinidad', [], {
      giftType,
      failures: { [endpoint]: [{ code: 'generation' }] },
    });
    const originalProfile = result.sandbox.generationProfile.current;
    result.sandbox.profile = {
      ...result.sandbox.profile,
      name: 'Changed after generation',
      socials: [{ type: 'instagram', username: 'changed' }],
    };
    await result.invoke('makeMusic');
    assert.deepEqual(result.endpoints(), ['design', endpoint, endpoint, 'art']);
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.audio, result.audio);
    assert.equal(result.states.image, result.image);
    assert.equal(result.states.error, null);
    assert.equal(result.sandbox.exports.isShareDisabled(), false);
    await result.autoSave();
    assert.equal(result.written.length, 1);
    const saved = result.written[0];
    assert.equal(saved.input.giftType, giftType);
    assert.equal(saved.design, result.readyDesign);
    assert.equal(saved.audio, result.audio);
    assert.equal(saved.image, result.image);
    assert.equal(saved.giverProfile.name, originalProfile.name);
    assert.equal(saved.giverSocials[0].username, 'maya');
    await result.invoke('share');
    assert.equal(
      result.written.length,
      1,
      'Sharing a just-saved retry joins that saved identity.',
    );
    assert.equal(result.states.showGiftLink, true);
    assert.equal(result.states.savedId, saved.id);
  });
  void test(`${giftType}: a failed cover retains its audio and cover retry never pays for that audio again`, async () => {
    const result = await executeCreate('trinidad', [], {
      giftType,
      failures: { art: [{ code: 'generation' }] },
    });
    const originalAudio = result.states.audio;
    assert.ok(originalAudio instanceof Blob);
    assert.equal(result.states.image, null);
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.error, 'generation');
    assert.equal(
      result.calls.some((item) => item.kind === 'play'),
      false,
    );
    await result.autoSave();
    assert.equal(
      result.written.length,
      giftType === 'calypso' ? 1 : 0,
      'Only a complete audio-only Calypso can already be kept.',
    );
    const previousId = result.written[0]?.id;
    await result.invoke('retryArt');
    assert.deepEqual(result.endpoints(), ['design', endpoint, 'art', 'art']);
    assert.equal(result.states.audio, originalAudio);
    assert.equal(result.states.image, result.image);
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.loading, null);
    assert.equal(result.states.error, null);
    await result.autoSave();
    const saved = result.written.at(-1);
    assert.equal(saved.audio, originalAudio);
    assert.equal(saved.image, result.image);
    if (previousId)
      assert.equal(
        saved.id,
        previousId,
        'Completing a cover updates the same local gift.',
      );
  });
  void test(`${giftType}: redoing audio keeps an existing cover, and another failed retry keeps both previous media`, async () => {
    const options = { giftType, failures: {} };
    const result = await executeCreate('trinidad', [], options);
    const originalImage = result.states.image,
      oldAudio = result.states.audio;
    await result.invoke('makeMusic');
    assert.deepEqual(result.endpoints(), ['design', endpoint, 'art', endpoint]);
    assert.equal(result.states.image, originalImage);
    assert.notEqual(result.states.audio, oldAudio);
    const replacementAudio = result.states.audio;
    options.failures[endpoint] = [{ code: 'generation' }];
    await result.invoke('makeMusic');
    assert.deepEqual(result.endpoints(), [
      'design',
      endpoint,
      'art',
      endpoint,
      endpoint,
    ]);
    assert.equal(result.states.audio, replacementAudio);
    assert.equal(result.states.image, originalImage);
    assert.equal(result.states.error, 'generation');
    assert.equal(result.states.loading, null);
  });
}

void test('a failed Calypso intro mix never starts its cover, and retry saves the assembled song', async () => {
  const result = await executeCreate('trinidad', [], {
    giftType: 'calypso',
    mixFailures: [true],
  });
  assert.deepEqual(result.endpoints(), ['design', 'music']);
  assert.equal(result.states.audio, null);
  assert.equal(result.states.image, null);
  assert.equal(result.states.design, result.readyDesign);
  assert.equal(result.states.error, 'generation');
  assert.equal(result.states.loading, null);
  assert.equal(result.sandbox.exports.isShareDisabled(), true);
  await result.autoSave();
  assert.equal(result.written.length, 0);
  await result.invoke('makeMusic');
  assert.deepEqual(result.endpoints(), ['design', 'music', 'music', 'art']);
  assert.equal(
    result.calls.filter((item) => item.kind === 'assemble-audio').length,
    2,
  );
  assert.equal(result.states.audio, result.audio);
  assert.equal(result.states.audio.type, 'audio/wav');
  assert.equal(result.states.error, null);
  await result.autoSave();
  const saved = result.written[0];
  assert.equal(saved.audio, result.states.audio);
  await result.invoke('share');
  assert.equal(result.written.length, 1);
  assert.equal(result.states.savedId, saved.id);
});

void test('a non-audio gift cannot enter the paid music/speech retry path', async () => {
  const result = await executeCreate('trinidad', [], { giftType: 'steelpan' });
  await result.invoke('makeMusic');
  assert.deepEqual(result.endpoints(), ['design', 'art']);
});
for (const [country, giftType] of [
  ['india', 'kaavad'],
  ['india', 'sari'],
  ['scotland', 'tartan'],
])
  void test(`${giftType}: cover retry retains the exact design and only Kaavad enables the three-panel format`, async () => {
    const endpoint = giftType === 'tartan' ? 'tartan' : 'art';
    const result = await executeCreate(
      country,
      giftType === 'tartan' ? palette : [],
      { giftType, failures: { [endpoint]: [{ code: 'generation' }] } },
    );
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.image, null);
    assert.equal(result.states.format, undefined);
    await result.invoke('retryArt');
    assert.deepEqual(result.endpoints(), ['design', endpoint, endpoint]);
    assert.equal(result.states.design, result.readyDesign);
    assert.equal(result.states.image, result.image);
    assert.equal(
      result.states.format,
      giftType === 'kaavad' ? 'kaavad-v1' : undefined,
    );
    assert.equal(result.states.loading, null);
    assert.equal(result.states.error, null);
  });
void test('a stale route cannot generate another country’s gifts after the registered profile changed', async () => {
  const result = await executeCreate('japan', [], {
    giftType: 'kanji',
    profileCountry: 'mexico',
  });
  assert.deepEqual(result.endpoints(), []);
  assert.equal(result.states.view, 'country');
  assert.equal(
    result.calls.some(
      (item) => item.kind === 'play' || item.kind === 'storage',
    ),
    false,
  );
});
void test('auto-save waits for complete media, and sharing is disabled while generation is still busy', async () => {
  const result = createHarness('trinidad', [], { giftType: 'robber' });
  result.sandbox.design = result.readyDesign;
  result.sandbox.generationProfile.current = { ...result.sandbox.profile };
  result.sandbox.view = 'result';
  await result.autoSave();
  assert.equal(result.written.length, 0);
  result.sandbox.image = new Blob(['cover']);
  await result.autoSave();
  assert.equal(result.written.length, 0);
  assert.equal(result.sandbox.exports.isShareDisabled(), true);
  result.sandbox.audio = new Blob(['voice']);
  result.sandbox.loading = 'painting';
  assert.equal(result.sandbox.exports.isComplete(), true);
  assert.equal(result.sandbox.exports.isShareDisabled(), true);
  await result.autoSave();
  assert.equal(result.written.length, 0);
  result.sandbox.loading = null;
  assert.equal(result.sandbox.exports.isShareDisabled(), false);
  await result.autoSave();
  assert.equal(result.written.length, 1);
});

void test('Daruma completion updates the same saved gift, preserves its original artwork and replaces a stale share link', async () => {
  const result = await executeCreate('japan', [], { giftType: 'daruma' });
  await result.autoSave();
  const before = result.saver.current();
  const original = result.image;
  const completed = new Blob(['two-eyes'], { type: 'image/png' });
  result.sandbox.sharedId = 'old-public-link';
  result.sandbox.renderedRevision = result.sandbox.generationRevision.current;
  await result.invoke('completeDaruma', completed, {
    x: 0.3,
    y: 0.45,
    radius: 0.02,
  });
  assert.equal(result.saver.current().id, before.id);
  assert.equal(result.saver.current().image, completed);
  assert.equal(result.saver.current().darumaOriginalImage, original);
  assert.equal(result.saver.current().daruma.status, 'fulfilled');
  assert.equal(result.states.sharedId, null);
  assert.equal(result.saver.current().sharedId, undefined);
  await result.autoSave();
  await result.invoke('share');
  assert.equal(result.states.savedId, before.id);
  assert.equal(result.states.showGiftLink, true);
  assert.equal(result.written.at(-1).image, completed);
  assert.equal(result.written.at(-1).darumaOriginalImage, original);
  assert.equal(result.written.at(-1).daruma.status, 'fulfilled');
});

void test('Daruma completion refuses a dialog belonging to an earlier generation', async () => {
  const result = await executeCreate('japan', [], { giftType: 'daruma' });
  result.sandbox.renderedRevision = result.sandbox.generationRevision.current;
  result.sandbox.generationRevision.current += 1;
  await assert.rejects(
    result.invoke('completeDaruma', new Blob(['old']), {
      x: 0.3,
      y: 0.45,
      radius: 0.02,
    }),
    /changed/,
  );
  assert.equal(result.written.length, 0);
});

void test('another gift first saves the completed result, retains recipient input, and cannot select another country’s gift', async () => {
  const result = await executeCreate('japan', [], { giftType: 'kanji' });
  await result.invoke('anotherGift', 'alebrije');
  assert.equal(result.written.length, 0);
  await result.invoke('anotherGift', 'kamon');
  assert.equal(result.written.length, 1);
  assert.equal(result.states.view, 'culture');
  assert.equal(result.sandbox.input.giftType, 'kamon');
  assert.equal(result.sandbox.input.name, result.selectedInput.name);
  assert.equal(
    result.sandbox.input.meetingPlace,
    result.selectedInput.meetingPlace,
  );
  assert.equal(result.states.switchingGift, false);
  assert.ok(
    result.calls.findIndex((call) => call.kind === 'storage') <
      result.calls.findIndex((call) => call.kind === 'choose-gift'),
  );
});

void test('a failed save keeps another-gift navigation on the completed result and releases its busy state', async () => {
  const result = await executeCreate('japan', [], {
    giftType: 'kanji',
    storageError: true,
  });
  await result.invoke('anotherGift', 'kamon');
  assert.equal(result.states.view, 'result');
  assert.equal(result.sandbox.input.giftType, 'kanji');
  assert.equal(result.states.error, 'storage');
  assert.equal(result.states.switchingGift, false);
  assert.equal(
    result.calls.some((call) => call.kind === 'choose-gift'),
    false,
  );
});
