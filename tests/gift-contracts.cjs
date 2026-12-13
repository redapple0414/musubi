/* oxlint-disable typescript/no-require-imports -- This CommonJS harness loads transpiled TypeScript fixtures. */
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const budgetDB = new DatabaseSync(':memory:');
function budgetStatement(sql, args = []) {
  return {
    bind(...values) {
      return budgetStatement(sql, values);
    },
    async first() {
      return budgetDB.prepare(sql).get(...args) || null;
    },
    async all() {
      return { results: budgetDB.prepare(sql).all(...args) };
    },
    async run() {
      return budgetDB.prepare(sql).run(...args);
    },
  };
}
global.__budgetEnv = {
  DB: { prepare: (query) => budgetStatement(query) },
  GIFTS: {},
};
process.env.OPENAI_API_KEY = 'test-managed-openai';
process.env.ELEVENLABS_API_KEY = 'test-managed-music';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const file of fs
  .readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort())
  budgetDB.exec(fs.readFileSync(path.join('drizzle', file), 'utf8'));
const browserSeed = 'a'.repeat(64);
const browserHash = require('node:crypto')
  .createHash('sha256')
  .update(browserSeed)
  .digest('hex');
budgetDB
  .prepare('INSERT INTO app_visitors (id,first_seen,last_seen) VALUES (?,?,?)')
  .run(browserHash, Date.now(), Date.now());
budgetDB
  .prepare(
    "INSERT INTO app_settings (id,generation_limit,quota_period,measured_from) VALUES (1,500,'day',?)",
  )
  .run(Date.now());
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=',
  'base64',
);
// Complete synthetic MPEG-1 Layer III frames: 27-second vocal section without recorded audio.
const mp3 = Buffer.alloc(417 * Math.ceil((27 * 44100) / 1152));
for (let offset = 0; offset < mp3.length; offset += 417)
  mp3.set([255, 251, 144, 0], offset);
