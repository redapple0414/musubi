/* oxlint-disable typescript/no-require-imports -- Render the actual Home notice with local catalog and authorization data, without browser or network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  cache.set(file, unit.exports);
  unit.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/')
        ? name.slice(2)
        : path.join(path.dirname(file), name);
      return load(
        base.endsWith('.json')
          ? base
          : base + (fs.existsSync(base + '.tsx') ? '.tsx' : '.ts'),
      );
    }
    return require(name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  cache.set(file, unit.exports);
  return unit.exports;
}
const home = ts.createSourceFile(
  'app/page.tsx',
  fs.readFileSync('app/page.tsx', 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let notice;
function find(node) {
  if (
    ts.isJsxElement(node) &&
    node.openingElement.attributes.properties.some(
      (attribute) =>
        ts.isJsxAttribute(attribute) &&
        attribute.name.getText(home) === 'className' &&
        attribute.initializer?.text === 'form-card coming-soon',
    )
  )
    notice = node.getText(home);
  ts.forEachChild(node, find);
}
find(home);
assert.ok(notice, 'Home keeps its unsupported-country notice');
const unit = new Module('home-unsupported.tsx');
unit.require = require;
unit._compile(
  ts.transpileModule(
    'export default function Notice({locale, openProfile, ui, t, creationCountries, culture, CountryFlag}) { return (' +
      notice +
      '); }',
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText,
  'home-unsupported.tsx',
);
const Notice = unit.exports.default;
const { creationCountries, creationCulture } = load('lib/creation-culture.ts');
const { creationGiftTypesByCountry } = load('lib/gift-types.ts');
const { globalFlowCopy } = load('lib/global-flow-copy.ts');
const { culture, messages } = load('lib/i18n.ts');
const CountryFlag = load('components/country-flag.tsx').default;

test('unsupported-country notice shows current country names and vector flags in all five languages without creation links', () => {
  for (const locale of ['ja', 'en', 'es', 'pt', 'hi']) {
    const markup = renderToStaticMarkup(
      Notice({
        locale,
        openProfile() {},
        ui: globalFlowCopy[locale],
        t: messages[locale],
        creationCountries,
        culture,
        CountryFlag,
      }),
    );
    assert.ok(markup.includes(globalFlowCopy[locale].supportedCountries));
    assert.equal((markup.match(/<li>/g) || []).length, 5);
    for (const [code, kind] of Object.entries(creationCountries)) {
      assert.ok(markup.includes('/flags/' + code.toLowerCase() + '.svg'));
      // SSR escapes ampersands in the visible country name.
      assert.ok(
        markup.includes(culture(locale, kind).country.replaceAll('&', '&amp;')),
      );
    }
    assert.doesNotMatch(markup, /<a\b|<select\b/);
    assert.equal((markup.match(/<button\b/g) || []).length, 1);
    assert.ok(markup.includes(messages[locale].profile));
  }
});

test('the displayed countries are authorized catalog cultures while an unsupported profile remains unchanged', () => {
  assert.deepEqual(
    Object.values(creationCountries).sort((a, b) => a.localeCompare(b)),
    Object.keys(creationGiftTypesByCountry).sort((a, b) => a.localeCompare(b)),
  );
  for (const [homeCountry, kind] of Object.entries(creationCountries))
    assert.equal(creationCulture({ homeCountry }), kind);
  const profile = { name: 'Alex', homeCountry: 'FR' };
  assert.equal(creationCulture(profile), undefined);
  assert.deepEqual(profile, { name: 'Alex', homeCountry: 'FR' });
});
