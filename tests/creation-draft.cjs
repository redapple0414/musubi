/* oxlint-disable typescript/no-require-imports -- Isolated browser-draft persistence contracts without browser or AI calls. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');

const giftTypes = new Module('draft-gift-types');
giftTypes._compile(
  ts.transpileModule(fs.readFileSync('lib/gift-types.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'draft-gift-types.js',
);
const scotland = new Module('draft-scotland-validation');
scotland.require = () => ({ default: [] });
scotland._compile(
  ts.transpileModule(fs.readFileSync('lib/scotland.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'draft-scotland-validation.js',
);
const spokenModule = new Module('spoken-language-tests');
spokenModule._compile(
  ts.transpileModule(fs.readFileSync('lib/spoken-language.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'spoken-language.js',
);
const source = new Module('creation-draft-tests');
source.require = (name) => {
  if (name === './spoken-language') return spokenModule.exports;
  if (name === './i18n')
    return {
      isLocale: (value) => ['en', 'ja', 'es', 'pt', 'hi'].includes(value),
    };
  if (name === './gifts')
    return {
      isCountry: (value) =>
        ['japan', 'scotland', 'india', 'mexico', 'trinidad'].includes(value),
    };
  if (name === './scotland') return scotland.exports;
  if (name === './gift-types') return giftTypes.exports;
  throw new Error('Unexpected import: ' + name);
};
source._compile(
  ts.transpileModule(fs.readFileSync('lib/creation-draft.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'creation-draft.js',
);
const {
  createCreationDraftStore,
  parseCreationDraft,
  shouldRestoreCreationDraft,
  CREATION_DRAFT_TTL,
} = source.exports;
const input = {
  country: 'japan',
  name: 'Alex',
  likes: 'The sea',
  wish: 'A good journey',
  pronunciation: 'アレックス',
  meetingPlace: 'Nagoya',
  recipientCountry: 'Scotland',
  language: 'pt',
  giver: 'Current profile',
  giverLikes: '',
  colorA: '#276269',
  colorB: '#bf8837',
};

function harness() {
  const values = new Map();
  const images = new Map();
  let clock = 123_000;
  let serial = 0;
  let writes = 0;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const photos = {
    read: async (id) => images.get(id),
    write: async (item) => {
      writes++;
      images.set(item.id, structuredClone(item));
    },
    remove: async (id) => {
      images.delete(id);
    },
  };
  const load = () =>
    createCreationDraftStore(
      storage,
      photos,
      () => clock,
      () => 'draft-' + ++serial,
    );
  return {
    values,
    images,
    storage,
    photos,
    load,
    writes: () => writes,
    advance: (ms) => {
      clock += ms;
    },
  };
}

void test('full-page navigation restores typed fields, recipient language, gift culture and optional photo settings', async () => {
  const h = harness();
  const original = h.load();
  const photo = new Blob(['private portrait'], { type: 'image/jpeg' });
  original.save(
    { ...input, country: 'mexico' },
    'make',
    photo,
    false,
    'a'.repeat(32),
  );
  await original.settled();
  const nextPage = h.load();
  const draft = nextPage.read();
  assert.equal(draft.stage, 'make');
  assert.equal(draft.input.country, 'mexico');
  assert.equal(draft.input.language, 'pt');
  assert.equal(draft.input.name, 'Alex');
  assert.equal(draft.input.pronunciation, 'アレックス');
  assert.equal(draft.input.meetingPlace, 'Nagoya');
  assert.equal(draft.encounterId, 'a'.repeat(32));
  assert.equal(draft.usePhoto, false);
  assert.equal(
    Object.hasOwn(draft.input, 'giver'),
    false,
    'current sender profile is hydrated separately',
  );
  const restored = await nextPage.readPhoto(draft);
  assert.equal(await restored.text(), 'private portrait');
  nextPage.save(
    { ...input, country: 'mexico', likes: 'Changed after restore' },
    'make',
    restored,
    false,
  );
  await nextPage.settled();
  assert.equal(
    h.writes(),
    1,
    'editing text does not repeatedly clone the portrait',
  );
});

void test('an explicit different gift, encounter, or saved route takes priority over the draft', () => {
  const h = harness();
  const store = h.load();
  store.save(input, 'make', null, true);
  const draft = store.read();
  assert.equal(shouldRestoreCreationDraft(draft, {}), true);
  assert.equal(shouldRestoreCreationDraft(draft, { country: 'japan' }), true);
  assert.equal(shouldRestoreCreationDraft(draft, { country: 'india' }), false);
  assert.equal(shouldRestoreCreationDraft(draft, { encounter: true }), false);
  assert.equal(shouldRestoreCreationDraft(draft, { saved: true }), false);
  assert.equal(shouldRestoreCreationDraft(null, {}), false);
});

void test('independent tab storage does not restore another tab’s input', () => {
  const first = harness();
  first.load().save(input, 'make', null, true);
  assert.equal(harness().load().read(), null);
});

void test('expired, malformed, future-dated and oversized input drafts cannot restore', () => {
  const h = harness();
  const store = h.load();
  store.save(input, 'make', null, true);
  const valid = store.read();
  const now = valid.updatedAt;
  for (const invalid of [
    null,
    [],
    { ...valid, version: 2 },
    { ...valid, stage: 'result' },
    { ...valid, updatedAt: now + 1 },
    { ...valid, input: { ...valid.input, language: 'invalid' } },
    { ...valid, input: { ...valid.input, name: 'x'.repeat(61) } },
    { ...valid, input: { ...valid.input, pronunciation: 123 } },
  ]) {
    assert.equal(parseCreationDraft(invalid, now), null);
  }
  h.advance(CREATION_DRAFT_TTL);
  assert.equal(store.read(), null);
  assert.equal(h.load().read(), null);
});

void test('erasing meaningful input clears the draft while pronunciation-only and photo-only work is retained', async () => {
  const h = harness();
  const store = h.load();
  const empty = {
    ...input,
    name: '',
    likes: '',
    wish: '',
    pronunciation: '',
    meetingPlace: '',
    recipientCountry: '',
  };
  store.save({ ...empty, pronunciation: 'アレックス' }, 'make', null, true);
  assert.equal(store.read().input.name, '');
  assert.equal(store.read().input.pronunciation, 'アレックス');
  store.save(empty, 'make', null, true);
  assert.equal(store.read(), null);
  store.save(empty, 'make', new Blob(['photo'], { type: 'image/jpeg' }), true);
  await store.settled();
  assert.ok(await store.readPhoto(store.read()));
});

void test('completion or a new intentional gift clears a pending photo write in order', async () => {
  const h = harness();
  let finish;
  const write = h.photos.write;
  h.photos.write = async (item) => {
    await new Promise((resolve) => {
      finish = resolve;
    });
    await write(item);
  };
  const store = h.load();
  store.save(input, 'make', new Blob(['photo'], { type: 'image/jpeg' }), true);
  await Promise.resolve();
  store.clear();
  assert.equal(
    h.load().read(),
    null,
    'text is cleared synchronously before navigation',
  );
  finish();
  await store.settled();
  assert.equal(
    h.images.size,
    0,
    'the older write cannot recreate the cleared portrait',
  );
});

void test('a photo read that completes after reset cannot restore an old recipient portrait', async () => {
  const h = harness();
  const store = h.load();
  store.save(
    input,
    'make',
    new Blob(['old portrait'], { type: 'image/jpeg' }),
    true,
  );
  await store.settled();
  const draft = store.read();
  const oldRecord = [...h.images.values()][0];
  let finish;
  h.photos.read = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const restoring = store.readPhoto(draft);
  store.clear();
  store.save(
    { ...input, name: 'Someone else', country: 'india' },
    'culture',
    null,
    true,
  );
  finish(oldRecord);
  assert.equal(await restoring, null);
  assert.equal(store.read().input.name, 'Someone else');
  assert.equal(store.read().photoKey, undefined);
});

void test('blocked session storage and failed portrait storage leave normal form usage available', async () => {
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  const unavailable = {
    read: async () => {
      throw new Error('blocked');
    },
    write: async () => {
      throw new Error('blocked');
    },
    remove: async () => {},
  };
  const denied = createCreationDraftStore(blocked, unavailable);
  assert.doesNotThrow(() => denied.save(input, 'make', null, true));
  assert.equal(denied.read(), null);
  const h = harness();
  const store = createCreationDraftStore(h.storage, unavailable);
  store.save(input, 'make', new Blob(['photo'], { type: 'image/jpeg' }), true);
  await store.settled();
  assert.equal(store.read().input.name, 'Alex');
  assert.equal(await store.readPhoto(store.read()), null);
});

void test('all five cultures restore and country-specific details survive navigation', () => {
  const h = harness();
  const store = h.load();
  for (const country of ['japan', 'scotland', 'india', 'mexico', 'trinidad']) {
    store.save({ ...input, country }, 'make', null, true);
    assert.equal(store.read().input.country, country);
  }
  store.save(
    {
      ...input,
      country: 'scotland',
      colorC: '#aabbcc',
      scottishConnection: {
        surname: 'Campbell',
        clan: 'Campbell',
        region: 'Argyll',
        weave: 'personal-v2',
      },
    },
    'make',
    null,
    true,
  );
  assert.deepEqual(store.read().input.scottishConnection, {
    surname: 'Campbell',
    clan: 'Campbell',
    region: 'Argyll',
    weave: 'personal-v2',
  });
  assert.equal(store.read().input.colorC, '#aabbcc');
  store.save(
    {
      ...input,
      country: 'trinidad',
      birthday: '2008-06-12',
      musicKind: 'calypso',
      timeOfDay: 'night',
      dance: 'jump',
    },
    'make',
    null,
    true,
  );
  const restored = store.read();
  assert.equal(restored.input.birthday, '2008-06-12');
  assert.equal(restored.input.musicKind, 'calypso');
  assert.equal(restored.input.timeOfDay, 'night');
  assert.equal(restored.input.dance, 'jump');
  assert.equal(
    parseCreationDraft(
      {
        ...restored,
        input: { ...restored.input, country: 'unknown' },
      },
      restored.updatedAt,
    ),
    null,
  );
  assert.equal(
    parseCreationDraft(
      {
        ...restored,
        input: { ...restored.input, scottishConnection: { surname: 123 } },
      },
      restored.updatedAt,
    ),
    null,
  );
});

void test('every selected gift type survives a full page load and only restores into its own requested gift', () => {
  const { creationGiftTypesByCountry } = giftTypes.exports;
  const allKinds = Object.values(creationGiftTypesByCountry).flat();
  for (const [country, kinds] of Object.entries(creationGiftTypesByCountry)) {
    for (const giftType of kinds) {
      const h = harness();
      const original = h.load();
      original.save({ ...input, country, giftType }, 'make', null, false);
      const restored = h.load().read();
      assert.equal(restored.input.giftType, giftType, giftType);
      assert.equal(restored.input.country, country, giftType);
      assert.equal(restored.stage, 'make', giftType);
      assert.equal(restored.input.name, input.name, giftType);
      assert.equal(restored.input.meetingPlace, input.meetingPlace, giftType);
      assert.equal(restored.usePhoto, false, giftType);
      assert.equal(shouldRestoreCreationDraft(restored, {}), true, giftType);
      assert.equal(
        shouldRestoreCreationDraft(restored, { country, gift: giftType }),
        true,
        giftType,
      );
      assert.equal(
        shouldRestoreCreationDraft(restored, { gift: giftType }),
        true,
        giftType,
      );
      for (const requested of allKinds)
        if (requested !== giftType)
          assert.equal(
            shouldRestoreCreationDraft(restored, { gift: requested }),
            false,
            `${giftType} cannot replace a requested ${requested}`,
          );
      assert.equal(
        shouldRestoreCreationDraft(restored, {
          gift: giftType,
          encounter: true,
        }),
        false,
      );
      assert.equal(
        shouldRestoreCreationDraft(restored, { gift: giftType, saved: true }),
        false,
      );
    }
  }
});

void test('an unfinished Loteria draft migrates to the Calavera culture step with its person, photo and preferences intact', async () => {
  for (const usePhoto of [false, true]) {
    const h = harness();
    const store = h.load();
    const photo = new Blob(['private recipient reference'], {
      type: 'image/jpeg',
    });
    store.save(
      {
        ...input,
        country: 'mexico',
        giftType: 'calavera',
        spokenLanguage: 'ar-SA',
      },
      'make',
      photo,
      usePhoto,
      'b'.repeat(32),
    );
    await store.settled();
    const original = store.read();
    const old = {
      ...original,
      input: { ...original.input, giftType: 'loteria' },
    };
    const raw = JSON.stringify(old);
    h.values.set('musubi-creation-draft-v1', raw);
    const nextPage = h.load();
    const restored = nextPage.read();
    assert.equal(restored.stage, 'culture');
    assert.deepEqual(restored.input, { ...old.input, giftType: 'calavera' });
    assert.equal(restored.updatedAt, old.updatedAt);
    assert.equal(restored.usePhoto, usePhoto);
    assert.equal(restored.photoKey, old.photoKey);
    assert.equal(restored.encounterId, old.encounterId);
    assert.equal(
      await (await nextPage.readPhoto(restored)).text(),
      'private recipient reference',
    );
    assert.equal(
      h.values.get('musubi-creation-draft-v1'),
      raw,
      'reading never rewrites a stored record',
    );
    assert.equal(old.input.giftType, 'loteria');
    for (const gift of ['loteria', 'calavera'])
      assert.equal(
        shouldRestoreCreationDraft(restored, { country: 'mexico', gift }),
        true,
      );
    for (const route of [
      { country: 'japan', gift: 'loteria' },
      { gift: 'papelpicado' },
      { gift: 'loteria', saved: true },
      { gift: 'loteria', encounter: true },
    ])
      assert.equal(shouldRestoreCreationDraft(restored, route), false);
    h.advance(CREATION_DRAFT_TTL);
    assert.equal(
      nextPage.read(),
      null,
      'migration never extends the existing expiry',
    );
  }
});

void test('only omitted legacy gift types use the original country default; explicit invalid types cannot restore', () => {
  const defaults = {
    japan: 'kanji',
    scotland: 'tartan',
    india: 'kaavad',
    mexico: 'alebrije',
    trinidad: 'calypso',
  };
  const h = harness();
  const store = h.load();
  store.save(input, 'make', null, true);
  const draft = store.read();
  for (const [country, expected] of Object.entries(defaults)) {
    const legacy = parseCreationDraft(
      { ...draft, input: { ...draft.input, country, giftType: undefined } },
      draft.updatedAt,
    );
    assert.equal(legacy.input.giftType, expected, country);
    for (const invalid of [null, '', 'unknown', 123, {}, ['kanji']])
      assert.equal(
        parseCreationDraft(
          { ...draft, input: { ...draft.input, country, giftType: invalid } },
          draft.updatedAt,
        ),
        null,
        `${country}/${JSON.stringify(invalid)}`,
      );
    for (const wrongCountry of Object.keys(defaults))
      if (wrongCountry !== country)
        assert.equal(
          parseCreationDraft(
            {
              ...draft,
              input: {
                ...draft.input,
                country,
                giftType: defaults[wrongCountry],
              },
            },
            draft.updatedAt,
          ),
          null,
          `${country}/${defaults[wrongCountry]}`,
        );
  }
});

void test('changing the selected gift retains typed recipient details but never restores the previous kind or portrait after reset', async () => {
  const h = harness();
  const store = h.load();
  const oldPhoto = new Blob(['old Alebrije reference'], { type: 'image/jpeg' });
  store.save(
    { ...input, country: 'mexico', giftType: 'alebrije' },
    'make',
    oldPhoto,
    true,
  );
  await store.settled();
  const oldDraft = store.read();
  assert.equal(
    shouldRestoreCreationDraft(oldDraft, {
      country: 'mexico',
      gift: 'talavera',
    }),
    false,
  );
  store.clear();
  store.save(
    { ...input, country: 'mexico', giftType: 'talavera' },
    'culture',
    null,
    false,
  );
  await store.settled();
  const next = h.load();
  const current = next.read();
  assert.equal(current.input.giftType, 'talavera');
  assert.equal(current.input.name, input.name);
  assert.equal(current.photoKey, undefined);
  assert.equal(await next.readPhoto(current), null);
  assert.equal(h.images.size, 0);
});

void test('an explicit spoken-language choice persists in a name draft and rejects invalid locale codes', () => {
  const h = harness();
  const value = { ...input, spokenLanguage: 'ar-SA' };
  const store = h.load();
  store.save(value, 'make', null, false);
  assert.equal(store.read().input.spokenLanguage, 'ar-SA');
  const draft = store.read();
  assert.equal(
    parseCreationDraft(
      { ...draft, input: { ...draft.input, spokenLanguage: 'xx-XX' } },
      draft.updatedAt,
    ),
    null,
  );
});