const out = path.resolve('work/contract-tests');
fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
fs.copyFileSync('lib/admin-copy.json', path.join(out, 'lib/admin-copy.json'));
fs.copyFileSync(
  'lib/culture-compact-copy.json',
  path.join(out, 'lib/culture-compact-copy.json'),
);
fs.copyFileSync(
  'lib/clan-catalogue.json',
  path.join(out, 'lib/clan-catalogue.json'),
);
fs.writeFileSync(
  path.join(out, 'lib/cloud-env.js'),
  'exports.env=global.__budgetEnv;',
);
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}');
for (const [source, target] of [
  ['lib/i18n.ts', 'lib/i18n.js'],
  ['lib/gifts.ts', 'lib/gifts.js'],
  ['lib/scotland.ts', 'lib/scotland.js'],
  ['lib/scotland-i18n.ts', 'lib/scotland-i18n.js'],
  ['lib/service-i18n.ts', 'lib/service-i18n.js'],
  ['lib/generation-budget.ts', 'lib/generation-budget.js'],
  ['lib/app-usage.ts', 'lib/app-usage.js'],
  ['lib/generation-settings.ts', 'lib/generation-settings.js'],
  ['lib/cloud-store.ts', 'lib/cloud-store.js'],
  ['lib/keepsakes.ts', 'lib/keepsakes.js'],
  ['lib/alebrije-photo.ts', 'lib/alebrije-photo.js'],
  ['lib/tartan.ts', 'lib/tartan.js'],
  ['components/completion-sound.tsx', 'lib/completion-sound.js'],
  ['app/api/tartan/route.ts', 'tartan.js'],
  ['lib/music-gift.ts', 'lib/music-gift.js'],
  ['lib/carnival-song.ts', 'lib/carnival-song.js'],
  ['lib/song-i18n.ts', 'lib/song-i18n.js'],
  ['lib/music-i18n.ts', 'lib/music-i18n.js'],
  ['lib/rhythm-i18n.ts', 'lib/rhythm-i18n.js'],
  ['lib/place-seal.ts', 'lib/place-seal.js'],
  ['lib/server-ai.ts', 'lib/server-ai.js'],
  ['lib/photo-input.ts', 'lib/photo-input.js'],
  ['app/api/design/route.ts', 'design.js'],
  ['app/api/art/route.ts', 'art.js'],
  ['app/api/music/route.ts', 'music.js'],
]) {
  const code = fs
    .readFileSync(source, 'utf8')
    .replaceAll("'@/lib/", "'./lib/")
    .replace("'cloudflare:workers'", "'./cloud-env'");
  fs.writeFileSync(
    path.join(out, target),
    ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
  );
}
// Compile the complete local dependency graph used by the real route modules.
for (const file of fs.readdirSync('lib')) {
  if (file.endsWith('.json')) {
    fs.copyFileSync(path.join('lib', file), path.join(out, 'lib', file));
  } else if (file.endsWith('.ts') && !file.endsWith('.d.ts')) {
    const code = fs
      .readFileSync(path.join('lib', file), 'utf8')
      .replaceAll("'@/lib/", "'./lib/")
      .replace("'cloudflare:workers'", "'./cloud-env'");
    fs.writeFileSync(
      path.join(out, 'lib', file.replace(/\.ts$/, '.js')),
      ts.transpileModule(code, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
    );
  }
}
const { messages, culture, languages } = require(path.join(out, 'lib/i18n.js'));
const { validateInput, sett } = require(path.join(out, 'lib/gifts.js'));
const { artPrompt } = require(path.join(out, 'lib/server-ai.js'));
const { wrapSealText } = require(path.join(out, 'lib/place-seal.js'));
const designRoute = require(path.join(out, 'design.js'));
const artRoute = require(path.join(out, 'art.js'));
const musicRoute = require(path.join(out, 'music.js'));
const input = {
  country: 'japan',
  name: 'Alex',
  likes: 'ocean',
  giver: 'Maya',
  giverLikes: 'coffee',
  meetingPlace: 'Kyoto café',
  language: 'ja',
};
const design = {
  title: 'Test',
  subtitle: 'Story',
  recipientStory: 'Ocean blue',
  giverStory: 'Coffee brown',
  artPrompt: 'Three scenes about an ocean and coffee.',
  kanji: '明久',
  reading: 'A creative reading',
  meaning: 'Bright',
  nickname: 'Star',
  lyrics:
    'By the sea we met\nCoffee warmed our day\nAlex, Ocean Spark\nShine along the way\nFrom Maya with a smile\nTake our song along',
  colors: ['#2266aa', '#553322', '#eeeecc'],
};
const alebrijeDesign = {
  ...design,
  alebrijeMeaning: {
    colors: design.colors.map((hex, i) => ({
      hex,
      name: ['Ocean blue', 'Coffee brown', 'Cream'][i],
      reason: 'A color inspired by the entered interests.',
    })),
    animals: [
      {
        animal: 'Fox',
        feature: 'Fox ears',
        reason: 'A playful imaginative creature.',
      },
      {
        animal: 'Butterfly',
        feature: 'Butterfly wings',
        reason: 'Wings inspired by the giver’s interests.',
      },
    ],
    motifs: [
      {
        element: 'Painted ocean waves',
        meaning: 'The recipient’s love of the ocean.',
      },
    ],
    personalConnection:
      'The ocean colors and butterfly wings connect both people’s interests.',
  },
};
void test('Steelpan letters and personalized Soca produce bounded audible WAV files without a paid API', async () => {
  const { musicDesign, musicPCM, musicWav, nameNotes, validateMusic } = require(
    path.join(out, 'lib/music-gift.js'),
  );
  const { musicMessages } = require(path.join(out, 'lib/music-i18n.js'));
  const info = {
    ...input,
    country: 'trinidad',
    musicKind: 'steelpan',
    birthday: '1990-07-22',
    timeOfDay: 'morning',
    dance: 'sway',
  };
  const pan = musicDesign(info).music;
  assert.equal(nameNotes('Anna')[0].midi, nameNotes('Anna')[3].midi);
  assert.equal(nameNotes('美紀').length, 2);
  assert.equal(nameNotes('आशा').length, 2);
  assert.equal(JSON.stringify(pan).includes('1990-07-22'), false);
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi'])
    assert.deepEqual(
      Object.keys(musicMessages[locale]).sort(),
      Object.keys(musicMessages.en).sort(),
    );
  const full = musicPCM(pan),
    short = musicPCM(pan, 0, true);
  assert.ok(full.duration > short.duration);
  assert.ok(short.duration < 3);
  assert.ok(full.pcm.some((v) => Math.abs(v) > 0.01));
  assert.ok(full.pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  const wav = Buffer.from(await musicWav(pan).arrayBuffer());
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  const soca = musicDesign({ ...info, musicKind: 'soca' }).music;
  const variants = await Promise.all(
    [0, 1, 2].map(async (i) =>
      Buffer.from(await musicWav(soca, i).arrayBuffer()),
    ),
  );
  assert.notDeepEqual(variants[0], variants[1]);
  assert.notDeepEqual(variants[1], variants[2]);
  const night = musicDesign({
    ...info,
    musicKind: 'soca',
    timeOfDay: 'night',
  }).music;
  assert.notDeepEqual(soca, night);
  assert.notDeepEqual(musicPCM(soca).pcm, musicPCM(night).pcm);
  assert.throws(() => validateMusic({ ...pan, name: '😀' }));
  assert.throws(() => validateMusic({ ...pan, tempo: 0 }));
});
void test('one rhythm gift has a personal title, a name motif, a giver reply and an excerpt of the same song', () => {
  const {
    musicDesign,
    musicPCM,
    rhythmTimeline,
    nameNotes,
    validateMusic,
  } = require(path.join(out, 'lib/music-gift.js'));
  const { rhythmMessages } = require(path.join(out, 'lib/rhythm-i18n.js'));
  const info = {
    ...input,
    country: 'trinidad',
    musicKind: 'rhythm',
    dance: 'sway',
  };
  const design = musicDesign(info),
    recipe = design.music;
  assert.equal(recipe.kind, 'rhythm');
  assert.match(design.nickname, /Ocean Spark Alex/);
  assert.notEqual(
    musicDesign({ ...info, likes: 'coffee' }).nickname,
    design.nickname,
  );
  const score = rhythmTimeline(recipe);
  assert.deepEqual(
    score.filter((e) => e.part === 'name').map((e) => e.midi),
    nameNotes(info.name).map((n) => n.midi),
  );
  const giver = nameNotes(info.giver);
  assert.deepEqual(
    score.filter((e) => e.part === 'giver').map((e) => e.midi),
    [giver[0].midi, giver.at(-1).midi],
  );
  const full = musicPCM(recipe),
    short = musicPCM(recipe, 0, true);
  assert.ok(full.duration > 15 && full.duration < 25);
  assert.ok(full.pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  assert.ok(short.duration < 3);
  assert.deepEqual(
    short.pcm.slice(0, -1000),
    full.pcm.slice(0, short.pcm.length - 1000),
  );
  assert.notDeepEqual(
    full.pcm,
    musicPCM(musicDesign({ ...info, dance: 'jump' }).music).pcm,
  );
  assert.deepEqual(musicPCM(recipe, 2).pcm, full.pcm);
  assert.throws(() => validateMusic({ ...recipe, nickname: 44 }));
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi'])
    assert.deepEqual(
      Object.keys(rhythmMessages[locale]),
      Object.keys(rhythmMessages.en),
    );
});
void test('Alebrije safety rejections are identified distinctly and never retried or rerouted', async () => {
  const old = global.fetch;
  let calls = 0;
  try {
    global.fetch = async () => {
      calls++;
      return Response.json(
        { error: { code: 'moderation_blocked' } },
        { status: 400 },
      );
    };
    const res = await artRoute.POST(
      request('art', { input: { ...input, country: 'mexico' }, design }),
    );
    assert.equal(res.status, 422);
    assert.equal((await res.json()).code, 'moderation');
    assert.equal(calls, 1);
  } finally {
    global.fetch = old;
  }
});
void test('authorized photos reach vision and reference edits; disabled or malformed photos do not', async () => {
  const old = global.fetch;
  const bytes = Buffer.from([255, 216, 255, 224, 0, 2, 255, 217]);
  const photo = 'data:image/jpeg;base64,' + bytes.toString('base64');
  try {
    let sent,
      endpoint,
      calls = 0,
      countryUnderTest = 'japan';
    global.fetch = async (url, options) => {
      calls++;
      endpoint = url;
      sent =
        options.body instanceof FormData
          ? options.body
          : JSON.parse(options.body);
      if (url.endsWith('/responses'))
        return Response.json({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify(
                    countryUnderTest === 'mexico' ? alebrijeDesign : design,
                  ),
                },
              ],
            },
          ],
        });
      assert.equal(options.headers['Content-Type'], undefined);
      return Response.json({ data: [{ b64_json: png.toString('base64') }] });
    };
    for (const country of [
      'japan',
      'scotland',
      'india',
      'mexico',
      'trinidad',
    ]) {
      countryUnderTest = country;
      assert.equal(
        (
          await designRoute.POST(
            request('design', {
              input: { ...input, country },
              photo,
              usePhoto: true,
            }),
          )
        ).status,
        200,
      );
      const usesPhoto = ['india', 'mexico'].includes(country);
      if (usesPhoto) assert.equal(sent.input[0].content[1].image_url, photo);
      else {
        assert.equal(typeof sent.input, 'string');
        assert.ok(!JSON.stringify(sent).includes(photo));
      }
      assert.equal(sent.store, false);
      if (usesPhoto) assert.match(sent.instructions, /visible/i);
    }
    for (const country of ['india', 'mexico']) {
      assert.equal(
        (
          await artRoute.POST(
            request('art', {
              input: { ...input, country },
              design,
              photo,
              usePhoto: true,
            }),
          )
        ).status,
        200,
      );
      assert.ok(endpoint.endsWith('/images/edits'));
      assert.deepEqual(
        Buffer.from(await sent.get('image').arrayBuffer()),
        bytes,
      );
      assert.equal(sent.has('input_fidelity'), false);
      assert.equal(sent.get('quality'), 'medium');
    }
    const before = calls;
    assert.equal(
      (
        await designRoute.POST(
          request('design', {
            input: { ...input, country: 'india' },
            photo: 'http://private.test/portrait',
            usePhoto: true,
          }),
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await artRoute.POST(
          request('art', {
            input: { ...input, country: 'india' },
            design,
            photo: 'data:image/jpeg;base64,eA==',
            usePhoto: true,
          }),
        )
      ).status,
      400,
    );
    assert.equal(calls, before);
    assert.equal(
      (
        await designRoute.POST(
          request('design', { input, photo, usePhoto: false }),
        )
      ).status,
      200,
    );
    assert.equal(typeof sent.input, 'string');
    assert.ok(!JSON.stringify(sent).includes(photo));
  } finally {
    global.fetch = old;
  }
});
void test('image upstream faults recover once; authentication, limits and safety blocks never retry', async () => {
  const old = global.fetch;
  try {
    let calls = 0;
    global.fetch = async () =>
      ++calls === 1
        ? Response.json({ error: { code: 'server_error' } }, { status: 502 })
        : Response.json({ data: [{ b64_json: png.toString('base64') }] });
    const result = await artRoute.POST(request('art', { input, design }));
    assert.equal(result.status, 200);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), png);
    assert.equal(calls, 2);
    calls = 0;
    global.fetch = async () => {
      calls++;
      return Response.json(
        { error: { code: 'server_error' } },
        { status: 500 },
      );
    };
    assert.equal(
      (await artRoute.POST(request('art', { input, design }))).status,
      502,
    );
    assert.equal(calls, 2);
    for (const [status, code] of [
      [401, 'invalid_api_key'],
      [403, 'permission_denied'],
      [429, 'insufficient_quota'],
      [400, 'content_policy_violation'],
    ]) {
      calls = 0;
      global.fetch = async () => {
        calls++;
        return Response.json({ error: { code } }, { status });
      };
      assert.notEqual(
        (await artRoute.POST(request('art', { input, design }))).status,
        200,
      );
      assert.equal(calls, 1);
    }
  } finally {
    global.fetch = old;
  }
});
function registeredOwner(country = 'japan') {
  const crypto = require('node:crypto');
  const token = crypto
    .createHash('sha256')
    .update('contract-profile-' + country)
    .digest('hex');
  const owner = crypto.createHash('sha256').update(token).digest('hex');
  const homeCountry =
    {
      japan: 'JP',
      scotland: 'GB-SCT',
      india: 'IN',
      mexico: 'MX',
      trinidad: 'TT',
    }[country] || 'JP';
  budgetDB
    .prepare(
      'INSERT INTO profiles(owner,metadata,updated) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET metadata=excluded.metadata,updated=excluded.updated',
    )
    .run(
      owner,
      JSON.stringify({ name: 'Maya', homeCountry, socials: [] }),
      Date.now(),
    );
  return token;
}
let requestNumber = 0;
function request(route, data, key = true) {
  return new Request('https://musubi.test/api/' + route, {
    method: 'POST',
    headers: {
      'cf-connecting-ip': 'contract-' + ++requestNumber,
      'content-type': 'application/json',
      origin: 'https://musubi.test',
      Cookie: 'musubi-visitor=' + browserSeed,
      Authorization: 'Bearer ' + registeredOwner(data?.input?.country),
      ...(key
        ? { 'x-openai-key': 'test-only', 'x-elevenlabs-key': 'test-only' }
        : {}),
    },
    body: JSON.stringify(data),
  });
}
void test('all five locales cover every visible label and every culture', () => {
  const keys = Object.keys(messages.en).sort();
  for (const locale of Object.keys(languages)) {
    assert.deepEqual(Object.keys(messages[locale]).sort(), keys);
    for (const text of Object.values(messages[locale])) assert.ok(text.trim());
    for (const id of ['japan', 'scotland', 'india', 'mexico', 'trinidad'])
      for (const value of Object.values(culture(locale, id)))
        assert.ok(value.trim());
  }
  assert.equal(culture('en', 'scotland').name, 'Tartan (Pattern)');
  assert.equal(culture('en', 'india').name, 'Kaavad (Story)');
  assert.equal(culture('en', 'mexico').name, 'Alebrije (Creature)');
  for (const locale of Object.keys(languages))
    assert.equal(messages[locale].start, 'culture gifts from your story');
  assert.deepEqual(
    ['japan', 'scotland', 'india', 'mexico', 'trinidad'].map(
      (id) => culture('ja', id).name,
    ),
    [
      'kanji（名前）',
      'Tartan（模様）',
      'Kaavad（物語）',
      'Alebrije（生き物）',
      'Calypso（音楽）',
    ],
  );
});
void test('only the recipient name is mandatory across cultures; language remains validated', () => {
  assert.equal(validateInput({ ...input, meetingPlace: '' }).meetingPlace, '');
  assert.equal(
    validateInput({ ...input, country: 'india', meetingPlace: '' }).language,
    'ja',
  );
  assert.throws(() => validateInput({ ...input, language: 'xx' }));
  assert.equal(validateInput(input).meetingPlace, 'Kyoto café');
  assert.equal(validateInput({ ...input, likes: '' }).likes, '');
  assert.throws(() => validateInput({ ...input, name: '' }));
});
void test('tartan preserves inferred colors and both names affect the thread sequence', () => {
  const i = { ...input, colorA: '#2266aa', colorB: '#553322' };
  assert.deepEqual(sett(i), sett(i));
  assert.notDeepEqual(sett(i), sett({ ...i, giver: 'Jane' }));
  assert.ok(sett(i).some((s) => s.color === '#553322'));
  assert.ok(sett(i).some((s) => s.color === '#2266aa'));
});
void test('each gift language reaches the text-generation instruction', async () => {
  const original = global.fetch;
  try {
    for (const [locale, name] of Object.entries(languages)) {
      let payload;
      global.fetch = async (url, options) => {
        payload = JSON.parse(options.body);
        return Response.json({
          output: [
            {
              content: [{ type: 'output_text', text: JSON.stringify(design) }],
            },
          ],
        });
      };
      const response = await designRoute.POST(
        request('design', { input: { ...input, language: locale } }),
      );
      assert.equal(response.status, 200);
      assert.equal((await response.json()).design.title, input.name);
      assert.ok(
        payload.instructions.includes('Write EVERY visible field in ' + name),
      );
      assert.equal(JSON.parse(payload.input).meetingPlace, input.meetingPlace);
    }
  } finally {
    global.fetch = original;
  }
});
void test('new AI designs request exactly three HEX colors without breaking saved image gifts', async () => {
  const { cleanDesign, designSchema } = require(
    path.join(out, 'lib/server-ai.js'),
  );
  const original = global.fetch;
  try {
    let sent;
    global.fetch = async (url, options) => {
      if (url.includes('/images/'))
        return Response.json({ data: [{ b64_json: png.toString('base64') }] });
      sent = JSON.parse(options.body);
      return Response.json({
        output: [
          {
            content: [
              { type: 'output_text', text: JSON.stringify(alebrijeDesign) },
            ],
          },
        ],
      });
    };
    const response = await designRoute.POST(
      request('design', { input: { ...input, country: 'mexico' } }),
    );
    assert.equal(response.status, 200);
    const generated = (await response.json()).design;
    assert.deepEqual(generated.alebrijeMeaning, alebrijeDesign.alebrijeMeaning);
    assert.deepEqual(
      sent.text.format.schema.properties.colors,
      designSchema.properties.colors,
    );
    assert.equal(designSchema.properties.colors.minItems, 3);
    assert.equal(designSchema.properties.colors.maxItems, 3);
    const hex = new RegExp(designSchema.properties.colors.items.pattern);
    assert.ok(hex.test('#Ab12CD'));
    for (const bad of ['red', '#abc', '#1234567', '#12345g'])
      assert.equal(hex.test(bad), false);
    for (const colors of [[], ['#2266aa']]) {
      assert.deepEqual(
        cleanDesign({ ...design, colors }, 'mexico').colors,
        colors,
      );
      const image = await artRoute.POST(
        request('art', {
          input: { ...input, country: 'mexico' },
          design: { ...design, colors },
        }),
      );
      assert.equal(image.status, 200);
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
    }
  } finally {
    global.fetch = original;
  }
});
void test('Scotland completes a short palette once and stops repeated incomplete palettes', async () => {
  const original = global.fetch;
  try {
    for (const recovered of [true, false]) {
      let calls = 0;
      global.fetch = async () => {
        calls++;
        const colors = recovered && calls === 2 ? design.colors : [];
        return Response.json({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify({ ...design, colors }),
                },
              ],
            },
          ],
        });
      };
      const response = await designRoute.POST(
        request('design', { input: { ...input, country: 'scotland' } }),
      );
      assert.equal(response.status, recovered ? 200 : 502);
      const result = await response.json();
      if (recovered) assert.deepEqual(result.design.colors, design.colors);
      else assert.equal(result.code, 'generation');
      assert.equal(calls, 2);
    }
  } finally {
    global.fetch = original;
  }
});
void test('Kaavad uses a landscape triptych; Japanese artwork carries the meeting place', async () => {
  const original = global.fetch;
  try {
    let payload;
    global.fetch = async (url, options) => {
      payload = JSON.parse(options.body);
      return Response.json({
        data: [{ b64_json: png.toString('base64') }],
      });
    };
    const response = await artRoute.POST(
      request('art', { input: { ...input, country: 'india' }, design }),
    );
    assert.equal(response.status, 200);
    assert.equal(payload.size, '1536x1024');
    assert.ok(payload.prompt.includes('Three equal-width vertical panels'));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    assert.ok(artPrompt(input, design).includes('Black sumi characters'));
    assert.ok(artPrompt(input, design).includes('one vertical column'));
    assert.ok(artPrompt(input, design).includes('name ONCE'));
    assert.ok(artPrompt(input, design).includes('ONE continuous sheet'));
    assert.ok(artPrompt(input, design).includes(input.meetingPlace));
    assert.ok(artPrompt(input, design).includes('no later compositing'));
  } finally {
    global.fetch = original;
  }
});
void test('seal wrapping preserves exact multilingual names and whole graphemes', () => {
  for (const name of [
    '京都駅',
    'Kyoto café',
    'São Paulo',
    'मुंबई स्टेशन',
    'Café ☕️',
  ]) {
    const lines = wrapSealText(name, 4, (value) => Array.from(value).length);
    assert.equal(lines.join(''), name);
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    });
    assert.deepEqual(
      lines.flatMap((line) =>
        Array.from(segmenter.segment(line), (g) => g.segment),
      ),
      Array.from(segmenter.segment(name), (g) => g.segment),
    );
  }
});
void test('multiple Japanese name candidates are rejected before image generation', async () => {
  const original = global.fetch;
  try {
    for (const kanji of [
      '明久 / 亜礼久',
      '明久\n亜礼久',
      '明久、亜礼久',
      '明久亜礼久',
    ]) {
      global.fetch = async () =>
        Response.json({
          output: [
            {
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify({ ...design, kanji }),
                },
              ],
            },
          ],
        });
      assert.equal(
        (await designRoute.POST(request('design', { input }))).status,
        502,
      );
      global.fetch = async () =>
        assert.fail('Invalid candidates must not reach image generation');
      assert.equal(
        (
          await artRoute.POST(
            request('art', { input, design: { ...design, kanji } }),
          )
        ).status,
        502,
      );
    }
  } finally {
    global.fetch = original;
  }
});
void test('song generation follows the gift language rather than English-only lyrics', async () => {
  const original = global.fetch;
  try {
    let payload;
    global.fetch = async (url, options) => {
      payload = JSON.parse(options.body);
      return new Response(mp3);
    };
    const response = await musicRoute.POST(
      request('music', {
        input: { ...input, country: 'trinidad', language: 'es' },
        design,
      }),
    );
    assert.equal(response.status, 200);
    assert.ok(payload.prompt.includes('Español'));
    assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  } finally {
    global.fetch = original;
  }
});
void test('a sung carnival gift sends six original lines in a strict 30-second arrangement and keeps its chorus', async () => {
  const old = global.fetch;
  const { CARNIVAL_SONG, pcmWav, songLines, nameMotif } = require(
    path.join(out, 'lib/carnival-song.js'),
  );
  const { songMessages } = require(path.join(out, 'lib/song-i18n.js'));
  try {
    let payload;
    global.fetch = async (url, options) => {
      payload = JSON.parse(options.body);
      if (url.endsWith('/responses'))
        return Response.json({
          output: [
            {
              content: [{ type: 'output_text', text: JSON.stringify(design) }],
            },
          ],
        });
      return new Response(mp3, {
        headers: { 'content-type': 'audio/mpeg' },
      });
    };
    const detail = {
      ...input,
      country: 'trinidad',
      language: 'ja',
      pronunciation: 'Arekkusu',
      wish: '会えてうれしい',
    };
    const response = await designRoute.POST(
      request('design', { input: detail }),
    );
    assert.equal(response.status, 200);
    const created = (await response.json()).design;
    assert.deepEqual(created.song, CARNIVAL_SONG);
    assert.ok(/exactly\s+six/i.test(payload.instructions));
    const music = await musicRoute.POST(
      request('music', { input: detail, design: created }),
    );
    assert.equal(music.status, 200);
    assert.equal(payload.respect_sections_durations, true);
    assert.equal(payload.prompt, undefined);
    assert.equal(payload.force_instrumental, undefined);
    assert.deepEqual(
      payload.composition_plan.sections.map((s) => s.duration_ms),
      [7000, 14000, 6000],
    );
    assert.deepEqual(payload.composition_plan.sections[1].lines, [
      ...songLines(design.lyrics).slice(2, 4),
      ...songLines(design.lyrics).slice(2, 4),
    ]);
    assert.ok(
      payload.composition_plan.positive_global_styles.some((s) =>
        s.includes('日本語'),
      ),
    );
    assert.ok(
      payload.composition_plan.positive_global_styles.some((s) =>
        s.includes(JSON.stringify(input.name)),
      ),
    );
    assert.ok(
      !payload.composition_plan.positive_global_styles.some((s) =>
        s.includes('Arekkusu'),
      ),
      'A hidden legacy pronunciation hint does not affect a newly generated song.',
    );
    assert.deepEqual(
      payload.composition_plan.sections[0].lines,
      songLines(design.lyrics).slice(0, 2),
    );
    assert.ok(
      payload.composition_plan.sections[0].positive_local_styles.some((style) =>
        style.includes('app adds an exact three-second'),
      ),
    );
    assert.equal(
      payload.composition_plan.sections.reduce(
        (sum, section) => sum + section.duration_ms,
        0,
      ),
      27000,
    );
    assert.equal(nameMotif('Anna')[0].midi, nameMotif('Anna')[3].midi);
    assert.equal(nameMotif('ABCDEFGHIJK').length, 8);
    assert.equal(nameMotif('美紀').length, 2);
    assert.equal(nameMotif('आशा').length, 2);
    const rate = 8000,
      audio = Float32Array.from(
        { length: rate * 30 },
        (_, i) => Math.sin(i / 13) * 0.5,
      );
    const wav = Buffer.from(await pcmWav([audio], rate, 10, 24).arrayBuffer());
    assert.equal(wav.readUInt32LE(40), rate * 14 * 2);
    assert.equal(
      wav.readInt16LE(44 + rate * 2),
      Math.round(audio[rate * 11] * 32767),
    );
    assert.throws(() => songLines('Only one line'));
    for (const locale of ['ja', 'es', 'pt', 'hi'])
      assert.deepEqual(
        Object.keys(songMessages[locale]),
        Object.keys(songMessages.en),
      );
  } finally {
    global.fetch = old;
  }
});
void test('unfinished Japanese responses recover once while preserving the requested language', async () => {
  const original = global.fetch;
  try {
    const payloads = [];
    global.fetch = async (url, options) => {
      payloads.push(JSON.parse(options.body));
      if (payloads.length === 1)
        return Response.json({
          status: 'incomplete',
          incomplete_details: { reason: 'max_output_tokens' },
          output: [],
        });
      return Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  ...design,
                  recipientStory: '海の青と、二人の出会い。',
                }),
              },
            ],
          },
        ],
      });
    };
    const response = await designRoute.POST(request('design', { input }));
    assert.equal(response.status, 200);
    assert.equal(
      (await response.json()).design.recipientStory,
      '海の青と、二人の出会い。',
    );
    assert.equal(payloads.length, 2);
    assert.ok(payloads[1].max_output_tokens > payloads[0].max_output_tokens);
    for (const p of payloads)
      assert.ok(p.instructions.includes('Write EVERY visible field in 日本語'));
  } finally {
    global.fetch = original;
  }
});
void test('repeated empty responses stop after two attempts and are not authentication failures', async () => {
  const original = global.fetch;
  try {
    let calls = 0;
    global.fetch = async () => {
      calls++;
      return Response.json({
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [],
      });
    };
    const response = await designRoute.POST(request('design', { input }));
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, 'generation');
    assert.equal(calls, 2);
  } finally {
    global.fetch = original;
  }
});
void test('authentication errors and refusals are not retried', async () => {
  const original = global.fetch;
  try {
    for (const denied of [false, true]) {
      let calls = 0;
      global.fetch = async () => {
        calls++;
        return denied
          ? new Response('', { status: 401 })
          : Response.json({ output: [{ content: [{ type: 'refusal' }] }] });
      };
      const response = await designRoute.POST(request('design', { input }));
      assert.equal(
        (await response.json()).code,
        denied ? 'authorization' : 'generation',
      );
      assert.equal(calls, 1);
    }
  } finally {
    global.fetch = original;
  }
});
void test('Japanese artwork requests medium quality with a single correctly spelled name', async () => {
  const original = global.fetch;
  try {
    let sent;
    global.fetch = async (url, options) => {
      sent = JSON.parse(options.body);
      return Response.json({ data: [{ b64_json: png.toString('base64') }] });
    };
    const response = await artRoute.POST(request('art', { input, design }));
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    assert.equal(sent.quality, 'medium');
    assert.equal(sent.model, 'gpt-image-2');
    assert.ok(sent.prompt.includes('gyosho'));
    assert.ok(sent.prompt.includes('name ONCE'));
    assert.ok(sent.prompt.includes(design.kanji));
    assert.ok(sent.prompt.includes(input.meetingPlace));
    assert.ok(sent.prompt.includes('ONE continuous sheet'));
  } finally {
    global.fetch = original;
  }
});
void test('invalid origin and incomplete data cannot reach a paid provider', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => {
      assert.fail('Provider must not be called');
    };
    const bad = new Request('https://musubi.test/api/design', {
      method: 'POST',
      headers: { origin: 'https://other.test' },
      body: JSON.stringify({ input }),
    });
    assert.equal((await designRoute.POST(bad)).status, 403);
    assert.equal(
      (
        await designRoute.POST(
          request('design', { input: { ...input, name: '' } }),
        )
      ).status,
      400,
    );
  } finally {
    global.fetch = original;
  }
});

