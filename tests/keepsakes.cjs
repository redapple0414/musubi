/* oxlint-disable typescript/no-require-imports -- CommonJS contract harness with SQLite and mocked object storage. */
const { test } = require('node:test');
process.env.OPENAI_API_KEY = 'test-managed-openai';
process.env.ELEVENLABS_API_KEY = 'test-managed-music';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');
const out = path.resolve('work/keepsake-tests');
fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
for (const file of [
  'admin-copy.json',
  'feedback-copy.json',
  'culture-compact-copy.json',
])
  fs.copyFileSync('lib/' + file, path.join(out, 'lib', file));
fs.copyFileSync(
  'lib/clan-catalogue.json',
  path.join(out, 'lib/clan-catalogue.json'),
);
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}');
const sql = new DatabaseSync(':memory:');
for (const file of fs
  .readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort())
  sql.exec(fs.readFileSync(path.join('drizzle', file), 'utf8'));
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
const objects = new Map();
global.__keepsakeEnv = {
  DB: {
    prepare: (query) => statement(query),
    batch: async (list) => {
      sql.exec('BEGIN');
      try {
        const r = await Promise.all(list.map((v) => v.run()));
        sql.exec('COMMIT');
        return r;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  },
  GIFTS: {
    async put(key, stream, options) {
      objects.set(key, {
        bytes: new Uint8Array(await new Response(stream).arrayBuffer()),
        type: options.httpMetadata.contentType,
      });
    },
    async get(key) {
      const f = objects.get(key);
      return f
        ? { body: f.bytes, httpMetadata: { contentType: f.type } }
        : null;
    },
    async delete(key) {
      for (const k of Array.isArray(key) ? key : [key]) objects.delete(k);
    },
  },
};
fs.writeFileSync(
  path.join(out, 'lib/cloud-env.js'),
  'exports.env=global.__keepsakeEnv;',
);
for (const [source, target] of [
  ['lib/gifts.ts', 'lib/gifts.js'],
  ['lib/scotland.ts', 'lib/scotland.js'],
  ['lib/scotland-i18n.ts', 'lib/scotland-i18n.js'],
  ['lib/service-i18n.ts', 'lib/service-i18n.js'],
  ['lib/generation-budget.ts', 'lib/generation-budget.js'],
  ['lib/app-usage.ts', 'lib/app-usage.js'],
  ['lib/generation-settings.ts', 'lib/generation-settings.js'],
  ['lib/alebrije-photo.ts', 'lib/alebrije-photo.js'],
  ['lib/alebrije-meaning.ts', 'lib/alebrije-meaning.js'],
  ['lib/admin-access.ts', 'lib/admin-access.js'],
  ['lib/feedback.ts', 'lib/feedback.js'],
  ['app/api/feedback/route.ts', 'feedback.js'],
  ['app/api/visit/route.ts', 'visit.js'],
  ['app/api/admin/route.ts', 'admin.js'],
  ['app/api/art/route.ts', 'art.js'],
  ['lib/music-gift.ts', 'lib/music-gift.js'],
  ['lib/carnival-song.ts', 'lib/carnival-song.js'],
  ['lib/song-i18n.ts', 'lib/song-i18n.js'],
  ['lib/music-i18n.ts', 'lib/music-i18n.js'],
  ['lib/rhythm-i18n.ts', 'lib/rhythm-i18n.js'],
  ['lib/i18n.ts', 'lib/i18n.js'],
  ['lib/keepsake-i18n.ts', 'lib/keepsake-i18n.js'],
  ['lib/keepsakes.ts', 'lib/keepsakes.js'],
  ['lib/social-links.ts', 'lib/social-links.js'],
  ['lib/sender-profile.ts', 'lib/sender-profile.js'],
  ['lib/server-ai.ts', 'lib/server-ai.js'],
  ['lib/photo-input.ts', 'lib/photo-input.js'],
  ['lib/cloud-store.ts', 'lib/cloud-store.js'],
  ['app/api/encounters/route.ts', 'encounters.js'],
  ['app/api/encounters/[id]/route.ts', 'encounter.js'],
  ['app/api/gifts/route.ts', 'gifts.js'],
  ['app/api/gifts/[id]/route.ts', 'gift.js'],
  ['app/api/received/route.ts', 'received.js'],
  ['app/api/received/[id]/route.ts', 'received-gift.js'],
  ['app/api/received/[id]/share/route.ts', 'received-share.js'],
  ['lib/map-countries.ts', 'lib/map-countries.js'],
  ['lib/collection-i18n.ts', 'lib/collection-i18n.js'],
  ['app/api/design/route.ts', 'design.js'],
  ['app/api/transcribe/route.ts', 'transcribe.js'],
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
const encounters = require(path.join(out, 'encounters.js')),
  encounter = require(path.join(out, 'encounter.js')),
  gifts = require(path.join(out, 'gifts.js')),
  gift = require(path.join(out, 'gift.js')),
  designRoute = require(path.join(out, 'design.js'));
const { keepsakeMessages } = require(path.join(out, 'lib/keepsake-i18n.js'));
const { validateInput } = require(path.join(out, 'lib/gifts.js'));
const alice = 'a'.repeat(64),
  bob = 'b'.repeat(64);
const aliceHash = require('node:crypto')
  .createHash('sha256')
  .update(alice)
  .digest('hex');
sql
  .prepare('INSERT INTO app_visitors (id,first_seen,last_seen) VALUES (?,?,?)')
  .run(aliceHash, Date.now(), Date.now());
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=',
  'base64',
);
function registeredProfile(who = alice, country = 'japan') {
  if (!who) return;
  const owner = require('node:crypto')
    .createHash('sha256')
    .update(who)
    .digest('hex');
  const homeCountry =
    {
      japan: 'JP',
      scotland: 'GB-SCT',
      india: 'IN',
      mexico: 'MX',
      trinidad: 'TT',
    }[country] || 'JP';
  sql
    .prepare(
      'INSERT INTO profiles(owner,metadata,updated) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET metadata=excluded.metadata,updated=excluded.updated',
    )
    .run(
      owner,
      JSON.stringify({ name: 'Maya', homeCountry, socials: [] }),
      Date.now(),
    );
}
function registeredToken(who) {
  registeredProfile(who);
  return who;
}
registeredProfile(alice);
function request(
  route,
  method = 'GET',
  body,
  who = alice,
  origin = 'https://musubi.test',
) {
  if (['design', 'art', 'music', 'tartan'].includes(route)) {
    let payload;
    try {
      payload = typeof body === 'string' ? JSON.parse(body) : body;
    } catch {}
    registeredProfile(who, payload?.input?.country);
  }
  return new Request('https://musubi.test/api/' + route, {
    method,
    headers: {
      origin,
      Cookie: 'musubi-visitor=' + alice,
      ...(who ? { Authorization: 'Bearer ' + who } : {}),
    },
    ...(method === 'GET' ? {} : { body }),
  });
}
const params = (id) => ({ params: Promise.resolve({ id }) });
/** Pre-rule copies remain valid even though a new second-recipient POST is rejected. */
async function seedHistoricalReceipt(source, who) {
  const crypto = require('node:crypto');
  const id = crypto.randomBytes(16).toString('hex');
  const owner = crypto.createHash('sha256').update(who).digest('hex');
  const original = sql
    .prepare('SELECT * FROM shared_gifts WHERE id=?')
    .get(source);
  const copyMedia = (key, kind) => {
    if (!key) return null;
    const old = objects.get(key);
    assert.ok(old);
    const target = 'received/' + id + '/' + kind;
    objects.set(target, { bytes: new Uint8Array(old.bytes), type: old.type });
    return target;
  };
  sql
    .prepare(
      'INSERT INTO received_gifts(id,owner,source,sender_owner,metadata,image,audio,created) VALUES(?,?,?,?,?,?,?,?)',
    )
    .run(
      id,
      owner,
      source,
      original.owner,
      original.metadata,
      copyMedia(original.image, 'image'),
      copyMedia(original.audio, 'audio'),
      Date.now(),
    );
  const received = require(path.join(out, 'received.js'));
  const existing = await received.POST(
    request('received', 'POST', JSON.stringify({ giftId: source }), who),
  );
  assert.equal(existing.status, 200);
  assert.equal((await existing.json()).id, id);
  return id;
}
function contact(id) {
  const f = new FormData();
  f.set('name', 'Alex');
  f.set('country', 'Portugal');
  f.set('place', '京都駅');
  f.set('likes', 'ocean');
  if (id) f.set('id', id);
  return f;
}
const input = {
  country: 'japan',
  name: 'Alex',
  likes: 'ocean',
  giver: 'Maya',
  giverLikes: 'coffee',
  meetingPlace: '京都駅',
  recipientCountry: 'Portugal',
  language: 'ja',
};
const design = {
  title: 'Alex',
  subtitle: '贈り物',
  recipientStory: '海の物語',
  giverStory: '出会いの物語',
  artPrompt: 'private art instructions',
  kanji: '亜玲',
  reading: 'あれい',
  meaning: '美しい音',
  nickname: '',
  lyrics: '',
  colors: ['#112233', '#445566', '#778899'],
};
void test('a unified music gift survives public sharing and private saving without exposing the birthday', async () => {
  const { musicDesign, musicWav } = require(
    path.join(out, 'lib/music-gift.js'),
  );
  const received = require(path.join(out, 'received.js')),
    receivedGift = require(path.join(out, 'received-gift.js'));
  const detail = {
    ...input,
    country: 'trinidad',
    musicKind: 'rhythm',
    birthday: '1990-07-22',
    timeOfDay: 'night',
    dance: 'jump',
  };
  const score = musicDesign(detail),
    form = new FormData();
  form.set('gift', JSON.stringify({ input: detail, design: score }));
  const res = await gifts.POST(request('gifts', 'POST', form));
  assert.equal(res.status, 201);
  const id = (await res.json()).id;
  const publicCopy = await (
    await gift.GET(request('gifts/' + id, 'GET', undefined, null), params(id))
  ).json();
  assert.equal(publicCopy.design.music.kind, 'rhythm');
  assert.equal(publicCopy.design.music.nickname, score.nickname);
  assert.ok(!JSON.stringify(publicCopy).includes('1990-07-22'));
  const before = Buffer.from(
    await musicWav(publicCopy.design.music, 2).arrayBuffer(),
  );
  const saved = await received.POST(
    request('received', 'POST', JSON.stringify({ giftId: id }), bob),
  );
  assert.equal(saved.status, 201);
  const savedId = (await saved.json()).id;
  await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
  const privateCopy = await (
    await receivedGift.GET(
      request('received/' + savedId, 'GET', undefined, bob),
      params(savedId),
    )
  ).json();
  assert.deepEqual(
    Buffer.from(await musicWav(privateCopy.design.music, 2).arrayBuffer()),
    before,
  );
  await receivedGift.DELETE(
    request('received/' + savedId, 'DELETE', undefined, bob),
    params(savedId),
  );
});
void test('vocal gifts require audio and preserve the same lyrics, cover and performance in received gifts', async () => {
  const { CARNIVAL_SONG } = require(path.join(out, 'lib/carnival-song.js'));
  const received = require(path.join(out, 'received.js')),
    receivedGift = require(path.join(out, 'received-gift.js'));
  const bytes = Buffer.from([
    73, 68, 51, 4, 0, 0, 0, 0, 0, 0, 255, 251, 144, 0,
  ]);
  const score = {
    ...design,
    song: CARNIVAL_SONG,
    lyrics:
      '海で会えたね\nカフェのひととき\nAlex 君の名前\n波に乗せよう\nMayaからの歌\nまた会おうね',
  };
  const f = new FormData();
  f.set(
    'gift',
    JSON.stringify({ input: { ...input, country: 'trinidad' }, design: score }),
  );
  assert.equal((await gifts.POST(request('gifts', 'POST', f))).status, 400);
  f.set('audio', new Blob([bytes], { type: 'audio/mpeg' }), 'song.mp3');
  f.set('image', new Blob([png], { type: 'image/png' }), 'cover.png');
  const made = await gifts.POST(request('gifts', 'POST', f));
  assert.equal(made.status, 201);
  const id = (await made.json()).id;
  const publicGift = await (
    await gift.GET(request('gifts/' + id, 'GET', undefined, null), params(id))
  ).json();
  assert.equal(publicGift.design.lyrics, score.lyrics);
  assert.deepEqual(publicGift.design.song, CARNIVAL_SONG);
  const saved = await received.POST(
    request('received', 'POST', JSON.stringify({ giftId: id }), bob),
  );
  assert.equal(saved.status, 201);
  const copyId = (await saved.json()).id;
  await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
  const stored = await (
    await receivedGift.GET(
      request('received/' + copyId, 'GET', undefined, bob),
      params(copyId),
    )
  ).json();
  assert.equal(stored.design.lyrics, score.lyrics);
  assert.equal(stored.audio, true);
  assert.equal(stored.image, true);
  const audio = await receivedGift.GET(
    request('received/' + copyId + '?media=audio', 'GET', undefined, bob),
    params(copyId),
  );
  assert.deepEqual(Buffer.from(await audio.arrayBuffer()), bytes);
  await receivedGift.DELETE(
    request('received/' + copyId, 'DELETE', undefined, bob),
    params(copyId),
  );
});
void test('opening an owned link does not receive it, and removing a private received copy preserves the source and a historical second recipient', async () => {
  const received = require(path.join(out, 'received.js'));
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const third = 'c'.repeat(64);
  const form = new FormData();
  form.set('gift', JSON.stringify({ input, design }));
  form.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
  const made = await gifts.POST(request('gifts', 'POST', form));
  assert.equal(made.status, 201);
  const source = (await made.json()).id;
  const before = sql
    .prepare('SELECT count(*) AS n FROM received_gifts')
    .get().n;
  let copy, otherCopy;
  try {
    const own = await received.POST(
      request('received', 'POST', JSON.stringify({ giftId: source }), alice),
    );
    assert.equal(own.status, 200);
    assert.deepEqual(await own.json(), {
      ownGift: true,
      source,
      profile: { name: 'Maya', homeCountry: 'JP', socials: [] },
      profileSeeded: false,
    });
    assert.equal(
      sql.prepare('SELECT count(*) AS n FROM received_gifts').get().n,
      before,
    );
    const save = async (who) => {
      const response = await received.POST(
        request('received', 'POST', JSON.stringify({ giftId: source }), who),
      );
      assert.equal(response.status, 201);
      return (await response.json()).id;
    };
    copy = await save(bob);
    const denied = await received.POST(
      request('received', 'POST', JSON.stringify({ giftId: source }), third),
    );
    assert.equal(denied.status, 409);
    assert.equal((await denied.json()).code, 'giftAlreadyReceived');
    otherCopy = await seedHistoricalReceipt(source, third);
    assert.equal(
      (
        await receivedGift.DELETE(
          request('received/' + copy, 'DELETE', undefined, alice),
          params(copy),
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await receivedGift.DELETE(
          request('received/' + copy, 'DELETE', undefined, bob),
          params(copy),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await receivedGift.GET(
          request('received/' + copy, 'GET', undefined, bob),
          params(copy),
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await gift.GET(
          request('gifts/' + source + '?media=image', 'GET', undefined, null),
          params(source),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await receivedGift.GET(
          request(
            'received/' + otherCopy + '?media=image',
            'GET',
            undefined,
            third,
          ),
          params(otherCopy),
        )
      ).status,
      200,
    );
    // A later, deliberate revisit to the shared link can receive a new private copy.
    copy = await save(bob);
  } finally {
    if (copy)
      await receivedGift.DELETE(
        request('received/' + copy, 'DELETE', undefined, bob),
        params(copy),
      );
    if (otherCopy)
      await receivedGift.DELETE(
        request('received/' + otherCopy, 'DELETE', undefined, third),
        params(otherCopy),
      );
    await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
  }
});
void test('received gifts are separate private durable copies, with idempotent saving and owner-only deletion', async () => {
  const received = require(path.join(out, 'received.js')),
    receivedGift = require(path.join(out, 'received-gift.js'));
  const f = new FormData();
  f.set('gift', JSON.stringify({ input, design }));
  f.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
  const made = await gifts.POST(request('gifts', 'POST', f));
  assert.equal(made.status, 201);
  const source = (await made.json()).id;
  const save = () =>
    received.POST(
      request('received', 'POST', JSON.stringify({ giftId: source }), bob),
    );
  const saved = await save();
  assert.equal(saved.status, 201);
  const id = (await saved.json()).id;
  assert.equal((await (await save()).json()).id, id);
  const mine = await (
    await received.GET(request('received', 'GET', undefined, bob))
  ).json();
  assert.equal(mine.gifts.length, 1);
  assert.equal(
    (await (await received.GET(request('received'))).json()).gifts.length,
    0,
  );
  const contacts = (
    await (
      await encounters.GET(request('encounters', 'GET', undefined, bob))
    ).json()
  ).encounters;
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].linked, true);
  assert.equal(contacts[0].name, 'Maya');
  assert.equal(contacts[0].notes, '');
  assert.equal(contacts[0].photo, false);
  for (const who of [alice, null])
    assert.equal(
      (
        await receivedGift.GET(
          request('received/' + id + '?media=image', 'GET', undefined, who),
          params(id),
        )
      ).status,
      who ? 404 : 401,
    );
  assert.equal(
    (
      await receivedGift.DELETE(
        request('received/' + id, 'DELETE', undefined, alice),
        params(id),
      )
    ).status,
    404,
  );
  assert.equal(
    (await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source)))
      .status,
    200,
  );
  assert.equal(
    (
      await gift.GET(
        request('gifts/' + source, 'GET', undefined, null),
        params(source),
      )
    ).status,
    404,
  );
  const copy = await receivedGift.GET(
    request('received/' + id + '?media=image', 'GET', undefined, bob),
    params(id),
  );
  assert.equal(copy.status, 200);
  assert.deepEqual(Buffer.from(await copy.arrayBuffer()), png);
  assert.equal(
    (
      await receivedGift.DELETE(
        request('received/' + id, 'DELETE', undefined, bob),
        params(id),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await receivedGift.GET(
        request('received/' + id, 'GET', undefined, bob),
        params(id),
      )
    ).status,
    404,
  );
  assert.equal(objects.size, 0);
});
void test('world map resolves multilingual countries, small islands and Scotland without inventing locations', () => {
  const { countryIndex, normalizeCountry } = require(
    path.join(out, 'lib/map-countries.js'),
  );
  const data = JSON.parse(fs.readFileSync('public/world-map.json', 'utf8'));
  const index = countryIndex(data.points);
  for (const [name, code] of [
    ['日本', 'JP'],
    ['Japan', 'JP'],
    ['Japón', 'JP'],
    ['Japão', 'JP'],
    ['जापान', 'JP'],
    ['Scotland', 'GB-SCT'],
    ['スコットランド', 'GB-SCT'],
    ['India', 'IN'],
    ['インド', 'IN'],
    ['Trinidad & Tobago', 'TT'],
    ['T&T', 'TT'],
    ['México', 'MX'],
    ['Portugal', 'PT'],
    ['英国', 'GB'],
  ])
    assert.equal(index.get(normalizeCountry(name))?.code, code, name);
  assert.equal(index.get(normalizeCountry('unknown place')), undefined);
  for (const p of data.points) {
    assert.ok(p.xy.every(Number.isFinite));
    assert.ok(
      p.xy[0] >= 0 && p.xy[0] <= 1000 && p.xy[1] >= 0 && p.xy[1] <= 510,
    );
  }
  assert.ok(data.shapes.length > 150);
  const { collectionMessages } = require(
    path.join(out, 'lib/collection-i18n.js'),
  );
  for (const l of ['en', 'ja', 'es', 'pt', 'hi']) {
    assert.deepEqual(
      Object.keys(collectionMessages[l]).sort(),
      Object.keys(collectionMessages.en).sort(),
    );
    assert.ok(Object.values(collectionMessages[l]).every((v) => v.trim()));
  }
});
void test('all collection and sharing labels exist in all five languages', () => {
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi']) {
    assert.deepEqual(
      Object.keys(keepsakeMessages[locale]).sort(),
      Object.keys(keepsakeMessages.en).sort(),
    );
    assert.ok(
      Object.values(keepsakeMessages[locale]).every(
        (v) => typeof v === 'string' && v.length > 0,
      ),
    );
  }
});
void test('collection records and photos are isolated by owner; edits and removal persist', async () => {
  const before = (await (await encounters.GET(request('encounters'))).json())
    .encounters;
  const bobBefore = (
    await (
      await encounters.GET(request('encounters', 'GET', undefined, bob))
    ).json()
  ).encounters;
  let f = contact();
  f.set('photo', new Blob([png], { type: 'image/png' }), 'test.png');
  const response = await encounters.POST(request('encounters', 'POST', f));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const list = await (await encounters.GET(request('encounters'))).json();
  const created = list.encounters.find((row) => row.id === id);
  assert.equal(created.country, 'Portugal');
  assert.equal(created.place, '京都駅');
  assert.equal(created.photo, true);
  const bobAfter = (
    await (
      await encounters.GET(request('encounters', 'GET', undefined, bob))
    ).json()
  ).encounters;
  assert.deepEqual(bobAfter, bobBefore);
  assert.equal(
    (
      await encounter.GET(
        request('encounters/' + id, 'GET', undefined, bob),
        params(id),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await encounter.GET(
        request('encounters/' + id, 'GET', undefined, null),
        params(id),
      )
    ).status,
    401,
  );
  assert.equal(
    (await encounter.GET(request('encounters/' + id), params(id))).status,
    200,
  );
  assert.equal(
    (
      await encounter.DELETE(
        request('encounters/' + id, 'DELETE', undefined, bob),
        params(id),
      )
    ).status,
    404,
  );
  f = contact(id);
  f.set('place', 'Lisbon');
  f.set('removePhoto', 'true');
  f.set('name', 'Unpermitted change');
  f.set('country', 'Japan');
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', f))).status,
    201,
  );
  assert.equal(
    (await encounter.GET(request('encounters/' + id), params(id))).status,
    200,
  );
  const updated = await (await encounters.GET(request('encounters'))).json();
  const edited = updated.encounters.find((row) => row.id === id);
  assert.equal(edited.place, 'Lisbon');
  assert.equal(edited.photo, true);
  assert.equal(edited.name, 'Alex');
  assert.equal(edited.country, 'Portugal');
  assert.equal(
    (await encounter.DELETE(request('encounters/' + id, 'DELETE'), params(id)))
      .status,
    200,
  );
  assert.equal(
    (await (await encounters.GET(request('encounters'))).json()).encounters
      .length,
    before.length,
  );
});
void test('encounter notes persist privately, survive gift reuse, and clear only on an explicit edit', async () => {
  const form = new FormData();
  form.set('name', 'Miki');
  form.set('notes', 'ブラジルで出会った友達\nまた話したい');
  const response = await encounters.POST(request('encounters', 'POST', form));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const read = async () =>
    (
      await (await encounters.GET(request('encounters'))).json()
    ).encounters.find((record) => record.id === id);
  const record = await read();
  assert.equal(record.country, '');
  assert.equal(record.place, '');
  assert.equal(record.likes, '');
  assert.equal(
    record.notes.replaceAll('\r\n', '\n'),
    'ブラジルで出会った友達\nまた話したい',
  );

  const reuse = new FormData();
  reuse.set('id', id);
  reuse.set('name', 'Miki');
  reuse.set('place', 'Tokyo');
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', reuse))).status,
    201,
  );
  assert.equal(
    (await read()).notes,
    record.notes,
    'reusing an encounter without a notes field keeps the private note',
  );
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', reuse, bob))).status,
    404,
  );
  assert.equal(
    (
      await (
        await encounters.GET(request('encounters', 'GET', undefined, bob))
      ).json()
    ).encounters.some((entry) => entry.id === id),
    false,
  );

  reuse.set('notes', 'x'.repeat(1001));
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', reuse))).status,
    400,
  );
  assert.equal((await read()).notes, record.notes);
  reuse.set('notes', '');
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', reuse))).status,
    201,
  );
  assert.equal((await read()).notes, '');
  assert.equal(
    (await encounter.DELETE(request('encounters/' + id, 'DELETE'), params(id)))
      .status,
    200,
  );
});
void test('gift links expose only gift content, require ownership to revoke, and stop serving revoked media', async () => {
  const f = new FormData();
  f.set(
    'gift',
    JSON.stringify({
      input: { ...input, photo: 'private-photo', secret: 'private-key' },
      design,
      photo: 'private-photo',
    }),
  );
  f.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
  const res = await gifts.POST(request('gifts', 'POST', f));
  assert.equal(res.status, 201);
  const { id, url } = await res.json();
  assert.match(id, /^[a-f0-9]{32}$/);
  assert.equal(url, 'https://musubi.test/gift/' + id);
  const publicResponse = await gift.GET(
    request('gifts/' + id, 'GET', undefined, null),
    params(id),
  );
  const data = await publicResponse.json();
  assert.equal(data.name, 'Alex');
  assert.equal(data.design.kanji, '亜玲');
  assert.equal(data.image, true);
  assert.ok(!('owner' in data));
  assert.ok(!('input' in data));
  assert.ok(!('artPrompt' in data.design));
  assert.ok(!JSON.stringify(data).includes('private-'));
  const asset = await gift.GET(
    request('gifts/' + id + '?media=image', 'GET', undefined, null),
    params(id),
  );
  assert.equal(asset.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()), png);
  assert.equal(
    (
      await gift.DELETE(
        request('gifts/' + id, 'DELETE', undefined, bob),
        params(id),
      )
    ).status,
    404,
  );
  assert.equal(
    (await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id))).status,
    200,
  );
  assert.equal(
    (await gift.GET(request('gifts/' + id, 'GET', undefined, null), params(id)))
      .status,
    404,
  );
  assert.equal(
    (
      await gift.GET(
        request('gifts/' + id + '?media=image', 'GET', undefined, null),
        params(id),
      )
    ).status,
    404,
  );
});
void test('invalid owners, cross-origin writes, oversized bodies and disguised uploads are rejected', async () => {
  assert.equal(
    (await encounters.GET(request('encounters', 'GET', undefined, 'short')))
      .status,
    401,
  );
  assert.equal(
    (
      await encounters.POST(
        request('encounters', 'POST', contact(), alice, 'https://evil.test'),
      )
    ).status,
    403,
  );
  const f = contact();
  f.set(
    'photo',
    new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/png' }),
    'x.png',
  );
  assert.equal(
    (await encounters.POST(request('encounters', 'POST', f))).status,
    400,
  );
  const large = new Request('https://musubi.test/api/encounters', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + alice, 'Content-Length': '99999999' },
    body: 'x',
  });
  assert.equal((await encounters.POST(large)).status, 413);
  assert.equal(
    (await encounter.GET(request('encounters/../bad'), params('../bad')))
      .status,
    404,
  );
});
void test('upload limits are atomic within a day', async () => {
  const { uploadLimit } = require(path.join(out, 'lib/cloud-store.js'));
  const r = request('encounters');
  r.headers.set('cf-connecting-ip', '198.51.100.7');
  for (let n = 0; n < 100; n++) await uploadLimit(r);
  await assert.rejects(
    () => uploadLimit(r),
    (e) => e.status === 429,
  );
});
void test('Japanese calligraphy excludes raw photos and unused photo colors from the creative request', async () => {
  const original = global.fetch;
  let sent;
  try {
    global.fetch = async (url, options) => {
      sent = JSON.parse(options.body);
      return Response.json({
        output: [
          { content: [{ type: 'output_text', text: JSON.stringify(design) }] },
        ],
      });
    };
    const req = new Request('https://musubi.test/api/design', {
      method: 'POST',
      headers: {
        origin: 'https://musubi.test',
        'x-openai-key': 'test-only',
        Cookie: 'musubi-visitor=' + alice,
        Authorization: 'Bearer ' + registeredToken(alice),
      },
      body: JSON.stringify({
        input: {
          ...input,
          photoColors: ['#112233', '#445566', '#778899'],
          photo: 'private-raw-photo',
        },
        photo: 'private-raw-photo',
      }),
    });
    assert.equal((await designRoute.POST(req)).status, 200);
    assert.equal(typeof sent.input, 'string');
    assert.equal(JSON.parse(sent.input).photoColors, undefined);
    assert.ok(!JSON.stringify(sent).includes('private-raw-photo'));
    assert.throws(() =>
      validateInput({
        ...input,
        photoColors: ['http://photo.test/person.jpg'],
      }),
    );
  } finally {
    global.fetch = original;
  }
});
void test('QR image decodes to the exact gift URL', async () => {
  const QRCode = require('qrcode'),
    jsQR = require('jsqr'),
    { PNG } = require('pngjs');
  const url =
    'https://culturebridge-gifts.akarisosuke.chatgpt.site/gift/' +
    'c'.repeat(32);
  const data = await QRCode.toDataURL(url, {
    width: 320,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#172b2b', light: '#ffffff' },
  });
  const image = PNG.sync.read(Buffer.from(data.split(',')[1], 'base64'));
  const decoded = jsQR(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
  );
  assert.equal(decoded.data, url);
});

