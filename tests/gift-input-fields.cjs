/* oxlint-disable typescript/no-require-imports -- Exercise the checked-in field policy and save validator through a test-only TypeScript loader. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
// oxlint-disable-next-line typescript/no-deprecated -- Isolated CommonJS harness transpiles the actual production modules.
require.extensions['.ts'] = (module, filename) =>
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
const { giftInputFields, giftCreationInput } = require(
  path.join(root, 'lib/gift-input-fields.ts'),
);
const { creationGiftTypesByCountry, giftTypesByCountry } = require(
  path.join(root, 'lib/gift-types.ts'),
);
const { validateInput } = require(path.join(root, 'lib/gifts.ts'));

// Product contract: only these questions personalize each currently offered gift.
const expectedFields = {
  kanji: ['likes', 'place'],
  kamon: ['likes'],
  kimono: ['likes'],
  ukiyoe: ['likes', 'place', 'photo'],
  daruma: ['wish', 'photo'],
  creature: ['likes', 'photo'],
  tartan: ['likes', 'place', 'scotland'],
  bagpipe: ['likes'],
  illumination: ['likes'],
  luckenbooth: ['likes'],
  mehndi: ['likes'],
  sari: ['likes'],
  kaavad: ['likes', 'place', 'photo'],
  bollywood: ['likes', 'place', 'photo'],
  alebrije: ['likes', 'photo'],
  talavera: ['likes'],
  lucha: ['likes', 'place', 'photo'],
  calavera: ['likes', 'photo'],
  papelpicado: ['likes'],
  calypso: ['likes', 'place'],
  steelpan: ['likes'],
  moko: ['likes', 'photo'],
  robber: ['likes', 'place', 'photo'],
};
const fieldNames = [
  'likes',
  'wish',
  'place',
  'pronunciation',
  'photo',
  'scotland',
];
const currentGifts = Object.entries(creationGiftTypesByCountry).flatMap(
  ([country, kinds]) => kinds.map((kind) => ({ country, kind })),
);
function personalInput(country, giftType) {
  return {
    country,
    giftType,
    name: 'João',
    language: 'pt',
    likes: 'cycling and blue flowers',
    wish: 'Complete my first century ride',
    meetingPlace: 'Kyoto station',
    pronunciation: 'zhoo-OW',
    spokenLanguage: 'pt-BR',
    recipientCountry: 'BR',
    giver: 'Sam',
    giverLikes: 'jazz',
    colorA: '#276269',
    colorB: '#bf8837',
    photoColors: ['#563d7c'],
    ...(giftType === 'tartan'
      ? { scottishConnection: { weave: 'personal-v2' } }
      : {}),
  };
}

test('the field contract covers every current gift exactly once', () => {
  assert.equal(currentGifts.length, 23);
  assert.deepEqual(
    Object.keys(expectedFields).sort((left, right) =>
      left.localeCompare(right),
    ),
    currentGifts
      .map(({ kind }) => kind)
      .sort((left, right) => left.localeCompare(right)),
  );
});

for (const { country, kind } of currentGifts) {
  test(`${kind}: visible questions and creative input agree without changing the source`, () => {
    const visible = expectedFields[kind];
    assert.deepEqual(
      giftInputFields(kind),
      Object.fromEntries(
        fieldNames.map((field) => [field, visible.includes(field)]),
      ),
    );

    const source = personalInput(country, kind);
    const before = structuredClone(source);
    Object.freeze(source.photoColors);
    if (source.scottishConnection) Object.freeze(source.scottishConnection);
    Object.freeze(source);
    const creative = giftCreationInput(source);

    assert.notStrictEqual(creative, source);
    assert.deepEqual(creative, {
      ...before,
      likes: visible.includes('likes') ? before.likes : '',
      wish: visible.includes('wish') ? before.wish : '',
      meetingPlace: visible.includes('place') ? before.meetingPlace : '',
      pronunciation: '',
    });
    assert.deepEqual(source, before);
    // Identity, language and receipt metadata survive even when their questions
    // are hidden, including spoken-language data collected for another gift.
    for (const field of [
      'name',
      'language',
      'spokenLanguage',
      'recipientCountry',
    ])
      assert.equal(creative[field], before[field]);
  });
}

test('name-only input remains valid for every current gift in every display language', () => {
  for (const { country, kind } of currentGifts)
    for (const language of ['ja', 'en', 'es', 'pt', 'hi']) {
      const source = validateInput({
        country,
        giftType: kind,
        name: 'João',
        language,
      });
      const creative = giftCreationInput(source);
      assert.equal(creative.name, 'João');
      assert.equal(creative.language, language);
      assert.equal(creative.likes, '');
      assert.equal(creative.wish, '');
      assert.equal(creative.meetingPlace, '');
      assert.equal(creative.pronunciation, '');
    }
});

test('generation filtering does not erase saved personal details or retire legacy validation', () => {
  for (const [country, kinds] of Object.entries(giftTypesByCountry))
    for (const kind of kinds) {
      const source = personalInput(country, kind);
      const savedBefore = validateInput(source);
      giftCreationInput(source);
      const savedAfter = validateInput(source);
      assert.deepEqual(savedAfter, savedBefore);
      assert.equal(savedAfter.giftType, kind);
      assert.equal(savedAfter.likes, source.likes);
      assert.equal(savedAfter.wish, source.wish);
      assert.equal(savedAfter.meetingPlace, source.meetingPlace);
      assert.equal(savedAfter.recipientCountry, 'BR');
      assert.equal(savedAfter.pronunciation, 'zhoo-OW');
      assert.equal(savedAfter.spokenLanguage, 'pt-BR');
    }
  assert.equal(
    validateInput(personalInput('mexico', 'loteria')).giftType,
    'loteria',
  );
});