void test('server credentials replace visitor keys and missing configuration never accepts a browser key', () => {
  const { key } = require(path.join(out, 'lib/server-ai.js'));
  const r = request('design', { input });
  assert.equal(key(r, 'openai'), 'test-managed-openai');
  const saved = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    assert.throws(
      () => key(r, 'openai'),
      (e) => e.status === 503 && e.code === 'missing',
    );
  } finally {
    process.env.OPENAI_API_KEY = saved;
  }
});
void test('surname discovery never assigns ancestry and chosen connections alter the original weave', async () => {
  const { findClan, cleanScottishConnection } = require(
    path.join(out, 'lib/scotland.js'),
  );
  const { cleanDesign } = require(path.join(out, 'lib/server-ai.js'));
  assert.equal(findClan('  RIDDELL  ').name, 'Riddell');
  assert.equal(findClan('Unknown'), undefined);
  assert.equal(findClan('Sean Riddell'), undefined);
  const scottish = validateInput({
    ...input,
    country: 'scotland',
    scottishConnection: { surname: 'Riddell' },
  });
  assert.equal(scottish.scottishConnection.clan, undefined);
  const chosen = {
    ...scottish,
    scottishConnection: {
      surname: 'Riddell',
      clan: 'Riddell',
      region: 'Borders',
    },
    colorC: '#7654ab',
  };
  assert.notDeepEqual(sett(scottish), sett(chosen));
  assert.ok(sett(chosen).some((s) => s.color === '#7654ab'));
  assert.deepEqual(
    cleanDesign(
      { ...design, scottishConnection: chosen.scottishConnection },
      'scotland',
    ).scottishConnection,
    chosen.scottishConnection,
  );
  assert.throws(() => cleanScottishConnection({ clan: 12 }));
  assert.throws(() => cleanScottishConnection({ region: 'a'.repeat(81) }));
  const originalFetch = global.fetch;
  global.fetch = async (_url, init) => {
    const payload = JSON.parse(init.body);
    assert.equal(
      JSON.parse(payload.input).scottishConnection.region,
      'Borders',
    );
    assert.ok(/never proof of ancestry/i.test(payload.instructions));
    return Response.json({
      output: [
        { content: [{ type: 'output_text', text: JSON.stringify(design) }] },
      ],
    });
  };
  try {
    const r = await designRoute.POST(
      request('design', { input: chosen }, false),
    );
    assert.equal(r.status, 200);
    assert.deepEqual(
      (await r.json()).design.scottishConnection,
      chosen.scottishConnection,
    );
  } finally {
    global.fetch = originalFetch;
  }
});
void test('public generation budget is atomic, shared across visitors, and resets daily', async () => {
  const { consumeGenerationBudget } = require(
    path.join(out, 'lib/generation-budget.js'),
  );
  const now = Date.UTC(2030, 0, 1);
  const db = global.__budgetEnv.DB;
  const attempts = await Promise.allSettled(
    Array.from({ length: 25 }, () =>
      consumeGenerationBudget(db, 'one-client', 'music', now),
    ),
  );
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 20);
  assert.ok(
    attempts
      .filter((r) => r.status === 'rejected')
      .every((r) => r.reason.status === 429),
  );

  await assert.rejects(
    () => consumeGenerationBudget(db, 'last-client', 'music', now),
    (e) => e.status === 429,
  );
  await consumeGenerationBudget(db, 'one-client', 'music', now + 86400000);
});