void test('feedback persists anonymous ratings and reports; retries are idempotent and private fields are discarded', async () => {
  const route = require(path.join(out, 'feedback.js'));
  assert.equal(route.GET, undefined);
  const item = {
    id: crypto.randomUUID(),
    category: 'experience',
    rating: 4,
    message: '会話が広がりました。',
    locale: 'ja',
    giftType: 'mexico',
    source: 'created',
    recipientName: 'private-name',
    photo: 'private-photo',
    token: 'private-token',
  };
  const submit = (data, origin = 'https://musubi.test') =>
    route.POST(request('feedback', 'POST', JSON.stringify(data), null, origin));
  assert.equal((await submit(item)).status, 201);
  assert.equal((await submit(item)).status, 201);
  const rows = sql.prepare('SELECT * FROM feedback WHERE id=?').all(item.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].rating, 4);
  assert.equal(rows[0].message, item.message);
  assert.equal(rows[0].gift_type, 'mexico');
  assert.ok(!JSON.stringify(rows).includes('private-'));
  assert.equal((await submit({ ...item, message: 'Changed' })).status, 409);
  assert.equal(
    (await submit({ ...item, id: crypto.randomUUID() }, 'https://other.test'))
      .status,
    403,
  );
  for (const rating of [0, 6, 2.5, '5'])
    assert.equal(
      (await submit({ ...item, id: crypto.randomUUID(), rating })).status,
      400,
    );
  assert.equal(
    (
      await submit({
        ...item,
        id: crypto.randomUUID(),
        category: 'bug',
        rating: null,
        message: '',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await submit({
        ...item,
        id: crypto.randomUUID(),
        category: 'idea',
        rating: null,
        message: '操作を簡単にしてほしい',
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await submit({
        ...item,
        id: crypto.randomUUID(),
        message: 'x'.repeat(2001),
      })
    ).status,
    400,
  );
  assert.equal(
    (await submit({ ...item, id: crypto.randomUUID(), giftType: 'unknown' }))
      .status,
    400,
  );
});

void test('anonymous feedback submissions are bounded daily without exposing a public listing', async () => {
  const route = require(path.join(out, 'feedback.js'));
  let lastId;
  for (let i = 0; i < 21; i++) {
    const item = {
      id: crypto.randomUUID(),
      category: 'bug',
      rating: null,
      message: 'Local test report',
      locale: 'en',
      giftType: null,
      source: 'general',
    };
    lastId = item.id;
    const response = await route.POST(
      new Request('https://musubi.test/api/feedback', {
        method: 'POST',
        headers: {
          origin: 'https://musubi.test',
          'cf-connecting-ip': '192.0.2.50',
        },
        body: JSON.stringify(item),
      }),
    );
    assert.equal(response.status, i < 20 ? 201 : 429);
  }
  assert.equal(
    sql.prepare('SELECT count(*) as n FROM feedback WHERE id=?').get(lastId).n,
    0,
  );
});

void test('feedback labels include all five grades in all app languages', () => {
  const translations = JSON.parse(
    fs.readFileSync('lib/feedback-copy.json', 'utf8'),
  );
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi']) {
    assert.deepEqual(
      Object.keys(translations[locale]).sort(),
      Object.keys(translations.en).sort(),
    );
    assert.equal(translations[locale].ratingLabels.length, 5);
    assert.deepEqual(Object.keys(translations[locale].questions).sort(), [
      'commonGround',
      'culturalExchange',
      'icebreaker',
      'makeFriends',
    ]);
    for (const [key, value] of Object.entries(translations[locale])) {
      if (key === 'questions')
        for (const question of Object.values(value))
          assert.ok(typeof question === 'string' && question.length > 0);
      else
        assert.ok(
          Array.isArray(value) ||
            (typeof value === 'string' && value.length > 0),
        );
    }
  }
});

void test('browser visits count distinct browsers without retaining recipient data', async () => {
  const visit = require(path.join(out, 'visit.js'));
  const seed = 'c'.repeat(64),
    before = sql.prepare('SELECT count(*) AS n FROM app_visitors').get().n;
  const req = () =>
    new Request('https://musubi.test/api/visit', {
      method: 'POST',
      headers: { origin: 'https://musubi.test' },
      body: JSON.stringify({
        browserId: seed,
        name: 'private-recipient',
        photo: 'private-photo',
      }),
    });
  const first = await visit.POST(req()),
    second = await visit.POST(req());
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.ok(first.headers.get('set-cookie').includes('HttpOnly'));
  assert.ok(first.headers.get('set-cookie').includes('Secure'));
  assert.equal(
    sql.prepare('SELECT count(*) AS n FROM app_visitors').get().n,
    before + 1,
  );
  assert.ok(
    !JSON.stringify(sql.prepare('SELECT * FROM app_visitors').all()).includes(
      'private-',
    ),
  );
  assert.equal(
    (
      await visit.POST(
        new Request('https://musubi.test/api/visit', {
          method: 'POST',
          body: 'null',
        }),
      )
    ).status,
    400,
  );
});

void test('administration requires trusted identity, rejects cross-origin writes, and persists a bounded limit', async () => {
  const route = require(path.join(out, 'admin.js')),
    old = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'owner@musubi.test';
  const req = (
    method,
    email = 'owner@musubi.test',
    user = 'site-user',
    data,
    origin = 'https://musubi.test',
  ) =>
    new Request('https://musubi.test/api/admin', {
      method,
      headers: {
        origin,
        ...(email ? { 'oai-authenticated-user-email': email } : {}),
        ...(user ? { 'oai-authenticated-user-id': user } : {}),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify(data) }),
    });
  try {
    assert.equal((await route.GET(req('GET', null, null))).status, 403);
    assert.equal(
      (await route.GET(req('GET', 'other@musubi.test'))).status,
      403,
    );
    assert.equal(
      (await route.GET(req('GET', 'owner@musubi.test', null))).status,
      403,
    );
    assert.equal(
      (
        await route.POST(
          req(
            'POST',
            'owner@musubi.test',
            'site-user',
            { limit: 2, period: 'all' },
            'https://other.test',
          ),
        )
      ).status,
      403,
    );
    for (const limit of [-1, 501, 2.5, '2'])
      assert.equal(
        (
          await route.POST(
            req('POST', 'owner@musubi.test', 'site-user', {
              limit,
              period: 'day',
            }),
          )
        ).status,
        400,
      );
    assert.equal(
      (
        await route.POST(
          req('POST', 'owner@musubi.test', 'site-user', {
            limit: 2,
            period: ['day'],
          }),
        )
      ).status,
      400,
    );
    const saved = await route.POST(
      req('POST', 'OWNER@musubi.test', 'site-user', {
        limit: 2,
        period: 'all',
      }),
    );
    assert.equal(saved.status, 200);
    assert.equal((await saved.json()).settings.limit, 2);
    assert.equal(
      (await (await route.GET(req('GET'))).json()).settings.period,
      'all',
    );
  } finally {
    if (old === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = old;
  }
});

void test('parallel image reservations enforce the latest quota, release failures, and count success only', async () => {
  const usage = require(path.join(out, 'lib/app-usage.js')),
    db = global.__keepsakeEnv.DB,
    seed = 'd'.repeat(64);
  const r = new Request('https://musubi.test/api/art', {
    headers: { Cookie: 'musubi-visitor=' + seed },
  });
  await usage.registerVisit(new Request('https://musubi.test/api/visit'), seed);
  await usage.updateSettings({ limit: 2, period: 'all' });
  const before = (await usage.adminSnapshot()).generated;
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => usage.reserveGeneration(r, 'mexico')),
  );
  const admitted = results
    .filter((x) => x.status === 'fulfilled')
    .map((x) => x.value);
  assert.equal(admitted.length, 2);
  for (const result of results.filter((x) => x.status === 'rejected'))
    assert.equal(result.reason.code, 'quota');
  await usage.finishGeneration(admitted[0], true);
  await usage.finishGeneration(admitted[1], false);
  const replacement = await usage.reserveGeneration(r, 'india');
  await usage.finishGeneration(replacement, true);
  await assert.rejects(
    () => usage.reserveGeneration(r, 'japan'),
    (e) => e.code === 'quota',
  );
  const id = await usage.visitorId(r),
    allowance = await usage.visitorAllowance(id);
  assert.equal(allowance.used, 2);
  assert.equal(allowance.remaining, 0);
  assert.equal((await usage.adminSnapshot()).generated, before + 2);
  await usage.updateSettings({ limit: 3, period: 'all' });
  const expired = await usage.reserveGeneration(r, 'japan');
  sql
    .prepare('UPDATE generation_runs SET lease_until=? WHERE id=?')
    .run(Date.now() - 1, expired);
  await assert.rejects(() => usage.finishGeneration(expired, true));
  await usage.finishGeneration(expired, false);
  assert.equal((await usage.adminSnapshot()).generated, before + 2);
  await usage.updateSettings({ limit: 0, period: 'day' });
  await assert.rejects(
    () => usage.reserveGeneration(r, 'japan'),
    (e) => e.code === 'quota',
  );
  await usage.updateSettings({ limit: 2, period: 'day' });
  const nextDay = await usage.visitorAllowance(id, db, Date.now() + 86400000);
  assert.equal(nextDay.used, 0);
  assert.equal(nextDay.remaining, 2);
  await usage.updateSettings({ limit: 10, period: 'day' });
});

