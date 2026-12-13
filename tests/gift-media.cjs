/* oxlint-disable typescript/no-require-imports -- Pure media completion and local saver contract coverage. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  Module = require('node:module');
const cache = new Map();
function compile(file) {
  if (cache.has(file)) return cache.get(file);
  const unit = new Module(file);
  unit.require = (name) =>
    name.startsWith('.')
      ? compile(path.join(path.dirname(file), name) + '.ts')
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
  cache.set(file, unit.exports);
  return unit.exports;
}
const { hasGiftMedia } = compile('lib/gift-media.ts'),
  { giftTypesByCountry } = compile('lib/gift-types.ts');
void test('every variant requires its complete media before auto-save or sharing', () => {
  for (const [country, types] of Object.entries(giftTypesByCountry))
    for (const giftType of types) {
      const data = {
        country,
        giftType,
        design: {},
        image: false,
        audio: false,
      };
      assert.equal(hasGiftMedia(data), false, giftType);
      assert.equal(
        hasGiftMedia({ ...data, image: true }),
        !['calypso', 'robber'].includes(giftType),
        giftType + ' image',
      );
      assert.equal(
        hasGiftMedia({ ...data, audio: true }),
        giftType === 'calypso',
        giftType + ' audio',
      );
      assert.equal(
        hasGiftMedia({ ...data, image: true, audio: true }),
        true,
        giftType + ' complete',
      );
    }
});
void test('legacy local instrumental scores remain valid without a Blob and old sung gifts still need audio', () => {
  assert.equal(
    hasGiftMedia({
      country: 'trinidad',
      design: { music: {} },
      image: false,
      audio: false,
    }),
    true,
  );
  assert.equal(
    hasGiftMedia({
      country: 'trinidad',
      design: { song: {} },
      image: true,
      audio: false,
    }),
    false,
  );
  assert.equal(
    hasGiftMedia({
      country: 'trinidad',
      design: { song: {}, music: {} },
      image: false,
      audio: false,
    }),
    false,
  );
  assert.equal(
    hasGiftMedia({
      country: 'trinidad',
      giftType: 'steelpan',
      design: { music: {} },
      image: false,
      audio: false,
    }),
    false,
  );
  assert.equal(
    hasGiftMedia({
      country: 'india',
      giftType: 'moko',
      design: {},
      image: true,
      audio: true,
    }),
    false,
  );
});
void test('incomplete robber media never reserves a saved identity or calls storage; completed retry saves exactly once', async () => {
  const { createCreatedGiftSaver } = compile('lib/created-gift-auto-save.ts');
  const written = [];
  let ids = 0;
  const saver = createCreatedGiftSaver(
    async (item) => {
      written.push(item);
    },
    () => {
      ids++;
      return 'one-id';
    },
    () => 123,
  );
  const draft = {
    input: { country: 'trinidad', giftType: 'robber' },
    design: { performance: { version: 1, text: 'A story' } },
    image: new Blob(['art']),
  };
  await assert.rejects(saver.save(draft), /incompleteGift/);
  assert.equal(ids, 0);
  assert.equal(written.length, 0);
  assert.equal(saver.current(), undefined);
  const saved = await saver.save({ ...draft, audio: new Blob(['voice']) });
  assert.equal(saved.id, 'one-id');
  assert.equal(written.length, 1);
  assert.equal(await saver.ensureSaved(), saved);
  assert.equal(written.length, 1);
});
void test('pure name-melody generators are bounded and the WAV is finite audible ten-second PCM', async () => {
  const { makePipeRecipe, validPipeRecipe, renderPipeWav } = compile(
    'lib/scotland-pipe.ts',
  );
  for (const name of ['Alex', '明莉', 'आर्या', '!!!', 'a'.repeat(200)]) {
    const recipe = makePipeRecipe(name);
    assert.equal(validPipeRecipe(recipe), true, name);
    assert.ok(recipe.letters.length <= 60);
    const data = Buffer.from(await renderPipeWav(recipe).arrayBuffer());
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.readUInt32LE(40), 22050 * 10 * 2);
    let sound = false;
    for (let i = 44; i < data.length; i += 2) {
      if (data.readInt16LE(i) !== 0) {
        sound = true;
        break;
      }
    }
    assert.equal(sound, true);
  }
  const { panTimeline } = compile('lib/trinidad-motif.ts');
  for (const name of ['明莉', 'Alex', '!!!']) {
    const events = panTimeline(name, 'Maya');
    assert.ok(events.length > 0 && events.length <= 18);
    assert.ok(
      events.every(
        (event) => Number.isFinite(event.at) && event.at >= 0 && event.at < 10,
      ),
    );
  }
  const { speechChunks, speechHighlight } = compile('lib/trinidad-speech.ts');
  const chunks = speechChunks('One short line. A longer second sentence.');
  assert.equal(chunks.length, 2);
  assert.equal(speechHighlight(chunks, 0, 10), 0);
  assert.equal(speechHighlight(chunks, 9.9, 10), 1);
  assert.equal(speechHighlight(chunks, 0, 0), -1);
});
