/* oxlint-disable typescript/no-require-imports -- Pure provider-request guidance contracts, with no generated audio or network. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  Module = require('node:module');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  unit.require = (name) =>
    name.startsWith('.')
      ? load(
          path.join(path.dirname(file), name) +
            (name.endsWith('.json') ? '' : '.ts'),
        )
      : require(name);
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
  cache.set(file, unit.exports);
  return unit.exports;
}
const { carnivalComposition, calypsoVocalDirection, calypsoStyleExclusions } =
  load('lib/carnival-song.ts');
const details = {
    country: 'trinidad',
    giftType: 'calypso',
    name: 'Alex',
    giver: 'Maya',
    pronunciation: 'Alex',
    language: 'en',
  },
  design = {
    lyrics:
      'Our story starts today\nBy the sea we meet\nAlex, Ocean Voyager\nMove to this joyful beat\nMaya sends a melody\nTake friendship down the street',
  };
void test('Trinidad-specific vocal and ensemble directions preserve pan without substituting Jamaican reggae styling', () => {
  const payload = carnivalComposition(details, design),
    positive = payload.composition_plan.positive_global_styles.join(' '),
    negative = payload.composition_plan.negative_global_styles.join(' ');
  assert.match(positive, /Trinidad and Tobago English calypso/);
  assert.match(positive, /natural Trinidadian English inflection/);
  for (const instrument of [
    'guitar',
    'bass',
    'drums',
    'hand percussion',
    'steelpan',
  ])
    assert.ok(positive.includes(instrument), instrument);
  for (const excluded of [
    'Jamaican accent',
    'Jamaican patois',
    'Reggae',
    'dancehall',
    'voice cloning',
    'Existing song melody',
  ])
    assert.ok(negative.includes(excluded), excluded);
  assert.doesNotMatch(
    JSON.stringify(payload),
    /David Rudder|Trini.?2.?de.?Bone/i,
  );
});
void test('all three vocal sections remain original and Trinidad-specific within the same 27-second provider request', () => {
  const sections = carnivalComposition(details, design).composition_plan
    .sections;
  assert.deepEqual(
    sections.map((section) => section.duration_ms),
    [7000, 14000, 6000],
  );
  assert.equal(
    sections.reduce((n, section) => n + section.duration_ms, 0),
    27000,
  );
  for (const section of sections)
    assert.match(
      section.positive_local_styles.join(' '),
      /Trinidad and Tobago/,
    );
  assert.deepEqual(sections[1].lines, [
    ...design.lyrics.split('\n').slice(2, 4),
    ...design.lyrics.split('\n').slice(2, 4),
  ]);
  assert.match(
    sections[0].positive_local_styles.join(' '),
    /app adds an exact three-second/,
  );
});
void test('other gift languages receive natural diction guidance rather than an imposed English or invented accent', () => {
  for (const language of ['ja', 'es', 'pt', 'hi']) {
    const direction = calypsoVocalDirection(language);
    assert.match(
      direction,
      /pronounce the selected gift language naturally and clearly/,
    );
    assert.match(direction, /without inventing a Caribbean accent/);
    assert.doesNotMatch(direction, /natural Trinidadian English inflection/);
  }
  assert.ok(calypsoStyleExclusions.every((value) => value.length > 0));
});
void test('Calypso cover direction includes instruments beyond pan and excludes copied artist/album styling', () => {
  const direction = load('lib/gift-generation-directions.json').calypso;
  for (const instrument of [
    'steelpan',
    'guitar',
    'bass',
    'hand percussion',
    'drums',
  ])
    assert.ok(direction.artDirection.includes(instrument), instrument);
  assert.match(direction.artDirection, /Trinidad and Tobago/);
  assert.match(direction.artDirection, /No copied performer likeness/);
  assert.match(
    direction.direction,
    /never permission to clone a named calypsonian/,
  );
  assert.doesNotMatch(
    JSON.stringify(direction),
    /David Rudder|Trini.?2.?de.?Bone/i,
  );
});