void test('invalid artwork releases a reserved slot without increasing generated-image metrics', async () => {
  const usage = require(path.join(out, 'lib/app-usage.js')),
    art = require(path.join(out, 'art.js')),
    seed = 'e'.repeat(64),
    original = global.fetch;
  await usage.registerVisit(new Request('https://musubi.test/api/visit'), seed);
  const before = (await usage.adminSnapshot()).generated;
  try {
    global.fetch = async () =>
      Response.json({
        data: [{ b64_json: Buffer.from('invalid PNG').toString('base64') }],
      });
    const r = await art.POST(
      new Request('https://musubi.test/api/art', {
        method: 'POST',
        headers: {
          origin: 'https://musubi.test',
          Cookie: 'musubi-visitor=' + seed,
          Authorization: 'Bearer ' + registeredToken(seed),
        },
        body: JSON.stringify({ input, design: design }),
      }),
    );
    assert.equal(r.status, 500);
    assert.equal((await usage.adminSnapshot()).generated, before);
    const id = await usage.visitorId(
      new Request('https://musubi.test/', {
        headers: { Cookie: 'musubi-visitor=' + seed },
      }),
    );
    assert.equal((await usage.visitorAllowance(id)).used, 0);
  } finally {
    global.fetch = original;
  }
});

void test('all twenty-four gift variants retain their kind and interactive metadata across public links and private received copies', async () => {
  const { giftTypesByCountry } = require(path.join(out, 'lib/gift-types.js'));
  const { giftGenerationDirection } = require(
    path.join(out, 'lib/gift-generation.js'),
  );
  const { makePipeRecipe } = require(path.join(out, 'lib/scotland-pipe.js'));
  const { CARNIVAL_SONG } = require(path.join(out, 'lib/carnival-song.js'));
  const received = require(path.join(out, 'received.js')),
    receivedGift = require(path.join(out, 'received-gift.js'));
  const bytes = Buffer.from([
    73, 68, 51, 4, 0, 0, 0, 0, 0, 0, 255, 251, 144, 0,
  ]);
  let checked = 0;
  for (const [country, kinds] of Object.entries(giftTypesByCountry))
    for (const giftType of kinds) {
      const details = { ...input, country, giftType };
      const composition = {
        ...design,
        kanji: giftType === 'kanji' ? '明久' : '',
        reading: giftType === 'kanji' ? 'Akira' : '',
        lyrics:
          giftType === 'calypso'
            ? 'By the ocean we meet\nA shared memory shines\nAlex, Ocean Voyager\nSail along these lines\nMaya sends this song\nCarry friendship along'
            : '',
      };
      if (country === 'japan') {
        const traditions = giftGenerationDirection(giftType).traditions;
        composition.culture = {
          motifs:
            giftType === 'kamon'
              ? ['maruni', traditions.find((item) => item.id !== 'maruni').id]
              : [traditions[0].id],
          explanation:
            'Two concise factual sentences about this cultural technique.',
          adaptation: 'The recipient’s interests shape this original gift.',
        };
      }
      if (['kaavad', 'bollywood', 'loteria'].includes(giftType))
        composition.cards = Array.from(
          { length: giftType === 'loteria' ? 4 : 3 },
          (_, i) => ({
            title: 'Unique scene ' + i,
            clue: 'A distinct original scene number ' + i,
          }),
        );
      if (giftType === 'bagpipe')
        composition.pipe = makePipeRecipe(details.name);
      if (giftType === 'steelpan')
        composition.pan = { version: 1, duration: 10, giver: details.giver };
      if (giftType === 'robber')
        composition.performance = {
          version: 1,
          text: 'Alex, the Ocean Voyager, greets the world in a playful original tale.',
          nickname: 'Ocean Voyager',
        };
      if (giftType === 'calypso') composition.song = CARNIVAL_SONG;
      const form = new FormData();
      form.set(
        'gift',
        JSON.stringify({
          input: details,
          design: composition,
          format: 'kaavad-v1',
        }),
      );
      if (giftType !== 'calypso')
        form.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
      if (['calypso', 'robber'].includes(giftType))
        form.set(
          'audio',
          new Blob([bytes], { type: 'audio/mpeg' }),
          'voice.mp3',
        );
      const created = await gifts.POST(request('gifts', 'POST', form));
      assert.equal(
        created.status,
        201,
        giftType +
          ' share: ' +
          (created.ok ? '' : await created.clone().text()),
      );
      const id = (await created.json()).id;
      let copyId;
      try {
        const publicGift = await (
          await gift.GET(
            request('gifts/' + id, 'GET', undefined, null),
            params(id),
          )
        ).json();
        assert.equal(publicGift.country, country);
        assert.equal(publicGift.giftType, giftType);
        assert.equal(
          publicGift.format,
          giftType === 'kaavad' ? 'kaavad-v1' : undefined,
        );
        for (const field of [
          'cards',
          'pipe',
          'pan',
          'performance',
          'song',
          'culture',
        ])
          if (composition[field])
            assert.deepEqual(
              publicGift.design[field],
              composition[field],
              giftType + ' ' + field,
            );
        const owned = (
          await (await gifts.GET(request('gifts'))).json()
        ).gifts.find((item) => item.id === id);
        assert.equal(owned.giftType, giftType);
        const saved = await received.POST(
          request('received', 'POST', JSON.stringify({ giftId: id }), bob),
        );
        assert.equal(saved.status, 201, giftType + ' receive');
        copyId = (await saved.json()).id;
        const again = await received.POST(
          request('received', 'POST', JSON.stringify({ giftId: id }), bob),
        );
        assert.equal((await again.json()).id, copyId);
        const copy = await (
          await receivedGift.GET(
            request('received/' + copyId, 'GET', undefined, bob),
            params(copyId),
          )
        ).json();
        assert.equal(copy.giftType, giftType);
        assert.deepEqual(copy.design, publicGift.design);
        checked++;
      } finally {
        if (copyId)
          await receivedGift.DELETE(
            request('received/' + copyId, 'DELETE', undefined, bob),
            params(copyId),
          );
        await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
      }
    }
  assert.equal(checked, 24);
});

