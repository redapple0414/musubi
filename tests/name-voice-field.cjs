/* oxlint-disable typescript/no-require-imports -- Render the real voice name and pronunciation fields without microphone or network access. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const unit = new Module(file);
  cache.set(file, unit);
  unit.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (name === '@/lib/keepsakes')
      return {
        collectionKey: () => 'mock-owner',
        collectionFetch() {
          throw new Error('No network is allowed');
        },
      };
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/')
        ? path.resolve(name.slice(2))
        : path.resolve(path.dirname(file), name);
      return load(
        base.endsWith('.json')
          ? base
          : fs.existsSync(base + '.tsx')
            ? base + '.tsx'
            : base + '.ts',
      );
    }
    return require(name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return unit.exports;
}
const NameVoiceField = load('components/name-voice-field.tsx').default;
const PronunciationField = load('components/pronunciation-field.tsx').default;
const expected = {
  ja: '名前を音声入力',
  en: 'Enter the name by voice',
  es: 'Introducir el nombre por voz',
  pt: 'Inserir o nome por voz',
  hi: 'नाम बोलकर दर्ज करें',
};
void test('all five locales can dictate the actual name into a required editable sixty-character field, separate from pronunciation', () => {
  for (const [locale, label] of Object.entries(expected)) {
    const html = renderToStaticMarkup(
      React.createElement(NameVoiceField, {
        value: 'ليلى',
        locale,
        label: 'Person name',
        required: true,
        autoComplete: 'name',
        onChange() {},
      }),
    );
    assert.match(html, /name-voice-field/);
    assert.match(html, /Person name/);
    assert.match(html, /maxLength="60"/);
    assert.match(html, /required=""/);
    assert.match(html, /autoComplete="name"/);
    assert.match(html, /value="ليلى"/);
    assert.ok(html.includes('aria-label="' + label + '"'));
    assert.equal((html.match(/<option /g) || []).length, 19);
    assert.doesNotMatch(html, /<small>/);
    assert.match(html, /aria-pressed="false"/);
  }
});
void test('optional surname fields preserve their original label, maximum and hint while disabled fields disable all three controls', () => {
  const html = renderToStaticMarkup(
    React.createElement(NameVoiceField, {
      value: 'Surname',
      locale: 'en',
      label: 'Family name',
      optional: true,
      optionalLabel: 'Optional roots',
      maxLength: 80,
      placeholder: 'e.g. MacLeod',
      disabled: true,
      onChange() {},
    }),
  );
  assert.match(html, /Family name<small>Optional roots<\/small>/);
  assert.match(html, /maxLength="80"/);
  assert.match(html, /placeholder="e.g. MacLeod"/);
  assert.equal((html.match(/disabled=""/g) || []).length, 3);
  assert.doesNotMatch(html, /required=""/);
});
void test('the existing pronunciation field retains its distinct label, optional status, eighty-character limit and explicit spoken language', () => {
  const html = renderToStaticMarkup(
    React.createElement(PronunciationField, {
      value: 'アレックス',
      locale: 'ja',
      spokenLanguage: 'ar-SA',
      onChange() {},
      onSpokenLanguageChange() {},
    }),
  );
  assert.match(html, /名前の読み方/);
  assert.match(html, /maxLength="80"/);
  assert.match(html, /<small>/);
  assert.match(html, /aria-label="名前の読み方を音声入力"/);
  assert.match(html, /value="ar-SA"[^>]*selected=""/);
  assert.doesNotMatch(html, /name-voice-field/);
});
