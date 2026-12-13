/* oxlint-disable typescript/no-require-imports -- SSR of the actual stage-two integration with local sample renderers and no network. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript'),
  React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const international = fs.existsSync('components/culture-step.tsx');
const mark = (type) =>
  function SampleMarker(props) {
    return React.createElement('div', {
      'data-sample': type,
      'data-kind': props.giftType,
    });
  };
const cache = new Map();
function compile(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  unit.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (name === './culture-story') return { WeaveExplorer: mark('weave') };
    if (name === './tartan-signature')
      return {
        weaveCopy: Object.fromEntries(
          ['en', 'ja', 'es', 'pt', 'hi'].map((locale) => [
            locale,
            { detail: 'EXISTING_TARTAN_DETAIL' },
          ]),
        ),
      };
    if (name === './gift-samples') return { GiftSampleArtwork: mark('legacy') };
    if (name === './name-motif') return { NameMotif: mark('name-melody') };
    if (name === './gift-picker-visual')
      return { GiftPickerVisual: mark('catalog') };
    if (name.endsWith('/gift-ui') || name === './gift-ui')
      return {
        Kaavad: mark('kaavad'),
        LanguagePicker: (props) =>
          React.createElement('select', {
            'aria-label': props.label,
            value: props.value,
            readOnly: true,
          }),
      };
    if (name.startsWith('@/')) {
      const base = name.slice(2);
      return compile(
        base.endsWith('.json')
          ? base
          : base + (fs.existsSync(base + '.tsx') ? '.tsx' : '.ts'),
      );
    }
    if (name.startsWith('.')) {
      const base = path.join(path.dirname(file), name);
      return compile(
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
const Extras = compile('components/culture-step-extras.tsx').default;
const locales = ['en', 'ja', 'es', 'pt', 'hi'];
const esc = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');
if (international) {
  const { giftTypesByCountry, defaultGiftTypesByCountry } =
      compile('lib/gift-types.ts'),
    compact = compile('lib/culture-compact-copy.json');
  test('every variant keeps its own sample and only the matching original gift receives the old culture facts', () => {
    for (const [country, kinds] of Object.entries(giftTypesByCountry))
      for (const giftType of kinds)
        for (const locale of locales) {
          const html = renderToStaticMarkup(
            React.createElement(Extras, { country, giftType, locale }),
          );
          assert.match(html, /<details>/);
          assert.doesNotMatch(html, /<a\b|culture-make|href=/);
          for (const fact of compact[locale].facts[country])
            assert.equal(
              html.includes(esc(fact.body)),
              giftType === defaultGiftTypesByCountry[country],
              `${giftType}/${locale}`,
            );
          if (giftType === 'tartan') assert.match(html, /data-sample="weave"/);
          else if (giftType === 'kaavad')
            assert.match(html, /data-sample="kaavad"/);
          else if (giftType === 'calypso')
            assert.match(html, /data-sample="name-melody"/);
          else if (country === 'japan') {
            assert.match(
              html,
              new RegExp('/japan-samples/home/' + giftType + '[.]webp'),
            );
            assert.ok(
              fs.existsSync('public/japan-samples/home/' + giftType + '.webp'),
            );
          } else if (giftType !== defaultGiftTypesByCountry[country])
            assert.match(html, new RegExp('data-kind="' + giftType + '"'));
        }
  });
  test('stage two keeps its catalog explanation and single continue action without extra culture or sample panels', () => {
    const Step = compile('components/culture-step.tsx').default,
      { getGift } = compile('lib/gift-catalog.ts');
    for (const country of Object.keys(giftTypesByCountry)) {
      const giftType = defaultGiftTypesByCountry[country],
        locale = 'ja',
        gift = getGift(giftType, locale);
      const html = renderToStaticMarkup(
        React.createElement(Step, {
          country,
          giftType,
          locale,
          onBack() {},
          onContinue() {},
        }),
      );
      assert.ok(html.includes(esc(gift.history)));
      assert.ok(html.includes(esc(gift.make)));
      assert.doesNotMatch(html, /gift-culture-step-extras|<details>/);
      assert.doesNotMatch(html, /<a\b/);
      assert.equal((html.match(/gift-culture-step-next/g) || []).length, 1);
      assert.equal((html.match(/<select/g) || []).length, 1);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      const row = html.indexOf('gift-culture-step-heading back-title-row'),
        back = html.indexOf('gift-culture-step-back'),
        heading = html.indexOf('<h1'),
        endRow = html.indexOf('</header>'),
        card = html.indexOf('gift-culture-step-card');
      assert.ok(
        row >= 0 &&
          row < back &&
          back < heading &&
          heading < endRow &&
          endRow < card,
      );
      assert.match(html, /id="gift-culture-heading"[^>]*tabindex="-1"/);
      assert.match(html, /aria-label="贈り物の表示言語"/);
      assert.ok(
        html.indexOf('gift-culture-step-language') <
          html.indexOf('data-sample="catalog"'),
        'the language control precedes the sample inside the culture card',
      );
    }
  });
} else {
  const { japanGiftTypes } = compile('lib/japan-gifts.ts'),
    culture = compile('lib/japan-culture.json');
  test('all six Japanese gifts retain their detailed explanations and matching existing samples inside stage two', () => {
    for (const kind of japanGiftTypes)
      for (const locale of locales) {
        const html = renderToStaticMarkup(
          React.createElement(Extras, { kind, locale }),
        );
        assert.ok(html.includes(esc(culture[locale][kind].significance)));
        assert.ok(html.includes(esc(culture[locale][kind].personalization)));
        assert.match(
          html,
          new RegExp(
            '/japan-samples/' +
              (kind === 'creature' ? 'creature-v2' : kind) +
              '[.]png',
          ),
        );
        assert.equal((html.match(/<details>/g) || []).length, 2);
        assert.doesNotMatch(html, /<a\b/);
      }
  });
  test('Japanese stage two keeps one continue action and embeds the culture and sample without navigation', () => {
    const Step = compile('components/gift-culture-step.tsx').default;
    const html = renderToStaticMarkup(
      React.createElement(Step, {
        kind: 'kanji',
        locale: 'ja',
        onBack() {},
        onContinue() {},
      }),
    );
    assert.match(html, /gift-culture-step-extras/);
    assert.doesNotMatch(html, /<a\b/);
    assert.equal((html.match(/gift-culture-step-next/g) || []).length, 1);
  });
}