void test('sharing rejects wrong-country kinds and incomplete variant media before writing artwork or collection records', async () => {
  const { CARNIVAL_SONG } = require(path.join(out, 'lib/carnival-song.js'));
  const before = sql.prepare('SELECT count(*) AS n FROM shared_gifts').get().n,
    stored = objects.size;
  const create = async (details, composition, withImage, withAudio) => {
    const form = new FormData();
    form.set('gift', JSON.stringify({ input: details, design: composition }));
    if (withImage)
      form.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
    if (withAudio)
      form.set(
        'audio',
        new Blob(
          [Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, 0, 255, 251, 144, 0])],
          { type: 'audio/mpeg' },
        ),
        'voice.mp3',
      );
    return gifts.POST(request('gifts', 'POST', form));
  };
  for (const [country, giftType] of [
    ['japan', 'moko'],
    ['india', 'kimono'],
    ['mexico', 'tartan'],
    ['scotland', 'loteria'],
    ['trinidad', 'sari'],
    ['japan', 'unknown'],
    ['japan', null],
  ])
    assert.equal(
      (await create({ ...input, country, giftType }, design, true, true))
        .status,
      400,
      `${country}/${giftType}`,
    );
  assert.equal(
    (
      await create(
        { ...input, country: 'trinidad', giftType: 'robber' },
        {
          ...design,
          kanji: '',
          reading: '',
          performance: { version: 1, text: 'An original playful voice.' },
        },
        true,
        false,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await create(
        { ...input, country: 'trinidad', giftType: 'calypso' },
        {
          ...design,
          kanji: '',
          reading: '',
          song: CARNIVAL_SONG,
          lyrics:
            'At the ocean we meet\nA shared memory shines\nAlex, Ocean Voyager\nSail along these lines\nMaya sends this song\nCarry friendship along',
        },
        true,
        false,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await create(
        { ...input, country: 'trinidad', giftType: 'steelpan' },
        {
          ...design,
          kanji: '',
          reading: '',
          pan: { version: 1, duration: 10, giver: 'Maya' },
        },
        false,
        true,
      )
    ).status,
    400,
  );
  assert.equal(
    sql.prepare('SELECT count(*) AS n FROM shared_gifts').get().n,
    before,
  );
  assert.equal(objects.size, stored);
});

