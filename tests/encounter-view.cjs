/* oxlint-disable typescript/no-require-imports -- UI edit-boundary tests with no browser or external requests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const target = new Module('encounter-view-tests');
target.require = (name) => {
  if (name === './keepsakes') return { idPattern: /^[a-f0-9]{32}$/ };
  throw new Error('Unexpected runtime import: ' + name);
};
target._compile(
  ts.transpileModule(fs.readFileSync('lib/encounter-view.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'encounter-view.js',
);
const { encounterRecordForm, encounterCountryLabel } = target.exports;

void test('editing an encounter sends only the shared meeting place and private notes, never the peer identity or photo', () => {
  const form = encounterRecordForm({
    id: 'a'.repeat(32),
    place: 'School exchange',
    notes: 'My private note',
    name: 'Peer name',
    country: 'JP',
    bio: 'Their introduction',
    wish: 'Their wish',
    avatar: 'data:image/jpeg;base64,not-an-upload',
    photo: true,
    linked: true,
    likes: 'Legacy private details',
  });
  assert.deepEqual(
    [...form.entries()],
    [
      ['id', 'a'.repeat(32)],
      ['place', 'School exchange'],
      ['notes', 'My private note'],
    ],
  );
});

void test('clearing a note or meeting place remains an explicit edit without deleting the peer photo', () => {
  const form = encounterRecordForm({
    id: 'b'.repeat(32),
    place: '',
    notes: '',
  });
  assert.equal(form.get('place'), '');
  assert.equal(form.get('notes'), '');
  assert.equal(form.has('removePhoto'), false);
});

void test('invalid record identifiers are rejected before a request can be prepared', () => {
  for (const id of ['', '../profile', 'a'.repeat(31), 'A'.repeat(32)])
    assert.throws(
      () => encounterRecordForm({ id, place: '', notes: '' }),
      /invalidEncounter/,
    );
});

void test('notes-only edits do not resend a stale shared meeting place and place-only edits do not replace private notes', () => {
  const record = { id: 'c'.repeat(32), place: 'Old place', notes: 'Old note' };
  const notes = encounterRecordForm(record, {
    placeChanged: false,
    notesChanged: true,
  });
  assert.equal(notes.has('place'), false);
  assert.equal(notes.get('notes'), 'Old note');
  const place = encounterRecordForm(record, {
    placeChanged: true,
    notesChanged: false,
  });
  assert.equal(place.get('place'), 'Old place');
  assert.equal(place.has('notes'), false);
});

void test('canonical countries display in the chosen UI language while older stored country names remain readable', () => {
  assert.equal(encounterCountryLabel('JP', 'ja'), '日本');
  assert.equal(encounterCountryLabel('MX', 'en'), 'Mexico');
  assert.equal(encounterCountryLabel('GB-SCT', 'ja'), 'スコットランド');
  assert.equal(encounterCountryLabel('Portugal', 'ja'), 'Portugal');
  assert.equal(encounterCountryLabel('', 'en'), '');
});
