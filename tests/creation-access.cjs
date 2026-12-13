/* oxlint-disable typescript/no-require-imports -- Execute access policy and real route entrypoints with isolated provider/cost boundaries. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const international = fs
  .readFileSync('lib/creation-access.ts', 'utf8')
  .includes('creationCulture');

function compile(file, imports = {}) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error('Unexpected import: ' + name);
  };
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
  return unit.exports;
}
const countries = {
  JP: 'japan',
  'GB-SCT': 'scotland',
  IN: 'india',
  MX: 'mexico',
  TT: 'trinidad',
};
const countryCode = (value) =>
  typeof value === 'string' && Object.hasOwn(countries, value)
    ? value
    : value === 'GB' || value === 'US' || value === 'FR'
      ? value
      : undefined;
const culture = international
  ? compile('lib/creation-culture.ts', {
      './country-language': { countryCode },
    })
  : {};
class APIError extends Error {
  constructor(message, status = 400, code = 'failed') {
    super(message);
    this.status = status;
    this.code = code;
  }
}
let profile = null;
const { assertCreationAccess } = compile('lib/creation-access.ts', {
  './creation-culture': culture,
  './own-profile': {
    isCompleteOwnProfile: (value) =>
      !!value?.name?.trim() &&
      (!international || !!countryCode(value.homeCountry)),
  },
  './profile-store': { profileForRequest: async () => profile },
  './server-ai': { APIError },
});
const request = () => new Request('https://musubi.test/api/design');

void test('unregistered or incomplete profiles cannot create gifts', async () => {
  for (const missing of [
    null,
    {},
    { name: '' },
    { name: '   ', homeCountry: 'JP' },
    ...(international ? [{ name: 'Akari' }] : []),
  ]) {
    profile = missing;
    await assert.rejects(
      assertCreationAccess(request(), 'japan'),
      (error) => error.status === 403 && error.code === 'profile',
    );
  }
});

void test('registered users can create only the cultures allowed by this edition', async () => {
  if (international) {
    for (const [homeCountry, allowed] of Object.entries(countries)) {
      profile = { name: 'Akari', homeCountry };
      await assertCreationAccess(request(), allowed);
      for (const other of Object.values(countries).filter(
        (value) => value !== allowed,
      ))
        await assert.rejects(
          assertCreationAccess(request(), other),
          (error) => error.status === 403 && error.code === 'culture',
        );
    }
  } else {
    profile = { name: 'Akari' };
    await assertCreationAccess(request(), 'japan');
    for (const other of ['scotland', 'india', 'mexico', 'trinidad'])
      await assert.rejects(
        assertCreationAccess(request(), other),
        (error) => error.status === 403 && error.code === 'culture',
      );
  }
});

if (international)
  void test('unsupported countries, including the UK without a Scotland selection, are not assigned another culture', async () => {
    for (const homeCountry of ['US', 'FR', 'GB']) {
      profile = { name: 'Akari', homeCountry };
      assert.equal(culture.creationCulture(profile), undefined);
      for (const value of Object.values(countries))
        await assert.rejects(
          assertCreationAccess(request(), value),
          (error) => error.status === 403 && error.code === 'culture',
        );
    }
  });

function routeHarness(route) {
  const costs = [],
    logs = [];
  const cost = (kind) => {
    costs.push(kind);
    throw new Error('Forbidden work reached: ' + kind);
  };
  const server = {
    APIError,
    body: async (req) => req.json(),
    validateInput: (value) => value,
    cleanDesign: (value) => value,
    key: () => 'test-key',
    json: (data) => Response.json(data),
    failure: (error) =>
      Response.json(
        { code: error.code || 'failed' },
        { status: error.status || 500 },
      ),
    providerFetch: async () => cost('provider'),
    artPrompt: () => '',
    designSchema: {},
  };
  const imports = {
    '@/lib/app-event-log': {
      recordAppEvent: async (_request, event, details) =>
        logs.push({ event, ...details }),
    },
    '@/lib/creation-access': { assertCreationAccess },
    '@/lib/gift-types': compile('lib/gift-types.ts'),
    '@/lib/gift-input-fields': compile('lib/gift-input-fields.ts', {
      './gift-types': compile('lib/gift-types.ts'),
    }),
    '@/lib/japan-personal-gifts': {
      darumaPortraitFields: [
        'eyebrows',
        'eyes',
        'forelock',
        'nose',
        'mouth',
        'skin',
        'glasses',
      ],
      darumaObservedDirection: () => cost('portrait-observations'),
      darumaStyleReferenceDirection: () => cost('style-direction'),
    },
    '@/lib/gift-generation': {
      creativeGiftInput: () => cost('creative-input'),
      giftPlanningDirection: () => cost('planning-direction'),
      giftPhotoDirection: () => cost('photo-direction'),
      giftGenerationDirection: () => cost('generation-direction'),
    },
    '@/lib/scotland-pipe': { makePipeRecipe: () => cost('pipe-planning') },
    '@/lib/scotland-tartan-description': {
      tartanAdaptation: () => cost('tartan-description'),
    },
    '@/lib/gift-catalog': { getGift: () => cost('gift-catalog') },
    '@/lib/audio-output': { readMP3: () => cost('audio-processing') },
    '@/lib/generation-budget': {
      generationBudget: async () => cost('generation-budget'),
    },
    '@/lib/server-ai': server,
    '@/lib/app-usage': {
      reserveGeneration: async () => cost('quota'),
      finishGeneration: async () => {},
      assertAllowance: async () => {},
    },
    '@/lib/photo-input': { photoInput: () => null, photoDirection: '' },
    '@/lib/generation-settings': { generationSettings: () => ({}) },
    '@/lib/i18n': { languages: { en: 'English' } },
    '@/lib/japan-prompts': {
      japanDesignDirection: () => '',
      japanPhotoDirection: () => '',
      darumaObservedDirection: () => '',
      darumaStyleReferenceDirection: () => '',
    },
    '@/lib/japan-input': {
      creativeInput: (value) => value,
      usesPortrait: () => false,
    },
    '@/lib/japan-types': { giftType: () => 'kanji' },
    '@/lib/daruma-style-reference': { darumaStyleReference: () => null },
    '@/lib/carnival-song': {
      CARNIVAL_SONG: {},
      songLines: () => [],
      carnivalComposition: () => ({}),
    },
    '@/lib/scotland': { findClan: () => undefined },
    '@/lib/culture-compact-copy.json': { en: { facts: {} } },
    '@/lib/alebrije-meaning': { alebrijeMeaningSchema: {} },
    '@/lib/tartan': { tartanSVG: () => '<svg/>' },
  };
  return {
    api: compile('app/api/' + route + '/route.ts', imports),
    costs,
    logs,
  };
}

for (const route of international
  ? ['design', 'art', 'music', 'speech', 'tartan']
  : ['design', 'art']) {
  void test(`${route}: an incomplete profile is rejected before quota, budget or provider work`, async () => {
    const h = routeHarness(route);
    profile = null;
    const country =
      route === 'music' || route === 'speech'
        ? 'trinidad'
        : route === 'tartan'
          ? 'scotland'
          : 'japan';
    const response = await h.api.POST(
      new Request('https://musubi.test/api/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { country, name: 'Alex' },
          design: { colors: ['#112233', '#445566', '#778899'] },
        }),
      }),
    );
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'profile');
    assert.deepEqual(h.costs, []);
    if (route !== 'speech') {
      assert.equal(h.logs.length, 1);
      assert.equal(h.logs[0].event, 'generation_' + route + '_failed');
      assert.equal(h.logs[0].status, 403);
      assert.equal(h.logs[0].code, 'profile');
      assert.ok(h.logs[0].durationMs >= 0);
    }
  });
  if (international)
    void test(`${route}: another registered country's culture is rejected before any generation cost`, async () => {
      const h = routeHarness(route);
      profile = { name: 'Akari', homeCountry: 'MX' };
      const country =
        route === 'music' || route === 'speech'
          ? 'trinidad'
          : route === 'tartan'
            ? 'scotland'
            : 'japan';
      const response = await h.api.POST(
        new Request('https://musubi.test/api/' + route, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { country, name: 'Alex' },
            design: { colors: ['#112233', '#445566', '#778899'] },
          }),
        }),
      );
      assert.equal(response.status, 403);
      assert.equal((await response.json()).code, 'culture');
      assert.deepEqual(h.costs, []);
      if (route !== 'speech') {
        assert.equal(h.logs.length, 1);
        assert.equal(h.logs[0].event, 'generation_' + route + '_failed');
        assert.equal(h.logs[0].code, 'culture');
      }
    });
}