void test('the finished Calypso WAV remains byte-identical through sharing, receiving and source revocation', async () => {
  const { CARNIVAL_SONG, pcmWav } = require(
    path.join(out, 'lib/carnival-song.js'),
  );
  const received = require(path.join(out, 'received.js')),
    receivedGift = require(path.join(out, 'received-gift.js'));
  const samples = Float32Array.from(
      { length: 8000 * 30 },
      (_, i) => Math.sin(i / 20) * 0.1,
    ),
    finished = pcmWav([samples], 8000, 0, 30),
    bytes = Buffer.from(await finished.arrayBuffer());
  const composition = {
    ...design,
    kanji: '',
    reading: '',
    song: CARNIVAL_SONG,
    lyrics:
      'By the ocean we meet\nA shared memory shines\nAlex, Ocean Voyager\nSail along these lines\nMaya sends this song\nCarry friendship along',
  };
  const form = new FormData();
  form.set(
    'gift',
    JSON.stringify({
      input: { ...input, country: 'trinidad', giftType: 'calypso' },
      design: composition,
    }),
  );
  form.set('audio', finished, 'finished.wav');
  const made = await gifts.POST(request('gifts', 'POST', form));
  assert.equal(made.status, 201, await made.clone().text());
  const id = (await made.json()).id;
  let copy;
  try {
    const publicAudio = await gift.GET(
      request('gifts/' + id + '?media=audio', 'GET', undefined, null),
      params(id),
    );
    assert.equal(publicAudio.headers.get('Content-Type'), 'audio/wav');
    assert.deepEqual(Buffer.from(await publicAudio.arrayBuffer()), bytes);
    const saved = await received.POST(
      request('received', 'POST', JSON.stringify({ giftId: id }), bob),
    );
    assert.equal(saved.status, 201);
    copy = (await saved.json()).id;
    await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
    const ownAudio = await receivedGift.GET(
      request('received/' + copy + '?media=audio', 'GET', undefined, bob),
      params(copy),
    );
    assert.equal(ownAudio.headers.get('Content-Type'), 'audio/wav');
    assert.deepEqual(Buffer.from(await ownAudio.arrayBuffer()), bytes);
  } finally {
    if (copy)
      await receivedGift.DELETE(
        request('received/' + copy, 'DELETE', undefined, bob),
        params(copy),
      );
    await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
  }
});

function darumaContractDesign(kind) {
  const { giftGenerationDirection } = require(
    path.join(out, 'lib/gift-generation.js'),
  );
  return {
    ...design,
    giftType: kind,
    culture: {
      motifs: [giftGenerationDirection(kind).traditions[0].id],
      explanation:
        'Two concise factual sentences about this cultural technique.',
      adaptation: 'The recipient’s interests shape this original gift.',
    },
  };
}
async function createSharedFixture(kind = 'daruma', progress) {
  const form = new FormData();
  form.set(
    'gift',
    JSON.stringify({
      input: {
        ...input,
        giftType: kind,
        wish: kind === 'daruma' ? 'Pass my next exam' : '',
      },
      design: {
        ...darumaContractDesign(kind),
        giftType: kind,
        kanji: kind === 'kanji' ? design.kanji : '',
      },
      ...(progress === undefined ? {} : { daruma: progress }),
    }),
  );
  form.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
  return gifts.POST(request('gifts', 'POST', form));
}
async function sharedFixture(kind = 'daruma') {
  const response = await createSharedFixture(kind);
  assert.equal(response.status, 201, await response.clone().text());
  return (await response.json()).id;
}
async function receivedFixture(source) {
  const received = require(path.join(out, 'received.js'));
  const response = await received.POST(
    request('received', 'POST', JSON.stringify({ giftId: source }), bob),
  );
  assert.equal(response.status, 201, await response.clone().text());
  return (await response.json()).id;
}
function completionImage(width = 1, height = 1, value = 23) {
  const { PNG } = require('pngjs');
  const image = new PNG({ width, height });
  image.data.fill(value);
  const bytes = PNG.sync.write(image);
  return {
    bytes,
    dataUrl: 'data:image/png;base64,' + bytes.toString('base64'),
  };
}
const pupil = { x: 0.35, y: 0.38, r: 0.02 };

void test('daruma editor boundary placement keeps the entire pupil inside portrait and landscape images and passes server validation', () => {
  const { fitDarumaPupil } = require(path.join(out, 'lib/daruma-image.js'));
  const { normalizeDarumaPupil } = require(path.join(out, 'lib/daruma.js'));
  const cases = [
    { aspect: 2 / 3, point: { x: 0, y: 0, r: 0.006 } },
    { aspect: 2 / 3, point: { x: 1, y: 1, r: 0.07 } },
    { aspect: 3 / 2, point: { x: 0, y: 1, r: 0.025 } },
    { aspect: 3 / 2, point: { x: 1, y: 0, r: 0.07 } },
    { aspect: 2, point: { x: -1, y: 2, r: 0.12 } },
    { aspect: 1 / 2, point: { x: 2, y: -1, r: 0.12 } },
  ];
  for (const { aspect, point } of cases) {
    const fitted = fitDarumaPupil(point, aspect);
    assert.deepEqual(normalizeDarumaPupil(fitted), fitted);
    assert.ok(fitted.x - fitted.r >= 0);
    assert.ok(fitted.x + fitted.r <= 1);
    assert.ok(fitted.y - fitted.r * aspect >= 0);
    assert.ok(fitted.y + fitted.r * aspect <= 1);
    assert.equal(
      fitted.r,
      point.r,
      'normal images preserve the selected brush size',
    );
  }
  assert.deepEqual(
    fitDarumaPupil(pupil, 2 / 3),
    pupil,
    'interior placement is unchanged',
  );
  for (const aspect of [0, -1, NaN, Infinity])
    assert.throws(() => fitDarumaPupil(pupil, aspect), /aspect/);
  assert.throws(
    () => fitDarumaPupil({ ...pupil, r: 0.12 }, 5),
    /aspect/,
    'an image too shallow for the selected pupil is rejected',
  );
});

void test('daruma canvas rejects invalid or vertically clipped pupils before drawing and closes the bitmap', async () => {
  const { fillDarumaEye } = require(path.join(out, 'lib/daruma-image.js'));
  const originalFetch = global.fetch;
  const originalBitmap = global.createImageBitmap;
  let fetches = 0,
    closed = 0;
  try {
    global.fetch = async () => {
      fetches++;
      return new Response(png);
    };
    for (const point of [
      { ...pupil, x: -0.1 },
      { ...pupil, r: 0.2 },
      { ...pupil, y: NaN },
    ])
      await assert.rejects(() =>
        fillDarumaEye('https://musubi.test/image.png', point),
      );
    assert.equal(fetches, 0, 'invalid normalized points never load an image');
    global.createImageBitmap = async () => ({
      width: 300,
      height: 100,
      close() {
        closed++;
      },
    });
    await assert.rejects(
      () =>
        fillDarumaEye('https://musubi.test/image.png', { ...pupil, y: 0.02 }),
      /pupil/,
    );
    assert.equal(closed, 1);
  } finally {
    global.fetch = originalFetch;
    if (originalBitmap === undefined) delete global.createImageBitmap;
    else global.createImageBitmap = originalBitmap;
  }
});

