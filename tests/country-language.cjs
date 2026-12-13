/* oxlint-disable typescript/no-require-imports -- Pure country-language contract tests compile the TypeScript module. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const value = new Module(file);
  cache.set(file, value);
  value.require = (name) => {
    if (name === './i18n')
      return {
        isLocale: (locale) => ['en', 'ja', 'es', 'pt', 'hi'].includes(locale),
      };
    const filename = path.resolve(path.dirname(file), name);
    if (name.endsWith('.json'))
      return JSON.parse(fs.readFileSync(filename, 'utf8'));
    return load(filename + '.ts');
  };
  value._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return value.exports;
}
const { countryCode, countryLanguage } = load(
  path.resolve('lib/country-language.ts'),
);
void test('the five team countries and Brazil select supported territory languages', () => {
  for (const [country, expected] of [
    ['JP', 'ja'],
    ['Mexico', 'es'],
    ['Scotland', 'en'],
    ['India', 'hi'],
    ['Trinidad & Tobago', 'en'],
    ['BR', 'pt'],
  ])
    assert.equal(countryLanguage(country), expected, country);
});
void test('country codes, translated names, kana and common aliases resolve consistently', () => {
  for (const [name, code] of [
    ['日本', 'JP'],
    ['にっぽん', 'JP'],
    ['ジャパン', 'JP'],
    ['Japão', 'JP'],
    ['México', 'MX'],
    ['メキシコ', 'MX'],
    ['めきしこ', 'MX'],
    ['भारत', 'IN'],
    ['英国', 'GB'],
    ['U.K.', 'GB'],
    ['スコットランド', 'GB-SCT'],
  ])
    assert.equal(countryCode(name), code, name);
});
void test('unsupported or unknown territory languages fall back to English', () => {
  for (const country of [
    'CN',
    'FR',
    'DE',
    'KR',
    'SA',
    'PK',
    'unknown country',
    '',
    undefined,
    null,
  ])
    assert.equal(countryLanguage(country), 'en', String(country));
});
void test('a previous supported language selection wins over the suggested country language', () => {
  assert.equal(countryLanguage('JP', 'es'), 'es');
  assert.equal(countryLanguage('MX', 'ja'), 'ja');
  assert.equal(countryLanguage('BR', 'unsupported'), 'pt');
});