void test('each completed culture gift counts once and all cultures share the browser limit', async () => {
  const usage = require(path.join(out, 'lib/app-usage.js'));
  const tartan = require(path.join(out, 'tartan.js'));
  const seed = 'c'.repeat(64);
  await usage.registerVisit(new Request('https://musubi.test/api/visit'), seed);
  await usage.updateSettings({ limit: 5, period: 'all' });
  const before = (await usage.adminSnapshot()).generated;
  const old = global.fetch;
  const call = (country, route) => {
    const r = request(route, {
      input: {
        ...input,
        country,
        scottishConnection: { weave: 'personal-v2' },
      },
      design,
    });
    r.headers.set('Cookie', 'musubi-visitor=' + seed);
    return r;
  };
  try {
    global.fetch = async (url) =>
      (typeof url === 'string'
        ? url
        : url instanceof Request
          ? url.url
          : url.href
      ).includes('elevenlabs')
        ? new Response(mp3)
        : Response.json({ data: [{ b64_json: png.toString('base64') }] });
    for (const country of [
      'japan',
      'india',
      'mexico',
      'scotland',
      'trinidad',
    ]) {
      const response =
        country === 'scotland'
          ? await tartan.POST(call(country, 'tartan'))
          : country === 'trinidad'
            ? await musicRoute.POST(call(country, 'music'))
            : await artRoute.POST(call(country, 'art'));
      assert.equal(
        response.status,
        200,
        country + ': ' + (response.ok ? '' : await response.text()),
      );
      if (country === 'scotland') {
        assert.equal(response.headers.get('content-type'), 'image/svg+xml');
        const svg = await response.text();
        assert.ok(svg.includes('mask="url(#warp)"'));
        assert.ok(
          svg.includes(design.colors[0]) && svg.includes(design.colors[1]),
        );
        assert.ok(svg.length < 60000);
      }
    }
    assert.equal((await usage.adminSnapshot()).generated, before + 5);
    const owner = await usage.visitorId(call('japan', 'design'));
    assert.equal((await usage.visitorAllowance(owner)).remaining, 0);
    for (const [country, route, handler] of [
      ['scotland', 'tartan', tartan],
      ['japan', 'art', artRoute],
      ['trinidad', 'music', musicRoute],
    ]) {
      const response = await handler.POST(call(country, route));
      assert.equal(response.status, 429);
      assert.equal((await response.json()).code, 'quota');
    }
    assert.equal((await usage.adminSnapshot()).generated, before + 5);
  } finally {
    global.fetch = old;
    await usage.updateSettings({ limit: 500, period: 'day' });
  }
});