void test('a recipient can fill a daruma eye, reload it and share a completed snapshot without changing the original or consuming AI quota', async () => {
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const receivedShare = require(path.join(out, 'received-share.js'));
  const source = await sharedFixture();
  const id = await receivedFixture(source);
  const originalKey = sql
    .prepare('SELECT image FROM received_gifts WHERE id=?')
    .get(id).image;
  const beforeRuns = sql
    .prepare('SELECT count(*) AS n FROM generation_runs')
    .get().n;
  const beforeGenerated = sql
    .prepare("SELECT count(*) AS n FROM generation_runs WHERE status='success'")
    .get().n;
  const completed = completionImage();
  const payload = JSON.stringify({ image: completed.dataUrl, pupil });
  const oldFetch = global.fetch;
  let shared;
  try {
    global.fetch = async () => {
      throw new Error('Eye filling must never contact an AI provider');
    };
    for (const [who, expected] of [
      [alice, 404],
      [null, 401],
    ])
      assert.equal(
        (
          await receivedGift.PATCH(
            request('received/' + id, 'PATCH', payload, who),
            params(id),
          )
        ).status,
        expected,
      );
    assert.equal(
      (
        await receivedGift.PATCH(
          request(
            'received/' + id,
            'PATCH',
            payload,
            bob,
            'https://other.test',
          ),
          params(id),
        )
      ).status,
      403,
    );
    const response = await receivedGift.PATCH(
      request('received/' + id, 'PATCH', payload, bob),
      params(id),
    );
    assert.equal(response.status, 200, await response.clone().text());
    const finished = await response.json();
    assert.equal(finished.daruma.status, 'fulfilled');
    assert.deepEqual(finished.daruma.pupil, pupil);
    assert.ok(Number.isFinite(finished.daruma.fulfilledAt));
    const reloaded = await (
      await receivedGift.GET(
        request('received/' + id, 'GET', undefined, bob),
        params(id),
      )
    ).json();
    assert.deepEqual(reloaded.daruma, finished.daruma);
    const privateMedia = await receivedGift.GET(
      request('received/' + id + '?media=image', 'GET', undefined, bob),
      params(id),
    );
    assert.deepEqual(
      Buffer.from(await privateMedia.arrayBuffer()),
      completed.bytes,
    );
    assert.deepEqual(
      Buffer.from(objects.get(originalKey).bytes),
      png,
      'the unfilled artwork stays available in storage',
    );
    const restoredOriginal = await receivedGift.GET(
      request('received/' + id + '?media=original', 'GET', undefined, bob),
      params(id),
    );
    assert.equal(restoredOriginal.status, 200);
    assert.deepEqual(Buffer.from(await restoredOriginal.arrayBuffer()), png);
    for (const [who, expected] of [
      [alice, 404],
      [null, 401],
    ])
      assert.equal(
        (
          await receivedGift.GET(
            request(
              'received/' + id + '?media=original',
              'GET',
              undefined,
              who,
            ),
            params(id),
          )
        ).status,
        expected,
      );
    const publicOriginal = await (
      await gift.GET(
        request('gifts/' + source, 'GET', undefined, null),
        params(source),
      )
    ).json();
    assert.equal(publicOriginal.daruma, undefined);
    const originalMedia = await gift.GET(
      request('gifts/' + source + '?media=image', 'GET', undefined, null),
      params(source),
    );
    assert.deepEqual(Buffer.from(await originalMedia.arrayBuffer()), png);
    const second = await receivedGift.PATCH(
      request(
        'received/' + id,
        'PATCH',
        JSON.stringify({
          image: completionImage(1, 1, 77).dataUrl,
          pupil: { ...pupil, x: 0.6 },
        }),
        bob,
      ),
      params(id),
    );
    assert.equal(second.status, 200);
    assert.deepEqual(
      (await second.json()).daruma,
      finished.daruma,
      'a retry does not repaint the first completion',
    );
    const secondMedia = await receivedGift.GET(
      request('received/' + id + '?media=image', 'GET', undefined, bob),
      params(id),
    );
    assert.deepEqual(
      Buffer.from(await secondMedia.arrayBuffer()),
      completed.bytes,
    );
    for (const [who, expected] of [
      [alice, 404],
      [null, 401],
    ])
      assert.equal(
        (
          await receivedShare.POST(
            request('received/' + id + '/share', 'POST', '{}', who),
            params(id),
          )
        ).status,
        expected,
      );
    const published = await receivedShare.POST(
      request('received/' + id + '/share', 'POST', '{}', bob),
      params(id),
    );
    assert.equal(published.status, 201, await published.clone().text());
    const result = await published.json();
    shared = result.id;
    assert.notEqual(shared, source);
    assert.equal(result.url, 'https://musubi.test/gift/' + shared);
    const snapshot = await (
      await gift.GET(
        request('gifts/' + shared, 'GET', undefined, null),
        params(shared),
      )
    ).json();
    assert.deepEqual(snapshot.daruma, finished.daruma);
    const snapshotMedia = await gift.GET(
      request('gifts/' + shared + '?media=image', 'GET', undefined, null),
      params(shared),
    );
    assert.deepEqual(
      Buffer.from(await snapshotMedia.arrayBuffer()),
      completed.bytes,
    );
    assert.equal(
      sql.prepare('SELECT count(*) AS n FROM generation_runs').get().n,
      beforeRuns,
    );
    assert.equal(
      sql
        .prepare(
          "SELECT count(*) AS n FROM generation_runs WHERE status='success'",
        )
        .get().n,
      beforeGenerated,
    );
    await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
    assert.equal(
      (
        await receivedGift.GET(
          request('received/' + id + '?media=image', 'GET', undefined, bob),
          params(id),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await gift.GET(
          request('gifts/' + shared + '?media=image', 'GET', undefined, null),
          params(shared),
        )
      ).status,
      200,
    );
  } finally {
    global.fetch = oldFetch;
    await receivedGift.DELETE(
      request('received/' + id, 'DELETE', undefined, bob),
      params(id),
    );
    assert.equal(
      objects.has(originalKey),
      false,
      'deleting the saved daruma also removes its preserved original',
    );
    assert.ok(
      ![...objects.keys()].some((key) =>
        key.startsWith('received/' + id + '/'),
      ),
      'deletion removes both the original and fulfilled recipient images',
    );
    await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
    if (shared)
      await gift.DELETE(
        request('gifts/' + shared, 'DELETE', undefined, bob),
        params(shared),
      );
  }
});

void test('simultaneous eye-filling retries preserve one completion and remove the losing upload', async () => {
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const source = await sharedFixture();
  const id = await receivedFixture(source);
  const before = objects.size;
  const attempts = [
    { image: completionImage(1, 1, 31), pupil },
    { image: completionImage(1, 1, 53), pupil: { ...pupil, x: 0.4 } },
  ];
  try {
    const responses = await Promise.all(
      attempts.map((attempt) =>
        receivedGift.PATCH(
          request(
            'received/' + id,
            'PATCH',
            JSON.stringify({
              image: attempt.image.dataUrl,
              pupil: attempt.pupil,
            }),
            bob,
          ),
          params(id),
        ),
      ),
    );
    for (const response of responses) assert.equal(response.status, 200);
    const results = await Promise.all(
      responses.map((response) => response.json()),
    );
    assert.deepEqual(results[0].daruma, results[1].daruma);
    const winner = attempts.find(
      (attempt) => attempt.pupil.x === results[0].daruma.pupil.x,
    );
    assert.ok(winner);
    const image = await receivedGift.GET(
      request('received/' + id + '?media=image', 'GET', undefined, bob),
      params(id),
    );
    assert.deepEqual(
      Buffer.from(await image.arrayBuffer()),
      winner.image.bytes,
    );
    assert.equal(
      objects.size,
      before + 1,
      'only the winning completion is retained alongside the original',
    );
  } finally {
    await receivedGift.DELETE(
      request('received/' + id, 'DELETE', undefined, bob),
      params(id),
    );
    await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
  }
});

void test('eye filling rejects non-daruma gifts, invalid positions and mismatched images without changing private artwork', async () => {
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const receivedShare = require(path.join(out, 'received-share.js'));
  const sources = [];
  const copies = [];
  try {
    const source = await sharedFixture();
    sources.push(source);
    const id = await receivedFixture(source);
    copies.push(id);
    const originalKeys = [...objects.keys()].sort((a, b) => a.localeCompare(b));
    const image = completionImage().dataUrl;
    const cases = [
      { image, pupil: { ...pupil, x: -0.1 } },
      { image, pupil: { ...pupil, y: 1.1 } },
      { image, pupil: { ...pupil, y: 0.001 } },
      { image, pupil: { ...pupil, y: 0.999 } },
      { image, pupil: { ...pupil, x: '0.35' } },
      { image, pupil: { ...pupil, y: null } },
      { image, pupil: { ...pupil, r: 0.001 } },
      { image, pupil: { ...pupil, r: 0.2 } },
      { image, pupil: { ...pupil, unexpected: true } },
      { image, pupil: { x: pupil.x, y: pupil.y } },
      { image: completionImage(2, 1).dataUrl, pupil },
      {
        image:
          'data:image/png;base64,' +
          Buffer.from('not a PNG').toString('base64'),
        pupil,
      },
      { image: 'data:image/jpeg;base64,' + png.toString('base64'), pupil },
      { pupil },
    ];
    for (const payload of cases) {
      const result = await receivedGift.PATCH(
        request('received/' + id, 'PATCH', JSON.stringify(payload), bob),
        params(id),
      );
      assert.equal(result.status, 400, JSON.stringify(payload.pupil));
    }
    assert.equal(
      (
        await receivedShare.POST(
          request('received/' + id + '/share', 'POST', '{}', bob),
          params(id),
        )
      ).status,
      400,
      'an unfulfilled daruma is not a completed snapshot',
    );
    assert.deepEqual(
      [...objects.keys()].sort((a, b) => a.localeCompare(b)),
      originalKeys,
    );
    const kept = await (
      await receivedGift.GET(
        request('received/' + id, 'GET', undefined, bob),
        params(id),
      )
    ).json();
    assert.equal(kept.daruma, undefined);
    const nonDarumaSource = await sharedFixture('kanji');
    sources.push(nonDarumaSource);
    const nonDarumaId = await receivedFixture(nonDarumaSource);
    copies.push(nonDarumaId);
    assert.equal(
      (
        await receivedGift.GET(
          request(
            'received/' + nonDarumaId + '?media=original',
            'GET',
            undefined,
            bob,
          ),
          params(nonDarumaId),
        )
      ).status,
      404,
      'original artwork access is limited to daruma',
    );
    assert.equal(
      (
        await receivedGift.PATCH(
          request(
            'received/' + nonDarumaId,
            'PATCH',
            JSON.stringify({ image, pupil }),
            bob,
          ),
          params(nonDarumaId),
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await receivedShare.POST(
          request('received/' + nonDarumaId + '/share', 'POST', '{}', bob),
          params(nonDarumaId),
        )
      ).status,
      400,
    );
  } finally {
    for (const id of copies)
      await receivedGift.DELETE(
        request('received/' + id, 'DELETE', undefined, bob),
        params(id),
      );
    for (const source of sources)
      await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
  }
});

void test('public sharing validates daruma progress and does not attach it to other cultural gifts', async () => {
  for (const progress of [
    {
      status: 'fulfilled',
      pupil: { ...pupil, x: -1 },
      fulfilledAt: Date.now(),
    },
    { status: 'fulfilled', pupil, fulfilledAt: 'now' },
    { status: 'fulfilled', pupil, fulfilledAt: Date.now(), unexpected: true },
    { status: 'pending', pupil, fulfilledAt: Date.now() },
  ])
    assert.equal((await createSharedFixture('daruma', progress)).status, 400);
  const progress = { status: 'fulfilled', pupil, fulfilledAt: Date.now() };
  assert.equal((await createSharedFixture('kanji', progress)).status, 400);
  const response = await createSharedFixture('daruma', progress);
  assert.equal(response.status, 201, await response.clone().text());
  const { id } = await response.json();
  try {
    const shared = await (
      await gift.GET(request('gifts/' + id, 'GET', undefined, null), params(id))
    ).json();
    assert.deepEqual(shared.daruma, progress);
  } finally {
    await gift.DELETE(request('gifts/' + id, 'DELETE'), params(id));
  }
});

const darumaFeatureFixture = {
  eyebrows: 'straight, moderately thick, slightly raised outer ends',
  eyes: 'slightly narrow and gently open, not round human eyes',
  forelock: 'short dark-brown straight side-swept forelock',
  nose: 'broad low tip, represented by two small painted strokes',
  mouth: 'wide closed asymmetric smile, higher on the right',
  skin: 'medium-brown even matte tone; no visible freckles',
  glasses: 'no glasses visible; omit frames entirely',
};
void test('new Daruma gift links and completed legacy re-shares exclude private face observations and generation instructions', async () => {
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const receivedShare = require(path.join(out, 'received-share.js'));
  const originalFetch = global.fetch;
  let source;
  let copy;
  let shared;
  const assertPublicDesign = (value) => {
    assert.equal(Object.hasOwn(value.design, 'darumaPortrait'), false);
    assert.equal(Object.hasOwn(value.design, 'artPrompt'), false);
    assert.equal(value.giftType, 'daruma');
    assert.deepEqual(
      value.design.culture,
      darumaContractDesign('daruma').culture,
    );
    assert.ok(!JSON.stringify(value).includes(darumaFeatureFixture.skin));
  };
  try {
    global.fetch = async () => {
      throw new Error(
        'sharing and eye filling must not contact an AI provider',
      );
    };
    const form = new FormData();
    form.set(
      'gift',
      JSON.stringify({
        input: {
          ...input,
          giftType: 'daruma',
          wish: 'Finish my school project in 2027',
          likes: '',
        },
        design: {
          ...darumaContractDesign('daruma'),
          kanji: '',
          reading: '',
          darumaPortrait: darumaFeatureFixture,
        },
      }),
    );
    form.set('image', new Blob([png], { type: 'image/png' }), 'daruma.png');
    const created = await gifts.POST(request('gifts', 'POST', form));
    assert.equal(created.status, 201, await created.clone().text());
    source = (await created.json()).id;
    const fresh = await gift.GET(
      request('gifts/' + source, 'GET', undefined, null),
      params(source),
    );
    assert.equal(fresh.status, 200);
    assertPublicDesign(await fresh.json());
    assertPublicDesign(
      JSON.parse(
        sql.prepare('SELECT metadata FROM shared_gifts WHERE id=?').get(source)
          .metadata,
      ),
    );
    copy = await receivedFixture(source);

    // Simulate a previously saved private copy that predates public-data redaction.
    const stored = sql
      .prepare('SELECT metadata FROM received_gifts WHERE id=?')
      .get(copy);
    const legacyMetadata = JSON.parse(stored.metadata);
    legacyMetadata.design.darumaPortrait = darumaFeatureFixture;
    legacyMetadata.design.artPrompt =
      'Private legacy generation instructions, not a gift caption.';
    sql
      .prepare('UPDATE received_gifts SET metadata=? WHERE id=?')
      .run(JSON.stringify(legacyMetadata), copy);
    const completion = await receivedGift.PATCH(
      request(
        'received/' + copy,
        'PATCH',
        JSON.stringify({
          image: completionImage().dataUrl,
          pupil: { x: 0.35, y: 0.38, r: 0.02 },
        }),
        bob,
      ),
      params(copy),
    );
    assert.equal(completion.status, 200, await completion.clone().text());
    const published = await receivedShare.POST(
      request('received/' + copy + '/share', 'POST', '{}', bob),
      params(copy),
    );
    assert.equal(published.status, 201, await published.clone().text());
    shared = (await published.json()).id;
    const publicSnapshot = await gift.GET(
      request('gifts/' + shared, 'GET', undefined, null),
      params(shared),
    );
    assert.equal(publicSnapshot.status, 200);
    const snapshot = await publicSnapshot.json();
    assertPublicDesign(snapshot);
    assert.equal(snapshot.daruma.status, 'fulfilled');
    assertPublicDesign(
      JSON.parse(
        sql.prepare('SELECT metadata FROM shared_gifts WHERE id=?').get(shared)
          .metadata,
      ),
    );
    const privateMetadata = JSON.parse(
      sql.prepare('SELECT metadata FROM received_gifts WHERE id=?').get(copy)
        .metadata,
    );
    assert.deepEqual(
      privateMetadata.design.darumaPortrait,
      darumaFeatureFixture,
      'public projection does not rewrite the private saved copy',
    );
    assert.equal(
      privateMetadata.design.artPrompt,
      legacyMetadata.design.artPrompt,
    );
  } finally {
    global.fetch = originalFetch;
    if (shared)
      await gift.DELETE(
        request('gifts/' + shared, 'DELETE', undefined, bob),
        params(shared),
      );
    if (copy)
      await receivedGift.DELETE(
        request('received/' + copy, 'DELETE', undefined, bob),
        params(copy),
      );
    if (source)
      await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source));
  }
});

