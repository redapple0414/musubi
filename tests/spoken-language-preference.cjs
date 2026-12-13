/* oxlint-disable typescript/no-require-imports -- Isolated language preference storage, without microphone or network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const unit = new Module('spoken-language');
unit._compile(
  ts.transpileModule(fs.readFileSync('lib/spoken-language.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'spoken-language.js',
);
const {
  speechLanguages,
  readSpokenLanguagePreference,
  rememberSpokenLanguage,
} = unit.exports;

void test('every supported spoken language survives a fresh input, without storing a name or recording', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.equal(readSpokenLanguagePreference(storage), undefined);
  for (const [language] of speechLanguages) {
    rememberSpokenLanguage(language, storage);
    assert.equal(readSpokenLanguagePreference(storage), language);
    assert.deepEqual([...values], [['musubi-spoken-language', language]]);
  }
  rememberSpokenLanguage('private spoken name', storage);
  assert.equal(values.size, 1);
  assert.equal(readSpokenLanguagePreference(storage), 'id-ID');
});

void test('unsupported, damaged or unavailable preferences leave voice and typed input usable', () => {
  for (const value of [null, '', 'xx-XX', '{"name":"Alex"}', 'en']) {
    assert.equal(
      readSpokenLanguagePreference({ getItem: () => value }),
      undefined,
    );
  }
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('full');
    },
  };
  assert.equal(readSpokenLanguagePreference(blocked), undefined);
  assert.doesNotThrow(() => rememberSpokenLanguage('ar-SA', blocked));
  assert.equal(
    readSpokenLanguagePreference(),
    undefined,
    'SSR has no browser preference.',
  );
  assert.doesNotThrow(() => rememberSpokenLanguage('ar-SA'));
});