void test('invalid song media releases the browser reservation without counting a completed gift', async () => {
  const usage = require(path.join(out, 'lib/app-usage.js'));
  const old = global.fetch,
    seed = 'd'.repeat(64);
  await usage.registerVisit(new Request('https://musubi.test/api/visit'), seed);
  const before = (await usage.adminSnapshot()).generated;
  try {
    global.fetch = async () => new Response('not an MP3');
    const r = request('music', {
      input: { ...input, country: 'trinidad' },
      design,
    });
    r.headers.set('Cookie', 'musubi-visitor=' + seed);
    assert.equal((await musicRoute.POST(r)).status, 502);
    assert.equal((await usage.adminSnapshot()).generated, before);
    assert.equal(
      (await usage.visitorAllowance(await usage.visitorId(r))).used,
      0,
    );
  } finally {
    global.fetch = old;
  }
});

void test('the full clan catalogue changes the woven foundation and survives share validation', () => {
  const { clanConnections, findClan, cleanScottishConnection } = require(
    path.join(out, 'lib/scotland.js'),
  );
  const { cleanDesign } = require(path.join(out, 'lib/server-ai.js'));
  assert.ok(clanConnections.length > 100);
  assert.equal(findClan('McDonald').name, 'MacDonald');
  assert.equal(findClan('Stuart').name, 'Stewart');
  assert.equal(findClan('Riddell').palette, undefined);
  const draft = validateInput({
    ...input,
    country: 'scotland',
    colorA: '#abcdef',
    colorB: '#fedcba',
    colorC: '#112233',
  });
  const sequences = new Set();
  for (const clan of clanConnections) {
    const connection = cleanScottishConnection({
      clan: clan.name,
      weave: 'clan-v1',
    });
    const weave = sett({ ...draft, scottishConnection: connection });
    sequences.add(JSON.stringify(weave));
    assert.ok(weave.some((s) => s.color === '#abcdef'));
    assert.ok(weave.some((s) => s.color === '#fedcba'));
    for (const color of clan.palette || [])
      assert.ok(
        weave.some((s) => s.color === color),
        clan.name,
      );
    assert.deepEqual(
      cleanDesign({ ...design, scottishConnection: connection }, 'scotland')
        .scottishConnection,
      connection,
    );
  }
  assert.ok(sequences.size > 100);
  const selected = {
    ...draft,
    scottishConnection: { clan: 'Campbell', weave: 'clan-v1' },
  };
  assert.notDeepEqual(
    sett(selected),
    sett({
      ...selected,
      scottishConnection: { clan: 'Cameron', weave: 'clan-v1' },
    }),
  );
  assert.notDeepEqual(sett(selected), sett({ ...selected, name: 'Morgan' }));
  assert.notDeepEqual(sett(selected), sett({ ...selected, colorB: '#ff7700' }));
  assert.throws(() =>
    cleanScottishConnection({ clan: 'Campbell', weave: 'unsupported' }),
  );
});
void test('personal tartans reserve most threads for both names, with matching visible letter bands', () => {
  const { nameThreadBands } = require(path.join(out, 'lib/gifts.js'));
  const { clanConnections } = require(path.join(out, 'lib/scotland.js'));
  const { cleanDesign } = require(path.join(out, 'lib/server-ai.js'));
  const draft = validateInput({
    ...input,
    country: 'scotland',
    colorA: '#abcdef',
    colorB: '#fedcba',
    colorC: '#112233',
    scottishConnection: { weave: 'personal-v2', clan: 'Campbell' },
  });
  for (const name of [
    'Alex',
    'A',
    'Maya',
    'आरती',
    '明莉',
    'Jean Luc',
    'abcdefghijklmno',
    'Léa',
  ]) {
    const bands = nameThreadBands(name);
    assert.equal(
      bands.reduce((n, b) => n + b.count, 0),
      64,
    );
    assert.ok(bands.every((b) => b.count > 0 && b.count % 2 === 0));
    const threads = sett({ ...draft, name, giver: name });
    const personal = threads
      .filter((s) => ['giver', 'recipient'].includes(s.source))
      .reduce((n, s) => n + s.count, 0);
    assert.equal(personal, 256);
    assert.ok(personal / threads.reduce((n, s) => n + s.count, 0) >= 2 / 3);
    assert.deepEqual(
      threads
        .filter((s) => s.source === 'recipient')
        .slice(0, bands.length)
        .map((s) => s.count),
      bands.map((s) => s.count),
    );
  }
  assert.deepEqual(nameThreadBands('Léa'), nameThreadBands('Le\u0301a'));
  assert.notDeepEqual(nameThreadBands('A'), nameThreadBands('B'));
  assert.notDeepEqual(
    nameThreadBands('abcdefghX'),
    nameThreadBands('abcdefghY'),
  );
  for (const clan of clanConnections) {
    const connection = { clan: clan.name, weave: 'personal-v2' };
    const threads = sett({ ...draft, scottishConnection: connection });
    for (const color of clan.palette || [])
      assert.ok(
        threads.some((s) => s.color === color),
        clan.name,
      );
    assert.equal(
      threads
        .filter((s) => s.source === 'connection')
        .reduce((n, s) => n + s.count, 0),
      48,
    );
    assert.deepEqual(
      cleanDesign({ ...design, scottishConnection: connection }, 'scotland')
        .scottishConnection,
      connection,
    );
  }
  for (const change of [
    { name: 'Morgan' },
    { giver: 'Mia' },
    { colorA: '#aaaaaa' },
    { colorB: '#bbbbbb' },
    { scottishConnection: { weave: 'personal-v2', clan: 'Cameron' } },
  ]) {
    assert.notDeepEqual(sett(draft), sett({ ...draft, ...change }));
  }
});
void test('default design requests use GPT-6.1 Sol with structured output and supported reasoning', async () => {
  const oldFetch = global.fetch,
    oldModel = process.env.OPENAI_TEXT_MODEL;
  delete process.env.OPENAI_TEXT_MODEL;
  try {
    let sent;
    global.fetch = async (_url, options) => {
      sent = JSON.parse(options.body);
      return Response.json({
        output: [
          { content: [{ type: 'output_text', text: JSON.stringify(design) }] },
        ],
      });
    };
    assert.equal(
      (await designRoute.POST(request('design', { input }))).status,
      200,
    );
    assert.equal(sent.model, 'gpt-6.1-sol');
    assert.equal(sent.reasoning.effort, 'low');
    assert.deepEqual(sent.reasoning, { effort: 'low' });
    assert.equal(sent.text.format.type, 'json_schema');
    assert.equal(sent.text.format.strict, true);
  } finally {
    global.fetch = oldFetch;
    if (oldModel) process.env.OPENAI_TEXT_MODEL = oldModel;
    else delete process.env.OPENAI_TEXT_MODEL;
  }
});
void test('Kaavad interprets named entertainment interests through original themes and explains cultural technique', async () => {
  const old = global.fetch;
  try {
    const personal = {
      ...input,
      country: 'india',
      likes: 'Spy x Family',
      giverLikes: 'SPYFAMILY',
    };
    let designPayload, imagePayload;
    global.fetch = async (url, options) => {
      if (
        (typeof url === 'string'
          ? url
          : url instanceof Request
            ? url.url
            : url.href
        ).endsWith('/responses')
      ) {
        designPayload = JSON.parse(options.body);
        return Response.json({
          output: [
            {
              content: [{ type: 'output_text', text: JSON.stringify(design) }],
            },
          ],
        });
      }
      imagePayload = JSON.parse(options.body);
      return Response.json({ data: [{ b64_json: png.toString('base64') }] });
    };
    const description = await designRoute.POST(
      request('design', { input: personal }),
    );
    assert.equal(description.status, 200);
    assert.equal(JSON.parse(designPayload.input).likes, personal.likes);
    assert.match(designPayload.instructions, /VERIFIED CULTURAL CONTEXT/);
    assert.match(
      designPayload.instructions,
      /paint portable wooden shrines with hinged panels/,
    );
    assert.match(designPayload.instructions, /original motifs/i);
    assert.match(designPayload.instructions, /broad interests only/);
    assert.match(designPayload.instructions, /no franchise character/);
    // A saved brief from before the fix must also get the originality rule on retry.
    const legacy = {
      ...design,
      artPrompt: 'Draw the characters from Spy x Family in all three scenes.',
    };
    const artwork = await artRoute.POST(
      request('art', { input: personal, design: legacy }),
    );
    assert.equal(artwork.status, 200);
    assert.equal(imagePayload.quality, 'medium');
    assert.equal(imagePayload.size, '1536x1024');
    assert.equal(imagePayload.n, 1);
    assert.match(imagePayload.prompt, /interests only, never visual templates/);
    assert.match(imagePayload.prompt, /even if the brief asks for them/);
    assert.match(
      imagePayload.prompt,
      /never existing anime or manga characters or lookalikes/,
    );
    assert.match(imagePayload.prompt, /Bassi Rajasthan/);
  } finally {
    global.fetch = old;
  }
});
void test('operator model and image-quality overrides remain explicit and compatible', () => {
  const { generationSettings } = require(
    path.join(out, 'lib/generation-settings.js'),
  );
  const oldModel = process.env.OPENAI_TEXT_MODEL;
  const oldQuality = process.env.OPENAI_IMAGE_QUALITY;
  try {
    process.env.OPENAI_TEXT_MODEL = 'gpt-6.1-sol';
    for (const quality of ['low', 'medium', 'high']) {
      process.env.OPENAI_IMAGE_QUALITY = quality;
      assert.equal(generationSettings().imageQuality, quality);
      assert.equal(generationSettings().reasoning, 'low');
    }
    delete process.env.OPENAI_IMAGE_QUALITY;
    assert.equal(generationSettings().imageQuality, 'medium');
    process.env.OPENAI_TEXT_MODEL = 'gpt-6-luna';
    assert.equal(generationSettings().reasoning, 'none');
  } finally {
    if (oldModel === undefined) delete process.env.OPENAI_TEXT_MODEL;
    else process.env.OPENAI_TEXT_MODEL = oldModel;
    if (oldQuality === undefined) delete process.env.OPENAI_IMAGE_QUALITY;
    else process.env.OPENAI_IMAGE_QUALITY = oldQuality;
  }
});
void test('all five completion cues are finite, audible, distinct, and short', () => {
  const { renderCompletionCue } = require(
    path.join(out, 'lib/completion-sound.js'),
  );
  const waves = ['japan', 'scotland', 'india', 'mexico', 'trinidad'].map(
    (country) => {
      const wave = renderCompletionCue(country);
      assert.ok(wave.length / 22050 <= 4);
      assert.ok(wave.every(Number.isFinite));
      const peak = wave.reduce((n, sample) => Math.max(n, Math.abs(sample)), 0);
      assert.ok(peak > 0.01 && peak <= 0.301);
      return wave;
    },
  );
  for (let a = 0; a < waves.length; a++)
    for (let b = a + 1; b < waves.length; b++)
      assert.notDeepEqual(waves[a], waves[b]);
});
void test('tartan server SVG stays bounded with the longest two names and selected clan', () => {
  const { tartanSVG } = require(path.join(out, 'lib/tartan.js'));
  const svg = tartanSVG(
    validateInput({
      ...input,
      country: 'scotland',
      name: 'A'.repeat(60),
      giver: 'B'.repeat(60),
      scottishConnection: { weave: 'personal-v2', clan: 'Riddell' },
    }),
  );
  assert.ok(svg.length < 60000);
  assert.ok(!svg.includes('<script'));
  assert.ok(svg.includes('width="1200" height="1600"'));
});