void test('created-list source deletion is owner-only and preserves two historical recipients media, profiles and contact bindings', async () => {
  const received = require(path.join(out, 'received.js'));
  const receivedGift = require(path.join(out, 'received-gift.js'));
  const thirdRecipient = 'd'.repeat(64);
  const form = new FormData();
  form.set('gift', JSON.stringify({ input, design }));
  form.set('image', new Blob([png], { type: 'image/png' }), 'art.png');
  const made = await gifts.POST(request('gifts', 'POST', form));
  assert.equal(made.status, 201);
  const source = (await made.json()).id;
  const copies = [];
  for (const who of [bob, thirdRecipient]) {
    if (who === thirdRecipient) {
      copies.push({ who, id: await seedHistoricalReceipt(source, who) });
      continue;
    }
    const response = await received.POST(
      request('received', 'POST', JSON.stringify({ giftId: source }), who),
    );
    assert.equal(response.status, 201);
    copies.push({ who, id: (await response.json()).id });
  }
  const profilesBefore = sql
    .prepare('SELECT * FROM profiles ORDER BY owner')
    .all();
  const connectionsBefore = sql
    .prepare('SELECT * FROM profile_connections ORDER BY id')
    .all();
  assert.equal(
    (
      await gift.DELETE(
        request('gifts/' + source, 'DELETE', undefined, bob),
        params(source),
      )
    ).status,
    404,
  );
  assert.equal(
    (await gift.GET(request('gifts/' + source), params(source))).status,
    200,
  );
  assert.equal(
    (await gift.DELETE(request('gifts/' + source, 'DELETE'), params(source)))
      .status,
    200,
  );
  assert.equal(
    (await gift.GET(request('gifts/' + source), params(source))).status,
    404,
  );
  assert.deepEqual(
    sql.prepare('SELECT * FROM profiles ORDER BY owner').all(),
    profilesBefore,
  );
  assert.deepEqual(
    sql.prepare('SELECT * FROM profile_connections ORDER BY id').all(),
    connectionsBefore,
  );
  for (const copy of copies) {
    const media = await receivedGift.GET(
      request(
        'received/' + copy.id + '?media=image',
        'GET',
        undefined,
        copy.who,
      ),
      params(copy.id),
    );
    assert.equal(media.status, 200);
    assert.deepEqual(Buffer.from(await media.arrayBuffer()), png);
    const list = await (
      await received.GET(request('received', 'GET', undefined, copy.who))
    ).json();
    assert.ok(list.gifts.some((item) => item.id === copy.id));
    assert.equal(
      (
        await receivedGift.DELETE(
          request('received/' + copy.id, 'DELETE', undefined, copy.who),
          params(copy.id),
        )
      ).status,
      200,
    );
  }
});

void test('four-question feedback accepts partial scores and exact gift kinds while preserving anonymous idempotent records', async () => {
  const route = require(path.join(out, 'feedback.js'));
  const submit = (payload) =>
    route.POST(request('feedback', 'POST', JSON.stringify(payload), null));
  const item = {
    id: crypto.randomUUID(),
    category: 'experience',
    rating: null,
    ratings: { icebreaker: 5, commonGround: 3 },
    message: '',
    locale: 'en',
    giftType: 'daruma',
    source: 'received',
    recipientName: 'private-feedback-person',
    photo: 'private-feedback-photo',
    token: 'private-feedback-token',
  };
  assert.equal((await submit(item)).status, 201);
  const stored = sql.prepare('SELECT * FROM feedback WHERE id=?').get(item.id);
  assert.equal(stored.gift_type, 'daruma');
  assert.equal(stored.rating, null);
  assert.deepEqual(JSON.parse(stored.ratings), {
    makeFriends: null,
    icebreaker: 5,
    commonGround: 3,
    culturalExchange: null,
  });
  assert.ok(!JSON.stringify(stored).includes('private-feedback-'));
  assert.equal(
    (
      await submit({
        ...item,
        ratings: {
          commonGround: 3,
          culturalExchange: null,
          icebreaker: 5,
          makeFriends: null,
        },
      })
    ).status,
    201,
  );
  assert.equal(
    (await submit({ ...item, ratings: { icebreaker: 4, commonGround: 3 } }))
      .status,
    409,
  );
  for (const ratings of [
    { unknown: 4 },
    { makeFriends: 0 },
    { icebreaker: 6 },
    { commonGround: '3' },
    { culturalExchange: 2.5 },
    [],
    '5',
  ])
    assert.equal(
      (await submit({ ...item, id: crypto.randomUUID(), ratings })).status,
      400,
    );
  assert.equal(
    (await submit({ ...item, id: crypto.randomUUID(), ratings: {} })).status,
    400,
  );
  assert.equal(
    (await submit({ ...item, id: crypto.randomUUID(), category: 'bug' }))
      .status,
    400,
  );
  assert.equal(
    (
      await submit({
        ...item,
        id: crypto.randomUUID(),
        ratings: {},
        message: 'A useful comment alone.',
      })
    ).status,
    201,
  );
  const { giftTypesByCountry } = require(path.join(out, 'lib/gift-types.js'));
  const { validateFeedback } = require(path.join(out, 'lib/feedback.js'));
  for (const giftType of Object.values(giftTypesByCountry).flat())
    assert.equal(validateFeedback({ ...item, giftType }).giftType, giftType);
});

