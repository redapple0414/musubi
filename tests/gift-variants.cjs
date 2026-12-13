/* oxlint-disable typescript/no-require-imports -- Real route/auth/SQLite contracts; every provider is mocked. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { createHash } = require('node:crypto');
const ts = require('typescript');
const root = process.cwd(),
  environment = {},
  originalLoad = Module._load;
Module._load = function (request, parent, main) {
  if (request === 'cloudflare:workers') return { env: environment };
  return originalLoad.call(
    this,
    request.startsWith('@/') ? path.join(root, request.slice(2)) : request,
    parent,
    main,
  );
};
// oxlint-disable-next-line typescript/no-deprecated -- Isolated CommonJS harness transpiles checked-in TypeScript before loading routes.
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
process.env.OPENAI_API_KEY = 'mock-existing-provider';
process.env.ELEVENLABS_API_KEY = 'mock-existing-music';
const types = require(path.join(root, 'lib/gift-types.ts'));
const { giftInputFields } = require(
  path.join(root, 'lib/gift-input-fields.ts'),
);
const { parseCreationDraft } = require(
  path.join(root, 'lib/creation-draft.ts'),
);
const { validateInput, sett } = require(path.join(root, 'lib/gifts.ts'));
const { tartanAdaptation } = require(
  path.join(root, 'lib/scotland-tartan-description.ts'),
);
const { clanConnections } = require(path.join(root, 'lib/scotland.ts'));
const { cleanDesign, artPrompt } = require(path.join(root, 'lib/server-ai.ts'));
const { creativeGiftInput, giftGenerationDirection } = require(
  path.join(root, 'lib/gift-generation.ts'),
);
const { mp3Info, readMP3 } = require(path.join(root, 'lib/audio-output.ts'));
const routes = Object.fromEntries(
  ['design', 'art', 'tartan', 'music', 'speech'].map((name) => [
    name,
    require(path.join(root, 'app/api/' + name + '/route.ts')),
  ]),
);
const token = 'a'.repeat(64),
  ownerHash = createHash('sha256').update(token).digest('hex');
const countries = {
  japan: 'JP',
  scotland: 'GB-SCT',
  india: 'IN',
  mexico: 'MX',
  trinidad: 'TT',
};
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=',
  'base64',
);
const photo =
  'data:image/jpeg;base64,' +
  Buffer.from([
    255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 255, 217,
  ]).toString('base64');
function mp3(seconds) {
  const frame = Buffer.alloc(417);
  frame.set([255, 251, 144, 0]);
  return Buffer.concat(
    Array.from({ length: Math.ceil((seconds * 44100) / 1152) }, () => frame),
  );
}
let sql, calls, fetchedDesign;
function statement(query, args = []) {
  return {
    bind(...values) {
      return statement(query, values);
    },
    async first() {
      return sql.prepare(query).get(...args) || null;
    },
    async all() {
      return { results: sql.prepare(query).all(...args) };
    },
    async run() {
      return { success: true, meta: sql.prepare(query).run(...args) };
    },
  };
}
beforeEach(() => {
  if (sql) sql.close();
  sql = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync('drizzle')
    .filter((file) => file.endsWith('.sql'))
    .sort())
    sql.exec(fs.readFileSync(path.join('drizzle', file), 'utf8'));
  environment.DB = { prepare: (query) => statement(query) };
  environment.GIFTS = {};
  sql
    .prepare(
      'INSERT INTO app_visitors (id,first_seen,last_seen) VALUES (?,?,?)',
    )
    .run(ownerHash, Date.now(), Date.now());
  sql
    .prepare(
      "INSERT INTO app_settings (id,generation_limit,quota_period,measured_from) VALUES (1,100,'day',?)",
    )
    .run(Date.now());
  calls = [];
  global.fetch = async (resource, options) => {
    const url =
      typeof resource === 'string'
        ? resource
        : resource instanceof URL
          ? resource.href
          : resource.url;
    const payload =
      options.body instanceof FormData
        ? options.body
        : JSON.parse(options.body);
    calls.push({ url, payload });
    if (url.endsWith('/responses'))
      return Response.json({
        status: 'completed',
        output: [
          {
            content: [
              { type: 'output_text', text: JSON.stringify(fetchedDesign) },
            ],
          },
        ],
      });
    if (/\/images\/(generations|edits)$/.test(url))
      return Response.json({ data: [{ b64_json: png.toString('base64') }] });
    if (url.includes('api.elevenlabs.io/v1/music'))
      return new Response(mp3(27), {
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    if (url.endsWith('/audio/speech'))
      return new Response(mp3(10), {
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    throw new Error('Unexpected network destination: ' + url);
  };
});
function profileFor(country) {
  sql
    .prepare(
      'INSERT INTO profiles (owner,metadata,updated) VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET metadata=excluded.metadata',
    )
    .run(
      ownerHash,
      JSON.stringify({
        name: 'Creator',
        homeCountry: countries[country],
        bio: 'PRIVATE PROFILE DO NOT GENERATE',
        socials: [],
      }),
      Date.now(),
    );
}
function input(country, kind) {
  return {
    country,
    giftType: kind,
    name: 'Alex',
    likes: 'sea and cycling',
    giver: 'Maya',
    giverLikes: 'coffee',
    wish: 'Stay curious',
    pronunciation: 'A-leks',
    language: 'en',
    meetingPlace: 'Kyoto Station',
    recipientCountry: 'PRIVATE COUNTRY DO NOT GENERATE',
    colorA: '#123456',
    colorB: '#654321',
  };
}
function fixture(kind) {
  const result = {
    title: 'Alex',
    subtitle: kind,
    recipientStory: 'A source-grounded cultural explanation.',
    giverStory: 'Actual input becomes a personal motif.',
    artPrompt: 'Original design composition and supplied motifs.',
    kanji: kind === 'kanji' ? '亜玲' : '',
    reading: kind === 'kanji' ? 'あれい' : '',
    meaning:
      kind === 'calavera'
        ? 'Supplied interests shape the original flower accents.'
        : '',
    nickname: ['calypso', 'robber', 'creature'].includes(kind)
      ? 'Sea Spark'
      : '',
    lyrics:
      kind === 'calypso'
        ? 'Alex sees the sea\nTwo wheels roll with glee\nAlex Sea Spark sing\nLet our bright notes ring\nMaya brings a coffee glow\nStay curious as you go'
        : '',
    colors: ['#123456', '#654321', '#abcdef'],
  };
  const motifs = {
    kanji: ['shodo'],
    kamon: ['maruni', 'katabami'],
    kimono: ['kanoko'],
    ukiyoe: ['hokusai-landscape'],
    daruma: ['takasaki-daruma'],
    creature: ['character-collecting'],
  };
  if (motifs[kind])
    result.culture = {
      motifs: motifs[kind],
      explanation: 'The selected documented construction.',
      adaptation: 'Supplied interests shape the design.',
    };
  if (kind === 'daruma') result.darumaPortrait = portrait();
  if (['kaavad', 'bollywood', 'loteria'].includes(kind))
    result.cards = Array.from(
      { length: kind === 'loteria' ? 4 : 3 },
      (_, index) => ({
        title: 'Scene ' + index,
        clue: 'Distinct meaning ' + index,
      }),
    );
  if (kind === 'robber')
    result.performance = {
      version: 1,
      text: 'I am Alex, Sea Spark, keeper of the impossible bicycle and inventor of a coffee-scented ocean. Maya and I met by Kyoto Station; now every wave rings its bell for our next imaginary adventure. My greatest boast is simple: curiosity always gets the last word.',
      nickname: 'Sea Spark',
    };
  if (kind === 'alebrije')
    result.alebrijeMeaning = {
      colors: result.colors.map((hex) => ({
        hex,
        name: 'Chosen color',
        reason: 'From supplied preferences',
      })),
      animals: [
        { animal: 'Owl', feature: 'Wings', reason: 'The sea breeze' },
        { animal: 'Cat', feature: 'Tail', reason: 'A curved bicycle rhythm' },
      ],
      motifs: [{ element: 'Waves', meaning: 'The sea' }],
      personalConnection: 'Sea and cycling shape the original creature.',
    };
  return result;
}
function portrait() {
  return {
    eyebrows: 'Thick straight brows',
    eyes: 'Narrow opening, no personality inference',
    forelock: 'Short straight dark forelock',
    nose: 'Broad tip',
    mouth: 'Wide neutral line',
    skin: 'Medium brown flat complexion; freckles ABSENT',
    glasses: 'NONE',
  };
}
function request(name, value, auth = token) {
  return new Request('https://musubi.test/api/' + name, {
    method: 'POST',
    headers: {
      Origin: 'https://musubi.test',
      Cookie: 'musubi-visitor=' + token,
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
    },
    body: JSON.stringify(value),
  });
}
void test('a restored draft keeps contact and receipt details while hidden wish and place never reach either provider prompt', async () => {
  profileFor('japan');
  const stored = {
    version: 1,
    updatedAt: Date.now(),
    stage: 'make',
    input: {
      ...input('japan', 'kamon'),
      wish: 'HIDDEN RESTORED WISH',
      meetingPlace: 'HIDDEN RESTORED PLACE',
      recipientCountry: 'PT',
      spokenLanguage: 'pt-BR',
    },
    usePhoto: true,
    photoKey: 'existing-draft-photo',
    encounterId: 'b'.repeat(32),
  };
  const before = structuredClone(stored);
  const restored = parseCreationDraft(stored);
  assert.ok(restored);
  const detail = validateInput({
    ...input('japan', 'kamon'),
    ...restored.input,
  });
  fetchedDesign = fixture('kamon');
  const response = await post('design', { input: detail });
  assert.equal(response.status, 200);
  const design = (await response.json()).design;
  assert.ok(!JSON.stringify(calls[0].payload).includes('HIDDEN RESTORED'));
  const artwork = await post('art', { input: detail, design });
  assert.equal(artwork.status, 200);
  assert.ok(!JSON.stringify(calls.at(-1).payload).includes('HIDDEN RESTORED'));
  assert.deepEqual(stored, before);
  assert.equal(restored.input.wish, stored.input.wish);
  assert.equal(restored.input.meetingPlace, stored.input.meetingPlace);
  assert.equal(detail.recipientCountry, 'PT');
  assert.equal(detail.spokenLanguage, 'pt-BR');
  assert.equal(restored.encounterId, stored.encounterId);
  assert.equal(restored.photoKey, stored.photoKey);
});
void test('name-only Daruma keeps optional wish empty, uses a generic blessing, and treats the style image as construction only', async () => {
  profileFor('japan');
  const detail = {
    ...input('japan', 'daruma'),
    wish: '',
    likes: 'HIDDEN DARUMA LIKES',
    giverLikes: 'HIDDEN GIVER LIKES',
    meetingPlace: 'HIDDEN MEETING PLACE',
    giver: '',
  };
  fetchedDesign = fixture('daruma');
  const response = await post('design', {
    input: detail,
    usePhoto: false,
    photo,
  });
  assert.equal(response.status, 200);
  const design = (await response.json()).design;
  assert.equal(design.darumaPortrait, undefined);
  const planning = calls[0].payload;
  assert.equal(typeof planning.input, 'string');
  const creative = JSON.parse(planning.input);
  assert.equal(creative.name, 'Alex');
  assert.equal(creative.wish, '');
  assert.ok(!Object.hasOwn(creative, 'likes'));
  assert.ok(!Object.hasOwn(creative, 'giverLikes'));
  assert.ok(!Object.hasOwn(creative, 'meetingPlace'));
  assert.match(planning.instructions, /generic blessing 福/);
  assert.match(planning.instructions, /darumaPortrait MUST be null/);
  assert.ok(!JSON.stringify(planning).includes('HIDDEN'));
  const art = await post('art', {
    input: detail,
    design,
    usePhoto: false,
    photo,
  });
  assert.equal(art.status, 200);
  const image = calls.at(-1);
  assert.ok(image.url.endsWith('/images/edits'));
  const references = image.payload.getAll('image[]');
  assert.equal(references.length, 1);
  assert.equal(references[0].name, 'daruma-style.webp');
  assert.equal(references[0].type, 'image/webp');
  assert.equal(image.payload.get('size'), '1024x1536');
  const prompt = image.payload.get('prompt');
  assert.match(prompt, /There is NO RECIPIENT PHOTO/);
  assert.match(prompt, /generic blessing 福/);
  assert.match(prompt, /not a likeness of the recipient/);
  assert.doesNotMatch(prompt, /OBSERVED RECIPIENT FEATURES/);
  assert.doesNotMatch(prompt, /HIDDEN/);
});
void test('Daruma original wish inscription remains verbatim, not translated or shortened to a generic blessing', () => {
  const wish = '2027年までに大学へ合格する / Never give up';
  const prompt = artPrompt(
    { ...input('japan', 'daruma'), wish },
    fixture('daruma'),
  );
  assert.ok(prompt.includes(JSON.stringify({ wish, recipientName: 'Alex' })));
  assert.match(prompt, /preserve the supplied wish VERBATIM/);
  assert.match(prompt, /Do not translate, paraphrase, shorten/);
  assert.match(prompt, /This initial wish state is one artwork only/);
});
void test('Daruma private observations are bounded and specific to this gift; missing photo observations retry without creating an image', async () => {
  for (const observations of [
    { ...portrait(), glasses: '' },
    { ...portrait(), skin: 'x'.repeat(301) },
    { ...portrait(), identity: 'unallowed field' },
    Object.fromEntries(
      Object.entries(portrait()).filter(([field]) => field !== 'nose'),
    ),
    [],
  ])
    assert.throws(() =>
      cleanDesign(
        { ...fixture('daruma'), darumaPortrait: observations },
        'japan',
        'daruma',
      ),
    );
  assert.throws(() =>
    cleanDesign(
      { ...fixture('creature'), darumaPortrait: portrait() },
      'japan',
      'creature',
    ),
  );
  profileFor('japan');
  fetchedDesign = fixture('daruma');
  delete fetchedDesign.darumaPortrait;
  const response = await post('design', {
    input: input('japan', 'daruma'),
    usePhoto: true,
    photo,
  });
  assert.equal(response.status, 502);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.url.endsWith('/responses')));
});
void test('name-only original creature has a card nickname and no invented preferences or photo evidence', async () => {
  profileFor('japan');
  const detail = {
    ...input('japan', 'creature'),
    likes: '',
    giver: '',
    giverLikes: '',
    wish: '',
    meetingPlace: '',
  };
  fetchedDesign = fixture('creature');
  const response = await post('design', { input: detail });
  assert.equal(response.status, 200);
  const design = (await response.json()).design;
  assert.equal(design.nickname, 'Sea Spark');
  assert.deepEqual(design.culture.motifs, ['character-collecting']);
  assert.match(
    calls[0].payload.instructions,
    /otherwise use neutral original visual motifs/,
  );
  assert.match(
    calls[0].payload.instructions,
    /contemporary Japanese popular culture, not an ancient craft/,
  );
  const art = await post('art', { input: detail, design });
  assert.equal(art.status, 200);
  const payload = calls.at(-1).payload;
  assert.equal(payload.size, '1024x1536');
  assert.match(payload.prompt, /NO RECIPIENT PHOTO ATTACHED/);
  assert.match(payload.prompt, /NO PREFERENCES PROVIDED/);
  assert.match(payload.prompt, /TRADING-CARD composition/);
  assert.match(payload.prompt, /no HP, energy icons/i);
  assert.match(payload.prompt, /no human face on an animal/i);
  fetchedDesign = { ...fixture('creature'), nickname: '' };
  assert.equal((await post('design', { input: detail })).status, 502);
});
async function post(name, value, auth) {
  return routes[name].POST(request(name, value, auth));
}
for (const [country, kinds] of Object.entries(types.creationGiftTypesByCountry))
  for (const kind of kinds) {
    void test(
      country +
        '/' +
        kind +
        ' generates its exact DTO/media with authorized country and a strict photo boundary',
      async () => {
        profileFor(country);
        fetchedDesign = fixture(kind);
        const detail = input(country, kind),
          usePhoto = types.usesGiftPhoto(kind);
        const fields = giftInputFields(kind);
        if (!fields.likes) detail.likes = 'HIDDEN OPTIONAL LIKES';
        if (!fields.wish) detail.wish = 'HIDDEN OPTIONAL WISH';
        if (!fields.place) detail.meetingPlace = 'HIDDEN OPTIONAL PLACE';
        const response = await post('design', {
          input: detail,
          usePhoto: true,
          photo: usePhoto ? photo : 'PRIVATE HIDDEN PHOTO',
        });
        assert.equal(response.status, 200, await response.clone().text());
        const design = (await response.json()).design;
        assert.equal(calls.length, 1);
        const requestPayload = calls[0].payload;
        assert.ok(!JSON.stringify(requestPayload).includes('PRIVATE COUNTRY'));
        assert.ok(!JSON.stringify(requestPayload).includes('PRIVATE PROFILE'));
        assert.ok(!JSON.stringify(requestPayload).includes('HIDDEN OPTIONAL'));
        assert.ok(
          !JSON.stringify(requestPayload).includes('PRIVATE HIDDEN PHOTO'),
        );
        assert.equal(Array.isArray(requestPayload.input), usePhoto);
        const modelSchema = requestPayload.text.format.schema;
        if (['kaavad', 'bollywood', 'loteria'].includes(kind)) {
          assert.equal(design.cards.length, kind === 'loteria' ? 4 : 3);
          assert.ok(modelSchema.required.includes('cards'));
        }
        if (kind === 'bagpipe') {
          assert.equal(design.pipe.duration, 10);
          assert.ok(design.pipe.notes.length > 0);
        }
        if (kind === 'steelpan')
          assert.deepEqual(design.pan, {
            version: 1,
            duration: 10,
            giver: 'Maya',
          });
        const audioKind = types.giftAudioKind(kind);
        if (audioKind) {
          const audio = await post(
            audioKind === 'calypso' ? 'music' : 'speech',
            { input: detail, design },
          );
          assert.equal(audio.status, 200, await audio.clone().text());
          assert.equal(audio.headers.get('Content-Type'), 'audio/mpeg');
          assert.ok(mp3Info(new Uint8Array(await audio.arrayBuffer())));
        }
        const art = await post(kind === 'tartan' ? 'tartan' : 'art', {
          input: detail,
          design,
          usePhoto: true,
          photo: usePhoto ? photo : 'PRIVATE HIDDEN PHOTO',
        });
        assert.equal(art.status, 200, await art.clone().text());
        if (kind === 'tartan') {
          assert.match(art.headers.get('Content-Type'), /image\/svg\+xml/);
          assert.equal(calls.length, 1);
        } else {
          assert.deepEqual(Buffer.from(await art.arrayBuffer()), png);
          const image = calls.at(-1);
          assert.equal(image.url.endsWith('/images/edits'), usePhoto);
          assert.equal(image.payload instanceof FormData, usePhoto);
          const size = usePhoto
            ? image.payload.get('size')
            : image.payload.size;
          assert.equal(size, types.giftArtSize(kind));
          const prompt = usePhoto
            ? image.payload.get('prompt')
            : image.payload.prompt;
          assert.ok(
            !prompt.includes('PRIVATE COUNTRY') &&
              !prompt.includes('PRIVATE PROFILE') &&
              !prompt.includes('PRIVATE HIDDEN PHOTO') &&
              !prompt.includes('HIDDEN OPTIONAL'),
          );
          if (kind === 'ukiyoe')
            assert.ok(!prompt.includes('retain ONLY black calligraphy'));
          if (kind === 'lucha') assert.match(prompt, /HUMAN/);
          if (kind === 'bollywood') assert.match(prompt, /ONE continuous/);
          if (kind === 'loteria') assert.match(prompt, /FOUR/);
          if (kind === 'daruma') {
            const images = image.payload.getAll('image[]');
            assert.equal(images.length, 2);
            assert.equal(images[0].type, 'image/webp');
            assert.equal(images[1].type, 'image/jpeg');
            assert.match(prompt, /IMAGE 1 is a STYLE AND CONSTRUCTION example/);
            assert.match(prompt, /IMAGE 2 is the ACTUAL RECIPIENT PHOTO/);
            assert.match(prompt, /RIGHT SIDE OF THE IMAGE/);
            assert.match(prompt, /LEFT SIDE OF THE IMAGE/);
            assert.match(prompt, /OBSERVED RECIPIENT FEATURES/);
            assert.ok(modelSchema.required.includes('darumaPortrait'));
            assert.deepEqual(design.darumaPortrait, portrait());
          }
        }
        assert.equal(
          sql
            .prepare(
              "SELECT count(*)AS n FROM generation_runs WHERE status='pending'",
            )
            .get().n,
          0,
        );
      },
    );
  }
void test('Calavera works with only a name and optionally redraws photo features without losing personal meaning or copying a film character', async () => {
  profileFor('mexico');
  const detail = validateInput({
    country: 'mexico',
    giftType: 'calavera',
    name: 'Alex',
  });
  assert.equal(detail.likes, '');
  assert.equal(detail.giver, '');
  assert.equal(detail.wish, '');
  assert.equal(types.usesGiftPhoto('calavera'), true);
  assert.equal(types.giftAudioKind('calavera'), undefined);
  for (const withPhoto of [false, true]) {
    const offset = calls.length;
    fetchedDesign = fixture('calavera');
    const response = await post('design', {
      input: detail,
      usePhoto: withPhoto,
      photo: withPhoto ? photo : 'PRIVATE UNUSED PHOTO',
    });
    assert.equal(response.status, 200, await response.clone().text());
    const { design } = await response.json();
    assert.equal(design.meaning, fetchedDesign.meaning);
    const planning = calls[offset].payload;
    assert.match(planning.instructions, /CALAVERA HUMAN SKELETON PORTRAIT/);
    assert.match(
      planning.instructions,
      /meaning is the required short personal explanation/,
    );
    assert.doesNotMatch(
      planning.instructions,
      /Unrelated nickname,lyrics,meaning are empty/,
    );
    assert.equal(Array.isArray(planning.input), withPhoto);
    assert.ok(!JSON.stringify(planning).includes('PRIVATE UNUSED PHOTO'));
    for (const field of ['cards', 'song', 'performance', 'alebrijeMeaning'])
      assert.equal(design[field], undefined);
    const result = await post('art', {
      input: detail,
      design,
      usePhoto: withPhoto,
      photo: withPhoto ? photo : 'PRIVATE UNUSED PHOTO',
    });
    assert.equal(result.status, 200, await result.clone().text());
    const art = calls.at(-1);
    assert.equal(art.url.endsWith('/images/edits'), withPhoto);
    const prompt = withPhoto ? art.payload.get('prompt') : art.payload.prompt;
    const size = withPhoto ? art.payload.get('size') : art.payload.size;
    assert.equal(size, '1024x1536');
    assert.match(prompt, /ONE original friendly HUMAN SKELETAL CALAVERA/);
    assert.match(prompt, /movie character\/lookalike/);
    assert.match(prompt, /horror, gore, blood/);
    if (withPhoto) {
      assert.match(prompt, /actual visible eye spacing/);
      assert.match(prompt, /never a living human face pasted onto bones/);
      assert.match(prompt, /Do not infer the person/);
    } else assert.ok(!prompt.includes('PRIVATE UNUSED PHOTO'));
  }
  assert.equal(calls.length, 4);
});

void test('retired Loteria still validates saved designs but design and art requests stop before provider or quota reservation', async () => {
  profileFor('mexico');
  const detail = validateInput(input('mexico', 'loteria'));
  const design = cleanDesign(fixture('loteria'), 'mexico', 'loteria');
  assert.equal(design.cards.length, 4);
  assert.equal(types.isGiftType('loteria'), true);
  assert.equal(types.isCreationGiftType('mexico', 'loteria'), false);
  assert.equal(types.isCreationGiftType('mexico', 'calavera'), true);
  assert.equal(types.isCreationGiftType('japan', 'calavera'), false);
  for (const route of ['design', 'art'])
    assert.equal((await post(route, { input: detail, design })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal(
    sql.prepare('SELECT count(*)AS n FROM generation_runs').get().n,
    0,
  );
});

void test('Papel picado accepts only a name, preserves its personal meaning, and generates a landscape image without forwarding a hidden photo', async () => {
  profileFor('mexico');
  const detail = validateInput({
    country: 'mexico',
    giftType: 'papelpicado',
    name: 'Alex',
  });
  assert.equal(detail.likes, '');
  assert.equal(detail.wish, '');
  assert.equal(detail.giver, '');
  assert.equal(detail.meetingPlace, '');
  assert.equal(types.usesGiftPhoto('papelpicado'), false);
  assert.equal(types.giftAudioKind('papelpicado'), undefined);
  assert.equal(types.resolveGiftType('mexico', undefined), 'alebrije');
  assert.throws(() => types.resolveGiftType('japan', 'papelpicado'));
  fetchedDesign = {
    ...fixture('papelpicado'),
    meaning: 'The supplied name gives this new pattern its spacing.',
  };
  const response = await post('design', {
    input: detail,
    usePhoto: true,
    photo: 'PRIVATE HIDDEN PHOTO',
  });
  assert.equal(response.status, 200, await response.clone().text());
  const { design } = await response.json();
  assert.equal(design.meaning, fetchedDesign.meaning);
  assert.equal(design.cards, undefined);
  assert.equal(design.song, undefined);
  assert.equal(design.performance, undefined);
  assert.match(calls[0].payload.instructions, /PAPEL PICADO/);
  assert.match(calls[0].payload.instructions, /without inventing/);
  assert.match(
    calls[0].payload.instructions,
    /meaning is the required short personal explanation/,
  );
  assert.doesNotMatch(
    calls[0].payload.instructions,
    /Unrelated nickname,lyrics,meaning are empty/,
  );
  assert.equal(typeof calls[0].payload.input, 'string');
  const result = await post('art', {
    input: detail,
    design,
    usePhoto: true,
    photo: 'PRIVATE HIDDEN PHOTO',
  });
  assert.equal(result.status, 200, await result.clone().text());
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), png);
  assert.equal(calls.length, 2);
  const art = calls[1];
  assert.ok(art.url.endsWith('/images/generations'));
  assert.equal(art.payload.size, '1536x1024');
  assert.match(art.payload.prompt, /cutout voids and retained paper/);
  assert.match(art.payload.prompt, /connected paper bridges/);
  assert.match(art.payload.prompt, /No person, face, portrait/);
  assert.match(art.payload.prompt, /Do not crop or conceal any edge/);
  assert.ok(!JSON.stringify(calls).includes('PRIVATE HIDDEN PHOTO'));
});

void test('catalog has exactly24 distinct choices; legacy India stays Kaavad; explicit invalid/cross-country kinds never default', () => {
  const all = Object.values(types.giftTypesByCountry).flat();
  assert.equal(all.length, 24);
  assert.equal(new Set(all).size, 24);
  assert.equal(types.resolveGiftType('india', undefined), 'kaavad');
  assert.equal(types.giftTypesByCountry.india[0], 'mehndi');
  for (const [country, kinds] of Object.entries(types.giftTypesByCountry)) {
    for (const raw of [
      null,
      '',
      false,
      0,
      {},
      [],
      all.find((kind) => !kinds.includes(kind)),
      'unknown',
    ]) {
      assert.throws(() => types.resolveGiftType(country, raw));
      assert.throws(() =>
        validateInput({ ...input(country, kinds[0]), giftType: raw }),
      );
    }
    for (const kind of kinds)
      assert.ok(giftGenerationDirection(kind).history.length > 30);
  }
  const old = input('india', undefined);
  delete old.giftType;
  assert.equal(validateInput(old).giftType, undefined);
  assert.equal(cleanDesign(fixture('kaavad'), 'india').cards.length, 3);
});
void test('all generation endpoints refuse absent or wrong-country registration before any provider request', async () => {
  const design = fixture('robber'),
    detail = input('trinidad', 'robber');
  for (const name of Object.keys(routes)) {
    assert.equal(
      (await post(name, { input: detail, design }, null)).status,
      401,
    );
    profileFor('japan');
    assert.equal((await post(name, { input: detail, design })).status, 403);
  }
  assert.equal(calls.length, 0);
});
void test('wrong media endpoints and wrong-country explicit gift types fail without reserving paid work', async () => {
  for (const [name, country, kind] of [
    ['music', 'trinidad', 'steelpan'],
    ['speech', 'trinidad', 'calypso'],
    ['tartan', 'scotland', 'bagpipe'],
    ['art', 'scotland', 'tartan'],
  ]) {
    profileFor(country);
    assert.equal(
      (await post(name, { input: input(country, kind), design: fixture(kind) }))
        .status,
      400,
    );
  }
  profileFor('japan');
  for (const name of Object.keys(routes))
    assert.equal(
      (
        await post(name, {
          input: input('japan', 'robber'),
          design: fixture('robber'),
        })
      ).status,
      400,
    );
  assert.equal(calls.length, 0);
  assert.equal(
    sql.prepare('SELECT count(*)AS n FROM generation_runs').get().n,
    0,
  );
});
void test('cards and variant recipes are bounded, typed, and cannot cross into a different gift', () => {
  for (const kind of ['kaavad', 'bollywood', 'loteria']) {
    const country = kind === 'loteria' ? 'mexico' : 'india';
    const valid = fixture(kind);
    for (const cards of [
      [],
      valid.cards.slice(1),
      valid.cards.map(() => valid.cards[0]),
      valid.cards.map((card, i) =>
        i ? card : { ...card, clue: 'x'.repeat(241) },
      ),
    ])
      assert.throws(() => cleanDesign({ ...valid, cards }, country, kind));
  }
  assert.throws(() =>
    cleanDesign(
      { ...fixture('moko'), pan: { version: 1, duration: 10, giver: '' } },
      'trinidad',
      'moko',
    ),
  );
  assert.throws(() =>
    cleanDesign(
      {
        ...fixture('robber'),
        performance: { version: 1, text: 'x'.repeat(851) },
      },
      'trinidad',
      'robber',
    ),
  );
  assert.throws(() =>
    cleanDesign(
      {
        ...fixture('kamon'),
        culture: {
          motifs: ['katabami', 'umebachi'],
          explanation: 'a',
          adaptation: 'b',
        },
      },
      'japan',
      'kamon',
    ),
  );
  const text = JSON.stringify(
    creativeGiftInput({
      ...input('mexico', 'lucha'),
      notes: 'private',
      giverProfile: { bio: 'private' },
    }),
  );
  assert.ok(
    !text.includes('recipientCountry') &&
      !text.includes('notes') &&
      !text.includes('giverProfile'),
  );
  assert.match(
    artPrompt(
      { ...input('japan', 'kanji'), meetingPlace: '' },
      fixture('kanji'),
    ),
    /omit the red seal entirely/,
  );
});
void test('failed audio rejects incomplete provider bytes, releases pending quota, and never performs an image call', async () => {
  profileFor('trinidad');
  const kind = 'robber';
  global.fetch = async (url) => {
    calls.push({ url });
    return new Response(new Uint8Array(4096));
  };
  const response = await post('speech', {
    input: input('trinidad', kind),
    design: fixture(kind),
  });
  assert.equal(response.status, 502);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/audio/speech'));
  assert.equal(
    sql
      .prepare(
        "SELECT count(*)AS n FROM generation_runs WHERE status='pending' OR status='success'",
      )
      .get().n,
    0,
  );
  assert.equal(
    sql
      .prepare("SELECT count(*)AS n FROM generation_runs WHERE status='failed'")
      .get().n,
    1,
  );
  await assert.rejects(() => readMP3(new Response(mp3(1)), 2, 60));
  assert.ok(mp3Info(mp3(10)).seconds >= 10);
  assert.equal(
    mp3Info(Buffer.concat([mp3(10), Buffer.from('not audio')])),
    null,
  );
});

void test('Robber with only one allowance left stops before text/voice cost or reservation; two slots can finish voice then cover', async () => {
  profileFor('trinidad');
  const detail = input('trinidad', 'robber'),
    design = fixture('robber');
  fetchedDesign = design;
  sql.prepare('UPDATE app_settings SET generation_limit=1').run();
  assert.equal((await post('design', { input: detail })).status, 429);
  assert.equal((await post('speech', { input: detail, design })).status, 429);
  assert.equal(calls.length, 0);
  assert.equal(
    sql.prepare('SELECT count(*)AS n FROM generation_runs').get().n,
    0,
  );
  sql.prepare('UPDATE app_settings SET generation_limit=2').run();
  assert.equal((await post('speech', { input: detail, design })).status, 200);
  assert.equal((await post('art', { input: detail, design })).status, 200);
  assert.equal(
    sql
      .prepare(
        "SELECT count(*)AS n FROM generation_runs WHERE status='success'",
      )
      .get().n,
    2,
  );
  assert.deepEqual(
    calls.map((call) => call.url.split('/').at(-1)),
    ['speech', 'generations'],
  );
});

void test('new personal tartans reflect place in fine bands while keeping two names dominant and legacy setts stable', () => {
  const detail = {
    ...input('scotland', 'tartan'),
    colorC: '#abcdef',
    scottishConnection: { weave: 'personal-v2', clan: 'Campbell' },
  };
  const first = sett(detail),
    second = sett({ ...detail, meetingPlace: 'Osaka river' });
  const placeBands = (bands) => bands.filter((band) => band.source === 'place');
  assert.ok(placeBands(first).length > 0);
  assert.notDeepEqual(placeBands(first), placeBands(second));
  assert.equal(placeBands(sett({ ...detail, meetingPlace: '  ' })).length, 0);
  for (const name of ['A', 'Alex', 'अदिति', 'Léa', 'a'.repeat(60)]) {
    const bands = sett({ ...detail, name, giver: name });
    const personal = bands
      .filter((band) => ['recipient', 'giver'].includes(band.source))
      .reduce((sum, band) => sum + band.count, 0);
    assert.equal(personal, 256);
    assert.ok(
      personal / bands.reduce((sum, band) => sum + band.count, 0) >= 2 / 3,
    );
    assert.ok(bands.every((band) => band.count > 0 && band.count % 2 === 0));
    assert.deepEqual(bands, bands.toReversed());
  }
  const legacy = { ...detail };
  delete legacy.giftType;
  assert.deepEqual(
    sett(legacy),
    sett({ ...legacy, meetingPlace: 'Osaka river' }),
  );
  assert.equal(placeBands(sett(legacy)).length, 0);
  const clanV1 = {
    ...detail,
    scottishConnection: { weave: 'clan-v1', clan: 'Campbell' },
  };
  assert.deepEqual(
    sett(clanV1),
    sett({ ...clanV1, meetingPlace: 'Osaka river' }),
  );
});
void test('tartan adaptation follows actual giver/place bands and only rendered reference palettes', () => {
  const detail = {
    ...input('scotland', 'tartan'),
    colorC: '#abcdef',
    scottishConnection: { weave: 'personal-v2', clan: 'Campbell' },
  };
  const sourced = tartanAdaptation(detail);
  assert.match(sourced, /Alex and Maya/);
  assert.match(sourced, /meeting place/);
  assert.match(sourced, /approximate reference colours/);
  assert.match(sourced, /new, unregistered/);
  const absent = {
    ...detail,
    giver: '',
    meetingPlace: '',
    scottishConnection: { weave: 'personal-v2' },
  };
  assert.ok(
    !sett(absent).some(
      (band) => band.source === 'giver' || band.source === 'place',
    ),
  );
  const simple = tartanAdaptation(absent);
  assert.match(simple, /Alex’s name/);
  assert.ok(
    !simple.includes('Maya') &&
      !simple.includes('meeting place') &&
      !simple.includes('Scottish Register'),
  );
  const noPalette = clanConnections.find((clan) => !clan.palette?.length);
  assert.ok(noPalette);
  const unknown = tartanAdaptation({
    ...detail,
    scottishConnection: { weave: 'personal-v2', clan: noPalette.name },
  });
  assert.match(unknown, /no sourced palette/);
  assert.ok(!unknown.includes('Scottish Register'));
  for (const language of ['ja', 'en', 'es', 'pt', 'hi']) {
    const description = tartanAdaptation({ ...absent, language });
    assert.ok(description.includes('Alex'));
    assert.ok(!description.includes('Maya'));
    assert.ok(description.length < 1000);
  }
});
void test('new personal tartan API descriptions replace invented planner claims with actual sett and verified history', async () => {
  profileFor('scotland');
  const detail = {
    ...input('scotland', 'tartan'),
    giver: '',
    meetingPlace: 'Kyoto Station',
    scottishConnection: { weave: 'personal-v2', clan: 'Campbell' },
  };
  fetchedDesign = {
    ...fixture('tartan'),
    recipientStory: 'Invented giver Maya owns a historic registered sett.',
    giverStory: 'Invented palette and ancestry.',
  };
  const response = await post('design', { input: detail });
  assert.equal(response.status, 200);
  const design = (await response.json()).design;
  assert.ok(
    !design.recipientStory.includes('Invented') &&
      !design.giverStory.includes('Maya') &&
      !design.giverStory.includes('ancestry'),
  );
  assert.match(design.giverStory, /Alex’s name/);
  assert.match(design.giverStory, /meeting place/);
  assert.match(design.giverStory, /approximate reference colours/);
  const old = { ...detail };
  delete old.giftType;
  const legacy = await post('design', { input: old });
  assert.equal(legacy.status, 200);
  assert.equal(
    (await legacy.json()).design.giverStory,
    fetchedDesign.giverStory,
  );
});

void test('recipient surname and Scottish region visibly shape new personal fine bands without auto-selecting a clan', () => {
  const base = {
    ...input('scotland', 'tartan'),
    colorC: '#abcdef',
    scottishConnection: { weave: 'personal-v2' },
  };
  const named = validateInput({
    ...base,
    scottishConnection: { weave: 'personal-v2', surname: 'Riddell' },
  });
  assert.equal(named.scottishConnection.clan, undefined);
  const bands = (value) =>
    sett(value).filter((band) => band.source === 'connection');
  assert.notDeepEqual(bands(base), bands(named));
  assert.notDeepEqual(
    bands(named),
    bands({
      ...base,
      scottishConnection: { weave: 'personal-v2', surname: 'Campbell' },
    }),
  );
  const borders = {
      ...base,
      scottishConnection: { weave: 'personal-v2', region: 'Borders' },
    },
    skye = {
      ...base,
      scottishConnection: { weave: 'personal-v2', region: 'Skye' },
    };
  assert.notDeepEqual(bands(borders), bands(skye));
  assert.ok(
    bands(named).every((band) =>
      [base.colorA, base.colorB, base.colorC].includes(band.color),
    ),
  );
  assert.match(tartanAdaptation(named), /Riddell/);
  assert.match(tartanAdaptation(borders), /Borders/);
  assert.ok(!tartanAdaptation(named).includes('Scottish Register'));
  const legacy = { ...base };
  delete legacy.giftType;
  assert.deepEqual(
    sett(legacy),
    sett({
      ...legacy,
      scottishConnection: {
        weave: 'personal-v2',
        surname: 'Riddell',
        region: 'Borders',
      },
    }),
  );
});