function voiceRequest(
  bytes,
  language = 'ar-SA',
  duration = 2000,
  who = '9'.repeat(64),
  mime = 'audio/wav',
  origin = 'https://musubi.test',
) {
  const form = new FormData();
  form.set(
    'file',
    new Blob([bytes], { type: mime }),
    'private-spoken-name.wav',
  );
  form.set('language', language);
  form.set('durationMs', String(duration));
  const req = request('transcribe', 'POST', form, who, origin);
  req.headers.set('cf-connecting-ip', '192.0.2.9');
  return req;
}
function resetVoiceLimits() {
  sql.prepare("DELETE FROM upload_limits WHERE id LIKE 'transcribe:%'").run();
}
void test('authenticated short-name transcription forwards correct multipart audio and language without saving recordings or text', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch;
  registeredProfile('9'.repeat(64));
  resetVoiceLimits();
  const stored = objects.size,
    rows = sql.prepare('SELECT count(*) AS n FROM received_gifts').get().n;
  let calls = 0;
  try {
    global.fetch = async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
      const form = options.body;
      assert.ok(form instanceof FormData);
      assert.equal(form.get('file').name, 'name.wav');
      assert.equal(form.get('file').type, 'audio/wav');
      assert.equal(form.get('model'), 'gpt-4o-mini-transcribe');
      assert.equal(form.get('language'), 'ar');
      assert.equal(form.get('response_format'), 'json');
      assert.deepEqual(
        Buffer.from(await form.get('file').arrayBuffer()),
        wav(),
      );
      return Response.json({ text: '  ليلى  ' });
    };
    const response = await route.POST(voiceRequest(wav()));
    assert.equal(response.status, 200, await response.clone().text());
    assert.deepEqual(await response.json(), { text: 'ليلى' });
    assert.equal(calls, 1);
    assert.equal(objects.size, stored);
    assert.equal(
      sql.prepare('SELECT count(*) AS n FROM received_gifts').get().n,
      rows,
    );
    assert.ok(
      !JSON.stringify(
        sql
          .prepare("SELECT * FROM upload_limits WHERE id LIKE 'transcribe:%'")
          .all(),
      ).includes('ليلى'),
    );
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
void test('first-profile name transcription accepts an authenticated owner without a profile or with an incomplete profile, without creating or changing that profile', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch,
    who = '8'.repeat(64),
    hash = require('node:crypto')
      .createHash('sha256')
      .update(who)
      .digest('hex');
  let calls = 0;
  const stored = objects.size;
  try {
    global.fetch = async () => {
      calls++;
      return Response.json({ text: '  Alex  ' });
    };
    for (const profile of [
      null,
      { name: '', socials: [] },
      { name: 'Alex', socials: [] },
    ]) {
      resetVoiceLimits();
      sql.prepare('DELETE FROM profiles WHERE owner=?').run(hash);
      if (profile)
        sql
          .prepare('INSERT INTO profiles(owner,metadata,updated) VALUES(?,?,?)')
          .run(hash, JSON.stringify(profile), 12345);
      const before = sql
        .prepare('SELECT * FROM profiles WHERE owner=?')
        .get(hash);
      const response = await route.POST(
        voiceRequest(wav(), 'en-US', 2000, who),
      );
      assert.equal(response.status, 200, await response.clone().text());
      assert.deepEqual(await response.json(), { text: 'Alex' });
      assert.deepEqual(
        sql.prepare('SELECT * FROM profiles WHERE owner=?').get(hash),
        before,
      );
    }
    assert.equal(calls, 3);
    assert.equal(objects.size, stored);
  } finally {
    global.fetch = oldFetch;
    sql.prepare('DELETE FROM profiles WHERE owner=?').run(hash);
    resetVoiceLimits();
  }
});
void test('transcription rejects missing or malformed auth, cross-origin, bad language, disguised or overlong audio before provider access', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch;
  let calls = 0;
  registeredProfile('9'.repeat(64));
  resetVoiceLimits();
  try {
    global.fetch = async () => {
      calls++;
      throw new Error('No provider access allowed');
    };
    for (const [req, status] of [
      [voiceRequest(wav(), 'ar-SA', 2000, null), 401],
      [voiceRequest(wav(), 'ar-SA', 2000, 'not-a-collection-token'), 401],
      [voiceRequest(wav(), 'ar-SA', 2000, 'x'.repeat(64)), 401],
      [
        voiceRequest(
          wav(),
          'ar-SA',
          2000,
          '9'.repeat(64),
          'audio/wav',
          'https://other.test',
        ),
        403,
      ],
      [voiceRequest(wav(), 'xx-XX'), 400],
      [voiceRequest(wav(), 'ar-SA', 149), 400],
      [voiceRequest(wav(), 'ar-SA', 'not-a-duration'), 400],
      [voiceRequest(wav(), 'ar-SA', 16000), 400],
      [voiceRequest(wav(16), 'ar-SA', 2000), 400],
      [voiceRequest(wav(), 'ar-SA', 2000, '9'.repeat(64), 'audio/webm'), 400],
      [voiceRequest(Buffer.from('not audio')), 400],
      [voiceRequest(new Uint8Array()), 400],
      [voiceRequest(new Uint8Array(2 * 1024 * 1024 + 1)), 413],
    ])
      assert.equal((await route.POST(req)).status, status);
    assert.equal(calls, 0);
    assert.equal(
      sql
        .prepare(
          "SELECT count(*) AS n FROM upload_limits WHERE id LIKE 'transcribe:%'",
        )
        .get().n,
      0,
    );
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
void test('transcription rejects malformed multipart, duplicate or extra fields and non-file input before cost or rate accounting', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch;
  resetVoiceLimits();
  let calls = 0;
  try {
    global.fetch = async () => {
      calls++;
      throw new Error('No provider access allowed');
    };
    const forms = [];
    for (const variant of ['extra', 'duplicate', 'text-file', 'missing-file']) {
      const form = new FormData();
      if (variant !== 'missing-file')
        form.set(
          'file',
          variant === 'text-file'
            ? 'not a recording'
            : new Blob([wav()], { type: 'audio/wav' }),
        );
      form.set('language', 'en-US');
      form.set('durationMs', '2000');
      if (variant === 'extra')
        form.set('prompt', 'client-controlled instructions');
      if (variant === 'duplicate') form.append('language', 'ja-JP');
      forms.push(request('transcribe', 'POST', form, '8'.repeat(64)));
    }
    forms.push(
      new Request('https://musubi.test/api/transcribe', {
        method: 'POST',
        headers: {
          Origin: 'https://musubi.test',
          Authorization: 'Bearer ' + '8'.repeat(64),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ file: 'not multipart' }),
      }),
    );
    for (const req of forms) assert.equal((await route.POST(req)).status, 400);
    assert.equal(calls, 0);
    assert.equal(
      sql
        .prepare(
          "SELECT count(*) AS n FROM upload_limits WHERE id LIKE 'transcribe:%'",
        )
        .get().n,
      0,
    );
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
void test('transcription enforces atomic attempt limits before making a fourth paid request', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch;
  let calls = 0;
  registeredProfile('9'.repeat(64));
  resetVoiceLimits();
  try {
    global.fetch = async () => {
      calls++;
      return Response.json({ text: 'Name' });
    };
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => route.POST(voiceRequest(wav()))),
    );
    assert.deepEqual(
      responses.map((r) => r.status).sort((a, b) => a - b),
      [200, 200, 200, 429],
    );
    assert.equal(calls, 3);
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
void test('first-profile transcription still enforces owner, IP and site limits before provider access', async (t) => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    { digest } = require(path.join(out, 'lib/cloud-store.js')),
    oldFetch = global.fetch,
    who = '8'.repeat(64),
    now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  const day = Math.floor(now / 86_400_000),
    minute = Math.floor(now / 60_000),
    hash = await digest(who),
    ip = await digest('192.0.2.9:' + day);
  sql.prepare('DELETE FROM profiles WHERE owner=?').run(hash);
  let calls = 0;
  try {
    global.fetch = async () => {
      calls++;
      throw new Error('No provider access allowed');
    };
    for (const [scope, maximum] of [
      ['owner-minute:' + hash + ':' + minute, 3],
      ['ip-minute:' + ip + ':' + minute, 6],
      ['owner-day:' + hash + ':' + day, 20],
      ['ip-day:' + ip, 50],
      ['site-day:' + day, 200],
    ]) {
      resetVoiceLimits();
      const key = 'transcribe:' + scope;
      sql
        .prepare('INSERT INTO upload_limits(id,count,expires) VALUES(?,?,?)')
        .run(key, maximum, now + 86_400_000);
      const response = await route.POST(
        voiceRequest(wav(), 'en-US', 2000, who),
      );
      assert.equal(response.status, 429, scope);
      assert.equal((await response.json()).code, 'limit');
      assert.equal(
        sql.prepare('SELECT count FROM upload_limits WHERE id=?').get(key)
          .count,
        maximum,
      );
      assert.equal(
        sql
          .prepare('SELECT count(*) AS n FROM profiles WHERE owner=?')
          .get(hash).n,
        0,
      );
    }
    assert.equal(calls, 0);
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
void test('transcription returns bounded name-only results and safe errors for silence, length and service limits', async () => {
  const route = require(path.join(out, 'transcribe.js')),
    { wav } = require('./pronunciation-fixtures.cjs'),
    oldFetch = global.fetch;
  registeredProfile('9'.repeat(64));
  try {
    for (const [upstream, status, code] of [
      [Response.json({ text: '' }), 422, 'no-speech'],
      [Response.json({ text: 'x'.repeat(81) }), 422, 'too-long'],
      [new Response('private upstream detail', { status: 429 }), 429, 'limit'],
      [
        new Response('private upstream detail', { status: 500 }),
        502,
        'connection',
      ],
    ]) {
      resetVoiceLimits();
      global.fetch = async () => upstream;
      const result = await route.POST(voiceRequest(wav()));
      assert.equal(result.status, status);
      const body = await result.json();
      assert.equal(body.code, code);
      assert.ok(!JSON.stringify(body).includes('private upstream detail'));
    }
    resetVoiceLimits();
    const cancelled = new AbortController();
    cancelled.abort();
    let calls = 0;
    global.fetch = async () => {
      calls++;
      return Response.json({ text: 'late' });
    };
    const aborted = new Request(voiceRequest(wav()), {
      signal: cancelled.signal,
    });
    assert.equal((await route.POST(aborted)).status, 499);
    assert.equal(calls, 0);
  } finally {
    global.fetch = oldFetch;
    resetVoiceLimits();
  }
});
